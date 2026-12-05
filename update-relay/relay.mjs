const encoder = new TextEncoder();
const MAX_BYTES = 32_768;
const MAX_PEERS = 512;
const HEX_TOKEN = /^[a-f0-9]{64}$/i;
const JSON_HEADERS = {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff'};
const json = (status, value) => new Response(JSON.stringify(value), {status,headers:JSON_HEADERS});
const versionNumber = n => Number.isInteger(n) && n > 0 && n <= 999_999;
const copyText = (text,max) => typeof text === 'string' && !/[\x00-\x1f\x7f]/.test(text) && text.trim() && text.length <= max ? text.trim() : null;

// Only the small public patch notes schema leaves the relay or reaches storage.
export function normalizePatchAnnouncement(input) {
 if(!versionNumber(input?.version) || !Array.isArray(input.patches) || input.patches.length<1 || input.patches.length>30) return null;
 let previous=input.version+1;
 const patches=[];
 for(const row of input.patches) {
  if(!versionNumber(row?.version) || row.version>=previous || !Array.isArray(row.bullets) || row.bullets.length<1 || row.bullets.length>6) return null;
  const title=copyText(row.title,96), bullets=row.bullets.map(s=>copyText(s,500));
  if(!title || bullets.some(s=>!s)) return null;
  patches.push({version:row.version,title,bullets});previous=row.version;
 }
 return patches[0].version===input.version && encoder.encode(JSON.stringify(patches)).byteLength<=MAX_BYTES-64 ? {version:input.version,patches} : null;
}

async function boundedJSON(request) {
 if(!request.body||Number(request.headers.get('content-length'))>MAX_BYTES) return null;
 const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let bytes=0,text='';
 try {
  for(;;) {
   const {value,done}=await reader.read();
   if(done) break;
   bytes+=value.byteLength;
   if(bytes>MAX_BYTES){void reader.cancel().catch(()=>{});return null;}
   text+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(text+decoder.decode());
 } catch { return null; }
 finally { reader.releaseLock(); }
}

async function authorized(request,token) {
 if(!HEX_TOKEN.test(token??'')) return false;
 const match=/^Bearer ([a-f0-9]{64})$/i.exec(request.headers.get('authorization')??'');
 if(!match) return false;
 const [received,expected]=await Promise.all([match[1],token].map(async value =>
  new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value)))));
 let mismatch=0;
 for(let i=0;i<expected.length;i++) mismatch|=expected[i]^received[i];
 return mismatch===0;
}

const formatPatch = note => `id: ${note.version}\nevent: patch\ndata: ${JSON.stringify(note)}\n\n`;

// The adapter supplies synchronous Durable Object SQLite KV storage. A publish
// completes the monotonic compare/write before a competing delivery can run.
export function createPatchRelay({store,token,heartbeatMs=25_000,maxPeers=MAX_PEERS}){
 const peers=new Set();
 let latest=store.get('latest')??null;
 function events(request) {
  if(request.signal.aborted) return json(400,{ok:false});
  if(peers.size>=maxPeers) return new Response('Stream capacity reached.',{status:503,headers:{'Access-Control-Allow-Origin':'*','Cache-Control':'no-store','Retry-After':'20'}});
  let peer=null,timer=null;
  function cleanup(){
   if(peer)peers.delete(peer);
   if(timer!==null)clearInterval(timer);
   request.signal.removeEventListener('abort',end);
   peer=null;timer=null;
  }
  function end(){
   const stream=peer;
   cleanup();
   try{stream?.controller.close();}catch{}
  }
  const stream=new ReadableStream({
   start(controller){
    peer={controller,end};
    peers.add(peer);
    const lastId=request.headers.get('Last-Event-ID');
    controller.enqueue(encoder.encode('retry: 15000\n'+(latest&&String(latest.version)!==lastId?formatPatch(latest):': connected\n\n')));
    request.signal.addEventListener('abort',end,{once:true});
    timer=setInterval(()=>{
     if(controller.desiredSize<=0)return end();
     try{controller.enqueue(encoder.encode(': keepalive\n\n'));}catch{end();}
    },heartbeatMs);
   },
   cancel(){cleanup();},
  },{highWaterMark:4});
  return new Response(stream,{
   headers:{
    'Content-Type':'text/event-stream; charset=utf-8',
    'Cache-Control':'no-cache, no-store, no-transform',
    'Access-Control-Allow-Origin':'*',
    'X-Content-Type-Options':'nosniff',
    'X-Accel-Buffering':'no',
   },
  });
 }
 async function publish(request){
  if(!await authorized(request,token)) return json(401,{ok:false});
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')??''))return json(415,{ok:false});
  const next=normalizePatchAnnouncement(await boundedJSON(request));
  if(!next)return json(400,{ok:false});
  if(latest && latest.version>=next.version)return json(200,{ok:true,accepted:false,version:latest.version});
  store.put('latest',next);
  latest=next;
  const payload=encoder.encode(formatPatch(latest));
  for(const peer of peers) {
   if(peer.controller.desiredSize<=0){peer.end();continue;}
   try{peer.controller.enqueue(payload);}catch{peer.end();}
  }
  return json(200,{ok:true,accepted:true,version:latest.version});
 }
 return {fetch(request){
  switch(new URL(request.url).pathname){
  case '/events':return request.method==='GET'?events(request):json(405,{ok:false});
  case '/publish':return request.method==='POST'?publish(request):json(405,{ok:false});
  default:return json(404,{ok:false});
  }
 }};
}
