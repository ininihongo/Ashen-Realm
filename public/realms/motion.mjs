import {REALM_MOTION_MS,replayRealmMotion} from './sim.mjs';

export function motionBuffer(){
 let pending=[],spent=0,stop=false,active=false,packet=null,seq=0;
 const session=crypto.randomUUID();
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
export function createRealmTransport({request,apply,motion,canPoll=()=>true}){
 let serial=Promise.resolve(), key=null, running=false, queued=0, at=0, timer=null,seq=0;
 const id=crypto.randomUUID();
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
      const body={key,...a,...(nonce?{nonce}:{}),...(packet?{motion:packet}:{})};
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
  if(!running||queued||!canPoll()||now-at<(motion.has()?340:675))return;
  at=now;
  try{await send({action:'status'});}catch{}
 }
 return {
  start(k){running=true;key=k;timer=setInterval(poll,34);},
  send,close(){running=false;clearInterval(timer);}
 };
}
