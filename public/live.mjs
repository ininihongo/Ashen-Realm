const roomKey='ember.live.room.v1';
export const validKey=k=>/^[0-9a-f]{32}$/.test(k??'');
const safe=(f,ddd)=>{try{return f()}catch{return ddd}};
export function savedRoom(){return safe(()=>JSON.parse(localStorage.getItem(roomKey)||'null'),null);}
export function rememberRoom(s){safe(()=>localStorage.setItem(roomKey,JSON.stringify(s)));}
export function forgetRoom(){safe(()=>localStorage.removeItem(roomKey));safe(()=>sessionStorage.removeItem(roomKey));}
export function playerOneKey(){
 const h=new URLSearchParams(location.hash.slice(1)).get('p1');
 if(validKey(h)){safe(()=>sessionStorage.setItem(roomKey,h));history.replaceState(null,'',location.pathname+location.search);return h;}
 return safe(()=>sessionStorage.getItem(roomKey),null);
}
export function inviteLink(k){return location.origin+location.pathname+'#p1='+k;}
export function connect(onState,onError,movement){
 let key='',timer=null,polling=false,closed=false,seq=0,lastPoll=0,queued=0,flight=null;
 const session=Math.floor(Math.random()*0x7fffffff).toString(36)+'-'+Date.now().toString(36);
 let serial=Promise.resolve();
 async function request(args,completed){
  if(key&&!flight&&args.action!=='create'){
   const value=movement.take();
   if(value)flight={id:session+'-'+(++seq),...value};
  }
  const packet=flight;
  const r=await fetch('/api/expedition',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({...args,...(packet?{motion:packet}:{})}),signal:AbortSignal.timeout(args.action==='status'?2400:8000)});
  if(!r.ok)throw Error(r.status===401||r.status===403?'Sign in to access this private island.':'Connection interrupted. Retrying…');
  const v=await r.json();if(!v.ok)throw Error(v.error||'The island server did not respond.');
  if(flight&&v.ack===flight.id)flight=null;
  if(!closed)onState(v,flight,completed);
  return v;
 }
 async function poll(){
  const now=performance.now();
  if(!key||polling||closed||document.hidden||queued||now-lastPoll<(flight||movement.has()?66:165))return;
  lastPoll=now;polling=true;
  try{await send({action:'status'});}catch(e){if(!closed)onError(e.message);}finally{polling=false;}
 }
 function send(args,completed){
  queued++;
  const task=async()=>{
   try{
    if(closed)throw Error('Left this room.');
    // Drain a retry before a reach-sensitive action, then flush its newer input in that action.
    if(flight&&movement.has()&&args.action!=='status'){
     await request({key,action:'status'});
    }
    return await request({key,...args,...(args.action==='status'?{}:{nonce:session+'-'+(++seq)})},completed);
   }finally{queued--;}
  };
  const out=serial.then(task);serial=out.catch(()=>{});return out;
 }
 return {
  async start(k){
   if(k){key=k;const v=await send({action:'status'});timer=setInterval(poll,35);return v;}
   const v=await send({action:'create'});key=v.key;timer=setInterval(poll,35);return v;
  },
  send,close(){closed=true;clearInterval(timer);}
 };
}
