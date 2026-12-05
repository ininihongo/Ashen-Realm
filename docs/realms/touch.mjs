export const TAP_WINDOW_MS=270,TAP_SLOP_PX=30;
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
export function attachTouchControls({canvas,canPlay,canDouble=()=>true,move,tap,doubleTap,sprintButton=null,canSprint=canPlay,toggleSprint=()=>{}}){
 const root=canvas.parentElement,layer=document.createElement('div');
 layer.className='touch-controls';layer.hidden=true;
 layer.innerHTML='<div class="touch-pad" hidden aria-hidden="true"><i></i></div>';
 const pad=layer.firstElementChild;
 const gestures=createMapTapGesture({single:e=>{if(canPlay())tap(e);},
  double:e=>{if(canPlay()&&canDouble())doubleTap(e);}});
 root.append(layer);
 let finger=null,touchSeen=false,sprintFinger=null,lastSprintTap=-Infinity;
 const secondary=new Map(),coarse=matchMedia('(any-pointer: coarse)');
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
 function reset(){clearStick();secondary.clear();gestures.clear();}
 function start(event){
  if(event.pointerType!=='touch'||!canPlay())return;
  event.preventDefault();
  touchSeen=true;layer.hidden=false;refreshSprint();
  const id=event.pointerId;
  if(finger||secondary.size){
   if(secondary.size>=3)return;
   if(finger)finger.usedForChord=true;
   secondary.set(id,{x:event.clientX,y:event.clientY,dragged:false});
   canvas.setPointerCapture(id);
   return;
  }
  const rect=root.getBoundingClientRect();
  finger={id,x:event.clientX,y:event.clientY,dragged:false,usedForChord:false};
  pad.style.left=(finger.x-rect.left)+'px';pad.style.top=(finger.y-rect.top)+'px';
  canvas.setPointerCapture(id);
 }
 function onMove(event){
  const other=secondary.get(event.pointerId);
  if(other){if(Math.hypot(event.clientX-other.x,event.clientY-other.y)>=9)other.dragged=true;return;}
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
