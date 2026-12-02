// Signed, owner-scoped MCP Events. An event is just a pointer; requests and
// permission checks stay on the authenticated game server.
const wakeName='realm.radio.requested';
const wakeId=/^(?:r\d{1,12}|event-[0-9a-f]{16})$/;
const wakeFields={realm:{type:'string',pattern:'^r[0-9a-f]{32}$'}};
const wakeDefinition={name:wakeName,description:'A pending Dungeon Master radio question or authorized developer event in one opted-in Ashen Realms cloud realm.',
 delivery:['webhook'],inputSchema:{type:'object',properties:wakeFields,required:['realm'],additionalProperties:false},
 payloadSchema:{type:'object',properties:{...wakeFields,request:{type:'string'},category:{type:'string',enum:['dialogue','event']}},required:['realm','request','category'],additionalProperties:false}};
const wakeSchema={name:'ashen_radio_request',description:'Read or resolve a single radio request from an opted-in Ashen Realms host account. Requires the realm and request identifiers, never a DM code.',
 inputSchema:{type:'object',properties:{...wakeFields,request:{type:'string'},action:{type:'string',enum:['read','reply','resolve','decline']},
  text:{type:'string',maxLength:390},kind:{type:'string',enum:['earthquake','raid','war','fair','survey','build']}},required:['realm','request','action']}};
const wakeQueueSchema={name:'ashen_radio_queue',description:'Check whether automatic Dungeon Master radio is reachable, and list only pending request IDs in your own opted-in Ashen Realms cloud realm.',
 inputSchema:{type:'object',properties:wakeFields,required:['realm'],additionalProperties:false}};
