export const TAP_WINDOW_MS=270,TAP_SLOP_PX=30;
const PINCH_SLOP_PX=10,MIN_PINCH_SPAN_PX=20;
export const TOUCH_PAN_HOLD_MS=180;
const PAN_SLOP_PX=8,PAN_ZOOM_SLOP_PX=5;

export function createTouchCameraGesture(a,b,now){
 const span=(a,b)=>Math.max(MIN_PINCH_SPAN_PX,Math.hypot(a.x-b.x,a.y-b.y));
 const center=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
 let first={...a},second={...b},lastCenter=center(a,b),lastSpan=span(a,b),anchorSpan=lastSpan,heldAt=now;
 let zooming=false,panning=false;
 return {
  rebase(a,b,now){
   first={...a};second={...b};lastCenter=center(a,b);lastSpan=span(a,b);anchorSpan=lastSpan;heldAt=now;
  },
  step(a,b,now){
   const c=center(a,b),d=span(a,b),gap=d-lastSpan;
   const dx=c.x-lastCenter.x,dy=c.y-lastCenter.y;
   const drift=Math.hypot(dx,dy);
   let panX=0,panY=0,zoom=0;
   if(!panning&&now-heldAt>=TOUCH_PAN_HOLD_MS&&drift>=PAN_SLOP_PX){
    const along=(p,ref)=>((p.x-ref.x)*dx+(p.y-ref.y)*dy)/drift;
    if(along(a,first)>=PAN_SLOP_PX/2&&along(b,second)>=PAN_SLOP_PX/2){
     panning=true;
     panX=dx*(1-PAN_SLOP_PX/drift);panY=dy*(1-PAN_SLOP_PX/drift);
    }
   }else if(panning){panX=dx;panY=dy;}
   const slop=panning?PAN_ZOOM_SLOP_PX:zooming?0:PINCH_SLOP_PX;
   if(gap&&Math.abs(gap)>=slop){
    zoom=Math.log(d/(lastSpan+(zooming||panning?0:Math.sign(gap)*slop)));
    lastSpan=d;zooming=true;
   }
   if(panning)lastCenter=c;
   else if(now-heldAt<TOUCH_PAN_HOLD_MS||Math.abs(d-anchorSpan)>=PAN_SLOP_PX){
    first={...a};second={...b};lastCenter=c;anchorSpan=d;
   }
   return {locked:panning||zooming,panX,panY,zoom};
  }
 };
}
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
export function attachTouchControls({canvas,canPlay,canDouble=()=>true,move,tap,doubleTap,pinchZoom=()=>{},panCamera=()=>{},sprintButton=null,canSprint=canPlay,toggleSprint=()=>{}}){
 const root=canvas.parentElement,layer=document.createElement('div');
 layer.className='touch-controls';layer.hidden=true;
 layer.innerHTML='<div class="touch-pad" hidden aria-hidden="true"><i></i></div>';
 const pad=layer.firstElementChild;
 const gestures=createMapTapGesture({single:e=>{if(canPlay())tap(e);},
  double:e=>{if(canPlay()&&canDouble())doubleTap(e);}});
 root.append(layer);
 let finger=null,touchSeen=false,sprintFinger=null,lastSprintTap=-Infinity;
 const secondary=new Map(),contacts=new Map();
 let pinch=null,pinchLocked=false,pinchFrame=0;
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
 function reset(){
  if(pinchFrame)cancelAnimationFrame(pinchFrame);
  pinchFrame=0;clearStick();secondary.clear();contacts.clear();pinch=null;pinchLocked=false;gestures.clear();
 }
 function flushPinch(){
  if(pinchFrame)cancelAnimationFrame(pinchFrame);
  pinchFrame=0;
  if(!pinch||!canPlay())return;
  const a=contacts.get(pinch.first),b=contacts.get(pinch.second);
  if(!a||!b)return;
  const {locked,panX,panY,zoom}=pinch.camera.step(a,b,performance.now());
  if(!locked)return;
  if(!pinchLocked){
   pinchLocked=true;
   // Camera gestures cannot turn into character movement, taps, or
   // attacks when the first finger is lifted.
   gestures.clear();clearStick();secondary.clear();
  }
  if(zoom)pinchZoom(zoom);
  if(panX||panY)panCamera(panX,panY);
 }
 function steerPinch(id){
  if(!pinch||id!==pinch.first&&id!==pinch.second)return pinchLocked;
  // A moving joystick plus a stationary/offhand tap still moves and acts.
  // A deliberate drag with the other finger can take over the camera.
  if(!pinchLocked&&finger?.dragged&&!secondary.get(pinch.second)?.dragged){
   pinch.camera.rebase(contacts.get(pinch.first),contacts.get(pinch.second),performance.now());
   return false;
  }
  // Pair the two pointer updates before interpreting their centroid and
  // separation, so a parallel drag isn't a series of tiny zooms.
  if(!pinchFrame)pinchFrame=requestAnimationFrame(flushPinch);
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
    const started=performance.now();
    pinch={first:finger.id,second:id,started,camera:createTouchCameraGesture(contacts.get(finger.id),contacts.get(id),started)};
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
  if(!contacts.has(event.pointerId))return;
  if(pinch&&(event.pointerId===pinch.first||event.pointerId===pinch.second)){
   if(pinchFrame&&event.type==='pointerup')flushPinch();
   if(pinchFrame)cancelAnimationFrame(pinchFrame);
   pinchFrame=0;
   if(!pinchLocked&&!finger?.dragged&&performance.now()-pinch.started>=TOUCH_PAN_HOLD_MS){
    pinchLocked=true;gestures.clear();clearStick();secondary.clear();
   }
   pinch=null;
  }
  contacts.delete(event.pointerId);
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
