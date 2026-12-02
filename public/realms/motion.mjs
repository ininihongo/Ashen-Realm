import {REALM_MOTION_MS,replayRealmMotion} from './sim.mjs';

export function motionBuffer(){
 let pending=[],spent=0,stop=false,active=false,packet=null,seq=0;
 const session=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
 function buffer(dx,dy,ms){
  active=true;
  const n=Math.min(ms,REALM_MOTION_MS*3-spent);
  if(n<.001)return;
  const last=pending.at(-1);
  if(last&&last[0]===dx&&last[1]===dy)last[2]+=n;
  else if(pending.length<144)pending.push([dx,dy,n]);
  else return;
  spent+=n;
 }
 return {
  buffer,
  stop(){stop=true;active=false;},
  has(){return !!(packet||pending.length||stop);},
  take(){
   if(packet)return packet;
   if(!pending.length&&!stop)return null;
   const path=[];let limit=REALM_MOTION_MS;
   while(path.length<32&&limit>.001&&pending.length){
    const [dx,dy,ms]=pending[0],n=Math.min(limit,ms);
    path.push([dx,dy,n]);limit-=n;spent=Math.max(0,spent-n);
    if(ms-n<=.001)pending.shift();else pending[0][2]-=n;
   }
   packet={id:session+'-'+(++seq),path,active:active||pending.length>0};
   if(!pending.length)stop=false;
   return packet;
  },
  ack(id){if(packet&&packet.id===id)packet=null;},
  replay(s,src){
   const p={...src};
   if(packet)replayRealmMotion(s,p,packet.path);
   if(pending.length)replayRealmMotion(s,p,pending);
   return p;
  },
  reset(){pending=[];spent=0;stop=false;active=false;packet=null;}
 };
}
/**
 * Client presentation has its own monotonic clock. No speculative health, ammo,
 * mana, shielding or position changes; the realm still resolves every action.
 */
export function createCombatPresentation(){
 let seq=0,note=null,awaiting=0,consumed=null;
 return {
  begin(cue,now){
   if(!cue||awaiting||note&&now-note.at<Math.min(700,(note.cue.end-note.cue.start)*1000))return null;
   const id=++seq;awaiting=id;note={cue,at:now,id};return id;
  },
  settle(id,ok,serverCue){
   if(id==null||awaiting!==id)return;
   awaiting=0;
   if(!ok){if(note?.id===id)note=null;return;}
   // Compare authoritative starts, not references: snapshots may deserialize the same cue repeatedly.
   if(serverCue)consumed=serverCue.start;
  },
  frame(now,serverCue){
   if(note){
    const at=note.cue.start+Math.max(0,now-note.at)/1000;
    if(at<note.cue.end)return {cue:note.cue,time:at};
    note=null;
   }
   return serverCue?.start===consumed?{cue:null}:null;
  },
  busy(){return !!awaiting;},
  clear(){note=null;awaiting=0;consumed=null;}
 };
}
export function createRealmTransport({request,apply,motion,canPoll=()=>true,inCombat=()=>false,getAim=()=>null}){
 let serial=Promise.resolve(), key=null, running=false, queued=0, at=0, timer=null,seq=0;
 const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
 async function send(a,gameplay=false){
  if(!running)return null;
  const nonce=gameplay?id+'-'+(++seq):undefined;
  queued++;
  const exec=async()=>{
   try{
    const attempts=gameplay?2:1;
    for(let i=0;i<attempts;i++){
     if(!running)return null;
     const packet=motion.take();
     try{
      const aim=a.aim??getAim();
      const body={key,...a,...(aim?{aim}:{}),...(nonce?{nonce}:{}),...(packet?{motion:packet}:{})};
      const v=await request(body,gameplay);
      if(v?.ok)motion.ack(v.ack);
      if(running&&v)apply(v,a);
      return v;
     }catch(err){if(i+1===attempts)throw err;}
    }
   }finally{queued--;}
  };
  const out=serial.then(exec);serial=out.catch(()=>null);return out;
 }
 async function poll(){
  const now=performance.now();
  if(!running||queued||!canPoll()||now-at<(inCombat()?156:motion.has()?340:675))return;
  at=now;
  try{await send({action:'status'});}catch{}
 }
 return {
  start(k){running=true;key=k;timer=setInterval(poll,34);},
  send,close(){running=false;clearInterval(timer);}
 };
}
