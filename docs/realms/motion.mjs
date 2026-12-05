import {REALM_MOTION_MS,REALM_PLAY_RATE,replayRealmMotion} from './sim.mjs';

// Camera inversion describes a direction, not a packet magnitude. Keep
// directions inside the same bounds for every renderer and zoom level.
export function realmMotionVector(dx,dy){
 const length=Math.hypot(dx,dy);
 return length>0&&Number.isFinite(length)?[dx/length,dy/length]:null;
}
// The displayed offset never enters gameplay prediction. Rebase physics
// onto the authoritative pose and smooth only the difference on screen.
export function realmTravelOffset(before,offset,after){
 const x=before.x+(offset?.x??0)-after.x,y=before.y+(offset?.y??0)-after.y;
 // Discontinuous changes (for example, an event relocating the hero) are
 // authoritative and should not leave a ghost sliding across the map.
 return Math.hypot(x,y)>2||!Number.isFinite(x+y)||Math.hypot(x,y)<1e-5?null:{x,y};
}
export function realmTravelFrame(offset,dt,stride){
 if(!offset)return null;
 const magnitude=Math.hypot(offset.x,offset.y);
 if(magnitude<1e-5)return null;
 const factor=Math.min(1,1-Math.exp(-dt*(stride?5:10)),dt*(stride?1.8:3)/magnitude);
 let x=-offset.x*factor,y=-offset.y*factor;
 if(stride){
  // While an accepted step is advancing, spend at most 65% of it on
  // corrections that would otherwise send the hero backward.
  const backwards=x*stride.x+y*stride.y,limit=(stride.distance??0)*.65;
  if(backwards < -limit){
   // Scale the whole correction rather than projecting it onto a new
   // direction, so its distance to zero can never increase.
   const keep=limit/-backwards;x*=keep;y*=keep;
  }
 }
 return {x:offset.x+x,y:offset.y+y};
}
export function motionBuffer(){
 let pending=[],spent=0,stop=false,active=false,packet=null,seq=0;
 const session=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
 function buffer(dx,dy,ms,sprint=false){
  const dir=realmMotionVector(dx,dy);
  if(!dir||!Number.isFinite(ms))return 0;
  [dx,dy]=dir;
  const n=Math.min(ms,REALM_MOTION_MS*3-spent);
  if(n<.001)return 0;
  const last=pending.at(-1);sprint=sprint==='auto'?'auto':sprint===true;
  if(last&&last[0]===dx&&last[1]===dy&&(last[3]??false)===sprint)last[2]+=n;
  else if(pending.length<144)pending.push(sprint?[dx,dy,n,sprint]:[dx,dy,n]);
  else return 0;
  active=true;spent+=n;
  return n;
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
    const [dx,dy,ms,sprint]=pending[0],n=Math.min(limit,ms);
    path.push(sprint?[dx,dy,n,sprint]:[dx,dy,n]);limit-=n;spent=Math.max(0,spent-n);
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
   if(!cue||awaiting||note&&now-note.at<Math.min(700,(note.cue.end-note.cue.start)*1000/REALM_PLAY_RATE))return null;
   const id=++seq;awaiting=id;note={cue,at:now,id};return id;
  },
  settle(id,ok,serverCue){
   if(id==null||awaiting!==id)return;
   awaiting=0;
   if(!ok){if(note?.id===id)note=null;return;}
   // Compare authoritative starts, not references: snapshots may deserialize the same cue repeatedly.
   if(serverCue){consumed=serverCue.start;if(note?.cue.hitAt!=null&&serverCue.hitAt!=null)note.confirmed=serverCue;}
  },
  frame(now,serverCue,renderTime){
   if(note){
    const at=note.cue.start+Math.max(0,now-note.at)*REALM_PLAY_RATE/1000;
    if(note.cue.hitAt!=null&&Number.isFinite(renderTime)){
     // Predict the lead-in only. The actual stroke and confirmed hit FX
     // use the same buffered clock as the server event.
     const c=note.confirmed,prep=note.cue.hitAt-(note.cue.hitAt-note.cue.impact)*.5;
     const shown=Math.min(at,prep);
     if(!c)return {cue:note.cue,time:shown};
     const visual=Math.max(renderTime,c.start+shown-note.cue.start);
     if(visual<c.end)return {cue:c,time:visual};
    }else if(at<note.cue.end)return {cue:note.cue,time:at};
    note=null;
   }
   return serverCue?.start===consumed?{cue:null}:null;
  },
  busy(){return !!awaiting;},
  clear(){note=null;awaiting=0;consumed=null;}
 };
}
// Keep the write lane ordered, but don't defer a moving hero to the older
// 340 ms or 675 ms idle schedule. At most one request is in flight per seat.
export function realmPollInterval({local=false,combat=false,urgent=false,party=false,rtt=0}={}){
 const base=local?(urgent?64:combat?82:party?115:320):(urgent?96:combat?120:party?160:340);
 return Math.max(base, Math.min(510, rtt*.85));
}
export function realmPeerDelay(average,local,fight){
 return local?Math.min(.19,Math.max(.035,average*.00068)):
  Math.min(fight?.23:.32,Math.max(fight?.065:.075,average*.00072));
}
// The world clock advances on accepted snapshots, not on every poll.
// A quiet server may return the prior timestamp, especially for two clients
// polling against one authoritative world. Buffer the *accepted* intervals.
// A newly loaded actor may not exist in the delayed pair yet. Use their
// earliest buffered position, never the newer authority position and then
// an older one when their first sample finally reaches the display clock.
export function realmActorAtPair(id,a,b,history,w,fallback){
 const left=a?.actors.get(id),right=b?.actors.get(id);
 if(fallback?.clearanceMove!=null&&(left&&left.clearanceMove!==fallback.clearanceMove||right&&right.clearanceMove!==fallback.clearanceMove))return fallback;
 if(!left||!right){
  if(left||right)return left??right;
  for(const frame of history){const first=frame.actors.get(id);if(first)return first;}
  return fallback;
 }
 return {x:left.x+(right.x-left.x)*w,y:left.y+(right.y-left.y)*w,
  inside:w<.5?left.inside:right.inside,houseHeight:left.inside===right.inside?
   left.houseHeight+(right.houseHeight-left.houseHeight)*w:w<.5?left.houseHeight:right.houseHeight};
}
export function realmActorSamples(s,cam,hero){
 const canvasSpan=Math.min(500,(cam.w+cam.h)*.55/Math.max(.65,cam.scale)+24);
 const r=Math.max(88,canvasSpan),samples=new Map();
 for(const bank of [s.players,s.foes,s.people])for(const o of Object.values(bank??{})){
  // The player may snap the camera back from a free pan on the next input.
  if(o!==hero&&(Math.abs(o.x-cam.x)>r||Math.abs(o.y-cam.y)>r)&&
   !(hero&&Math.abs(o.x-hero.x)<32&&Math.abs(o.y-hero.y)<32))continue;
  samples.set(o.id,{x:o.x,y:o.y,inside:o.inside??null,houseHeight:o.houseHeight??0,clearanceMove:o.clearanceMove});
 }
 return samples;
}
export function createRealmPlayback(pace=1){
 let latest=null,position=null,readAt=null,buffer=.028,rate=pace;
 const gaps=[];
 return {
  reset(){latest=null;position=null;readAt=null;buffer=.028;rate=pace;gaps.length=0;},
  sample(time,now){
   if(!Number.isFinite(time)||!Number.isFinite(now))return;
   if(latest&&time<latest.time)this.reset();
   if(latest&&time===latest.time)return;
   if(latest){
    const wall=Math.max(1,now-latest.now);
    const speed=(time-latest.time)*1000/wall;
    if(wall>=1800){
     // Coming back from a hidden tab or an interrupted connection.
     this.reset();
    }else{
     gaps.push(Math.min(750,wall));if(gaps.length>8)gaps.shift();
     buffer=(Math.max(...gaps)+82)/1000;
     rate=speed>pace*2?Math.min(speed,pace*12):pace; // Sleep is deliberately accelerated.
    }
   }
   latest={time,now};
  },
  read(now,fallback,delayFloor=0){
   if(!latest)return fallback;
   const delay=Math.max(delayFloor,buffer);
   const wanted=Math.min(latest.time,latest.time+(Math.max(0,now-latest.now)/1000-delay)*rate);
   if(position===null)position=latest.time;
   if(readAt!==null){
    const dt=Math.min(.1,Math.max(0,now-readAt)/1000);
    // Correct against time-to-target, not a fixed one-second denominator.
    // At .3 realm speed the old formula barely reacted to a shrinking
    // buffer and frequently caught the latest snapshot and stood still.
    const correction=Math.max(.12,Math.min(1.30,1+(wanted-position)*2.7/Math.max(.1,rate)));
    position=Math.min(latest.time,position+dt*rate*correction);
   }
   readAt=now;
   return position;
  }
 };
}
export function createRealmTransport({request,apply,motion,canPoll=()=>true,inCombat=()=>false,getAim=()=>null,hasPeers=()=>false,local=false,getRtt=()=>0,clock=()=>performance.now()}){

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
     const packet=a.action==='realmSay'?null:motion.take();
     try{
      const aim=a.aim??getAim();
      const body={key,...a,...(aim?{aim}:{}),...(nonce?{nonce}:{}),...(packet?{motion:packet}:{})};
      const v=await request(body,gameplay);
      if(v?.ok){
       motion.ack(v.ack);
       // Only discard the exact terminally rejected packet. Timeouts and
       // busy responses still retry, and newer input remains queued.
       if(packet&&v.motionRejected===packet.id)motion.ack(packet.id);
      }
      if(running&&v)apply(v,a);
      return v;
     }catch(err){if(i+1===attempts)throw err;}
    }
   }finally{queued--;}
  };
  const out=serial.then(exec);serial=out.catch(()=>null);return out;
 }
 async function poll(){
  if(!running||queued||!canPoll())return;
  const now=clock(),urgent=motion.has()||!!getAim();
  if(now-at<realmPollInterval({local,combat:inCombat(),urgent,party:hasPeers(),rtt:getRtt()}))return;
  at=now;
  try{await send({action:'status'});}catch{}
 }
 return {
  start(k){running=true;key=k;timer=setInterval(poll,20);},
  send,poll,close(){running=false;clearInterval(timer);}
 };
}
