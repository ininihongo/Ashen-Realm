export const TAP_WINDOW_MS=270,TAP_SLOP_PX=30;
const PINCH_SLOP_PX=10,MIN_PINCH_SPAN_PX=20;
// A touch attack temporarily owns facing; joystick steering continues to
// update the travel bearing underneath it without redirecting the strike.
export function touchFacingBearing(heading,pending,cue,time,fallback=null){
 if(pending)return pending;
 if(cue&&['melee','ranged','magic'].includes(cue.kind)&&cue.end>time&&
    Number.isFinite(cue.x)&&Number.isFinite(cue.y))return [cue.x,cue.y];
 return heading??fallback;
}
export function touchTravelBearing(heading,dx,dy){
 const length=Math.hypot(dx,dy);
 return length>1e-6?[dx/length,dy/length]:heading;
}

// Recognize two taps in roughly the same direction without issuing a
// gather/talk/door action on the first half of an intended attack.
export function createMapTapGesture({single,double,clock=()=>performance.now(),schedule=setTimeout,cancel=clearTimeout}){
 let pending=null;
 function clear(){if(pending)cancel(pending.timer);pending=null;}
 return {
  clear,
  tap(e,lane='primary',recognize=true){
   if(!recognize){clear();single(e);return;}
   const now=clock();
   if(pending){
    const a=pending;
    clear();
    if(a.lane===lane&&now-a.at<=TAP_WINDOW_MS&&Math.hypot(e.clientX-a.e.clientX,e.clientY-a.e.clientY)<=TAP_SLOP_PX){
     double(e);return;
    }
    single(a.e);
   }
   const next={e,at:now,lane,timer:null};
   pending=next;
   next.timer=schedule(()=>{
    if(pending!==next)return;
    pending=null;single(next.e);
   },TAP_WINDOW_MS);
  }
 };
}
export function attachTouchControls({canvas,canPlay,canDouble=()=>true,move,tap,doubleTap,pinchZoom=()=>{},sprintButton=null,canSprint=canPlay,toggleSprint=()=>{}}){
 const root=canvas.parentElement,layer=document.createElement('div');
 layer.className='touch-controls';layer.hidden=true;
 layer.innerHTML='<div class="touch-pad" hidden aria-hidden="true"><i></i></div>';
 const pad=layer.firstElementChild;
 const gestures=createMapTapGesture({single:e=>{if(canPlay())tap(e);},
  double:e=>{if(canPlay()&&canDouble())doubleTap(e);}});
 root.append(layer);
 let finger=null,touchSeen=false,sprintFinger=null,lastSprintTap=-Infinity;
 const secondary=new Map(),contacts=new Map();
 let pinch=null,pinchLocked=false;
 const coarse=matchMedia('(any-pointer: coarse)');
 const refreshSprint=()=>{if(sprintButton)sprintButton.hidden=!(touchSeen||coarse.matches||navigator.maxTouchPoints>0)||!canSprint();};
 if(sprintButton){
  sprintButton.addEventListener('pointerdown',e=>{
   if(e.pointerType!=='touch'||sprintFinger!==null||!canSprint())return;
   e.preventDefault();sprintFinger=e.pointerId;
   sprintButton.setPointerCapture(e.pointerId);
  });
  sprintButton.addEventListener('pointerup',e=>{
   if(e.pointerId!==sprintFinger)return;
   sprintFinger=null;e.preventDefault();lastSprintTap=performance.now();
   const r=sprintButton.getBoundingClientRect();
   if(canSprint()&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)toggleSprint();
  });
  for(const kind of ['pointercancel','lostpointercapture'])sprintButton.addEventListener(kind,e=>{if(e.pointerId===sprintFinger)sprintFinger=null;});
  sprintButton.addEventListener('click',e=>{
   // Direct pointer taps also work as a second finger beside the joystick.
   // Suppress their compatibility click, but retain mouse and keyboard use.
   if(e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents||e.detail>0&&performance.now()-lastSprintTap<500)return;
   if(canSprint())toggleSprint();
  });
  coarse.addEventListener?.('change',refreshSprint);
 }
 function clearStick(){finger=null;pad.hidden=true;move(0,0);}
 function reset(){clearStick();secondary.clear();contacts.clear();pinch=null;pinchLocked=false;gestures.clear();}
 function span(){
  const a=contacts.get(pinch.first),b=contacts.get(pinch.second);
  return a&&b?Math.hypot(a.x-b.x,a.y-b.y):null;
 }
 function steerPinch(id){
  if(!pinch||id!==pinch.first&&id!==pinch.second)return pinchLocked;
  const distance=span();
  if(distance==null)return pinchLocked;
  // A moving joystick plus a stationary/offhand tap still moves and acts.
  // A deliberate drag with the other finger can take over as a pinch.
  if(!pinchLocked&&finger?.dragged&&!secondary.get(pinch.second)?.dragged){
   pinch.last=Math.max(distance,MIN_PINCH_SPAN_PX);return false;
  }
  const safe=Math.max(distance,MIN_PINCH_SPAN_PX);
  if(!pinchLocked){
   if(Math.abs(safe-pinch.last)<PINCH_SLOP_PX)return !finger?.dragged;
   pinchLocked=true;
   // Never dispatch the pending tap, even if one of these fingers lifts first.
   gestures.clear();clearStick();secondary.clear();
   pinch.last+=Math.sign(safe-pinch.last)*PINCH_SLOP_PX;
  }
  const delta=Math.log(safe/pinch.last);
  pinch.last=safe;
  if(delta!==0)pinchZoom(delta);
  return true;
 }
 function start(event){
  if(event.pointerType!=='touch'||!canPlay())return;
  event.preventDefault();
  touchSeen=true;layer.hidden=false;refreshSprint();
  const id=event.pointerId;
  if(contacts.size>=4||contacts.has(id))return;
  contacts.set(id,{x:event.clientX,y:event.clientY});
  canvas.setPointerCapture(id);
  if(pinchLocked)return;
  if(finger||secondary.size){
   if(finger)finger.usedForChord=true;
   secondary.set(id,{x:event.clientX,y:event.clientY,dragged:false});
   if(finger&&!pinch){
    pinch={first:finger.id,second:id,last:0};
    pinch.last=Math.max(span(),MIN_PINCH_SPAN_PX);
   }
   return;
  }
  const rect=root.getBoundingClientRect();
  finger={id,x:event.clientX,y:event.clientY,dragged:false,usedForChord:false};
  pad.style.left=(finger.x-rect.left)+'px';pad.style.top=(finger.y-rect.top)+'px';
 }
 function onMove(event){
  const point=contacts.get(event.pointerId);
  if(!point||!canPlay())return;
  point.x=event.clientX;point.y=event.clientY;
  const other=secondary.get(event.pointerId);
  if(other&&Math.hypot(point.x-other.x,point.y-other.y)>=9)other.dragged=true;
  if(steerPinch(event.pointerId)||other)return;
  if(!finger||event.pointerId!==finger.id||!canPlay())return;
  const dx=event.clientX-finger.x,dy=event.clientY-finger.y,d=Math.hypot(dx,dy);
  if(d<9&&!finger.dragged)return;
  if(!finger.dragged)gestures.clear();
  finger.dragged=true;pad.hidden=false;
  const radius=38,scale=Math.max(radius,d);
  pad.style.setProperty('--stick-x',(dx/scale*radius)+'px');
  pad.style.setProperty('--stick-y',(dy/scale*radius)+'px');
  move(d<6?0:dx/scale,d<6?0:dy/scale);
 }
 function end(event){
  if(!contacts.delete(event.pointerId))return;
  if(pinch&&(event.pointerId===pinch.first||event.pointerId===pinch.second))pinch=null;
  if(pinchLocked){
   if(!contacts.size)pinchLocked=false;
   return;
  }
  const other=secondary.get(event.pointerId);
  if(event.type!=='pointerup'&&(other||finger?.id===event.pointerId))gestures.clear();
  if(other){
   secondary.delete(event.pointerId);
   if(event.type==='pointerup'&&!other.dragged&&canPlay())gestures.tap(event,'secondary',canDouble());
   return;
  }
  if(!finger||event.pointerId!==finger.id)return;
  const isTap=event.type==='pointerup'&&!finger.dragged&&!finger.usedForChord;
  clearStick();
  if(isTap&&canPlay())gestures.tap(event,'primary',canDouble());
 }
 canvas.addEventListener('pointerdown',start,{passive:false});
 canvas.addEventListener('pointermove',onMove);
 for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,end);
 const refresh=()=>{layer.hidden=!canPlay()||(!touchSeen&&!coarse.matches&&navigator.maxTouchPoints===0);if(layer.hidden)reset();refreshSprint();};
 window.addEventListener('blur',reset);
 new MutationObserver(refresh).observe(document.getElementById('lobby'),{attributes:true,attributeFilter:['hidden']});
 refresh();
 return {reset,refreshSprint};
}