const wakeRow=room=>'mcp-radio-sub:'+room;
const wakeEnc=new TextEncoder();
const wakeEq=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;};
async function wakeWorld(db,room,identity,requireWake=true){
 if(!identity||typeof room!=='string'||!PARTY_ROOM.test(room))return null;
 const row=await partyRead(db,room);if(!row||Date.now()-row.updated>realmLifetime)return null;
 const g=await loadRealmState(row.state);
 if(g.party?.owner!==identity||requireWake&&(!g.party.eventWake||g.world.director?.radioMode!=='manual'))return null;
 return {g,row};
}
function wakeURL(value,env){
 if(typeof value!=='string'||value.length>1500)return null;
 try{
  const u=new URL(value);
  const host=u.hostname;
  // ChatGPT can select a regional callback host. Only OpenAI-controlled DNS
  // zones are permitted; redirects, IP literals, and lookalike domains are not.
  const managed=/^(?:[a-z0-9-]+\.)*(?:chatgpt\.com|openai\.com)$/.test(host);
  if(u.protocol==='https:'&&managed&&!u.port&&!u.username&&!u.password&&!u.hash&&u.pathname!=='/')return u.href;
 }catch{}
 return null;
}
function wakeKey(secret){
 if(typeof secret!=='string'||!/^whsec_[A-Za-z0-9+/]{32,86}={0,2}$/.test(secret))return null;
 try{const bytes=Uint8Array.from(atob(secret.slice(6)),c=>c.charCodeAt(0));return bytes.length>=24&&bytes.length<=64?bytes:null;}catch{return null;}
}
async function wakePost(sub,id,payload,env){
 if(wakeURL(sub.url,env)!==sub.url)return null;
 const secret=wakeKey(sub.secret);if(!secret)return null;
 const now=Math.floor(Date.now()/1000),body=JSON.stringify(payload);
 const key=await crypto.subtle.importKey('raw',secret,{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC',key,wakeEnc.encode(id+'.'+now+'.'+body)))));
 return fetch(sub.url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(3700),headers:{'Content-Type':'application/json',
  'webhook-id':id,'webhook-timestamp':String(now),'webhook-signature':'v1,'+sig,'X-MCP-Subscription-Id':sub.id},body});
}
async function wakeSubscription(db,room){
 const row=await db.prepare('SELECT state FROM rooms WHERE id=?').bind(wakeRow(room)).first();
 return row?JSON.parse(row.state):null;
}
const wakeFailure=(code,message,reason)=>({error:{code,message,...(reason?{data:{reason}}:{})}});
async function wakeRPC(db,method,a,identity,env,ctx){
 if(method==='events/list')return {result:{events:[wakeDefinition]}};
 if(!['events/subscribe','events/unsubscribe'].includes(method))return wakeFailure(-32601,'Unknown event method.');
 const room=a?.arguments?.realm,allowed=await wakeWorld(db,room,identity,method!=='events/unsubscribe');
 if(!allowed){
  const owner=identity?await wakeWorld(db,room,identity,false):null;
  const reason=!identity?'missing_identity':!owner?'realm_not_owned':!owner.g.party.eventWake?'wake_disabled':'manual_required';
  return wakeFailure(-32001,'Only the signed-in owner of an opted-in realm in Manual mode can subscribe.',reason);
 }
 const url=wakeURL(a?.delivery?.url,env);
 if(a.name!==wakeName||a?.delivery?.mode!=='webhook')return wakeFailure(-32602,'Invalid event name or delivery type.');
 if(!url)return wakeFailure(-32015,'Unsupported callback host or URL.','invalid_url');
 const id='sub_'+(await partyHash(identity+':'+room+':'+url)).slice(0,32);
 const old=await wakeSubscription(db,room);
 if(method==='events/unsubscribe'){
  if(old?.id===id)await db.prepare('DELETE FROM rooms WHERE id=? AND state=?').bind(wakeRow(room),JSON.stringify(old)).run();
  return {result:{}};
 }
 if(!wakeKey(a.delivery.secret))return wakeFailure(-32602,'Invalid signing key.','invalid_signing_key');
 if(old&&old.id!==id&&old.until>Date.now())return wakeFailure(-32001,'This realm already has an active subscription. Disconnect it in ChatGPT before replacing it.');
 const requested=Number.isFinite(a.ttlMs)?Math.floor(a.ttlMs):86_400_000;
 const sub={id,url,secret:a.delivery.secret,account:identity,until:Date.now()+Math.min(86_400_000,Math.max(60_000,requested))};
 if(old?.id!==id||old?.secret!==sub.secret||old.until<=Date.now()){
  try{
   const challenge=random(),response=await wakePost(sub,'ash-verify-'+random(),{type:'verification',challenge},env);
   if(!response?.ok||!response.body)throw Error('verification');
   const reader=response.body.getReader();let size=0,body='';const decode=new TextDecoder();
   try{while(true){const v=await reader.read();if(v.done)break;size+=v.value.length;if(size>2048){await reader.cancel();throw Error('verification');}body+=decode.decode(v.value,{stream:true});}body+=decode.decode();}finally{reader.releaseLock();}
   if(!wakeEq(JSON.parse(body)?.challenge,challenge))throw Error('verification');
  }catch{return wakeFailure(-32015,'Callback verification failed.','challenge_failed');}
 }
 // Re-check after the challenge before committing a new subscription.
 if(!await wakeWorld(db,room,identity))return wakeFailure(-32001,'Realm authorization changed.');
 const up=await db.prepare('INSERT INTO rooms (id,p1,p2,revision,updated,state) VALUES (?,?,?,0,?,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state,updated=excluded.updated WHERE rooms.state=?')
  .bind(wakeRow(room),random(),random(),Date.now(),JSON.stringify(sub),old?JSON.stringify(old):'').run();
 if(!up.meta.changes)return wakeFailure(-32001,'Subscription changed. Retry.','write_conflict');
 // New notifications wake the subscriber; there is no history replay.
 return {result:{id,refreshBefore:new Date(sub.until).toISOString(),cursor:null,truncated:false}};
}
function wakeRequest(g,id,now=Date.now()){
 const d=g.world.director;
 if(d?.radioMode!=='manual')return null;
 const q=d.reports?.find(v=>v.id===id&&v.kind==='question'&&!v.reply);
 if(q){const n=g.world.people[q.person];return {category:'dialogue',text:q.text,speaker:q.speaker,roleName:n?.name??null,manner:n?.persona?.manner??null,place:d.towns?.[q.town]?.name??null};}
 const p=g.party?.prompts?.find(v=>v.id===id&&v.state==='pending'&&v.until>now&&eventAuthorized(g,v.role));
 return p?{category:'event',text:p.text,town:d.towns?.[p.town]?.name??null,rival:d.towns?.[p.rival]?.name??null}:null;
}
async function dispatchWake(db,room,requests,env){
 const sub=await wakeSubscription(db,room);if(!sub||sub.until<=Date.now())return;
 for(const [rid] of requests.slice(-4)){
  const at=new Date().toISOString(),id='ash-'+room+'-'+rid;
  for(let n=0;n<3;n++){
   const [cur,s]=await Promise.all([wakeWorld(db,room,sub.account),wakeSubscription(db,room)]);
   const r=cur&&wakeRequest(cur.g,rid);
   if(!r||!s||s.id!==sub.id||s.until<=Date.now())break;
   const event={eventId:id,name:wakeName,timestamp:at,data:{realm:room,request:rid,category:r.category},cursor:null};
   let status;
   try{status=(await wakePost(s,id,event,env))?.status;}catch{}
   if(status>=200&&status<300||status&&status!==408&&status!==429&&status<500)break;
   if(n<2)await new Promise(resolve=>setTimeout(resolve,n===0?250:750));
  }
 }
}
async function wakeTool(db,a,identity){
 if(!wakeId.test(a?.request??''))return partyReply(false,'Choose a valid radio request.');
 for(let i=0;i<5;i++){
  const found=await wakeWorld(db,a.realm,identity);if(!found)return partyReply(false,'This account cannot access automatic DM requests in that realm.');
  const {g,row}=found,r=wakeRequest(g,a.request);
  if(!r)return partyReply(false,'This request is already resolved, expired, or no longer authorized.');
  if(a.action==='read')return {ok:true,request:a.request,...r};
  let result;
  if(a.action==='reply'&&r.category==='dialogue')result=Realms.applyDirector(g.world,{action:'radioReply',report:a.request,text:redactRadio(a.text)});
  else if(r.category==='event'&&a.action==='resolve'&&PARTY_EVENTS.includes(a.kind))result=resolvePartyEvent(g,{request:a.request,kind:a.kind});
  else if(r.category==='event'&&a.action==='decline')result=resolvePartyEvent(g,{request:a.request});
  else return partyReply(false,'Choose a supported action for this request.');
  if(!result.ok)return result;
  const saved=await saveRealmState(g);if(saved.length>1_600_000)return partyReply(false,'Realm save capacity reached.');
  const q=await db.prepare('UPDATE rooms SET revision=revision+1,state=? WHERE id=? AND revision=?').bind(saved,row.id,row.revision).run();
  if(q.meta.changes)return result;
 }
 return partyReply(false,'The realm was busy; retry this request.');
}

async function wakeQueue(db,a,identity){
 if(!identity)return {ok:false,code:'site_sign_in_missing'};
 const owned=await wakeWorld(db,a?.realm,identity,false);
 if(!owned)return {ok:false,code:'realm_not_available_to_this_account'};
 if(!owned.g.party.eventWake)return {ok:false,code:'wake_disabled'};
 if(owned.g.world.director?.radioMode!=='manual')return {ok:false,code:'manual_required'};
 const now=Date.now(),g=owned.g,sub=await wakeSubscription(db,a.realm);
 const subscribed=!!sub&&sub.account===identity&&sub.until>now;
 const pending=[...(g.world.director?.reports??[]).filter(v=>v.kind==='question'&&!v.reply).map(v=>v.id),
  ...(g.party.prompts??[]).filter(v=>v.state==='pending'&&v.until>now&&eventAuthorized(g,v.role)).map(v=>v.id)];
 return {ok:true,subscribed,pending:pending.slice(-12).map(request=>({request,category:request.startsWith('event-')?'event':'dialogue'}))};
}
