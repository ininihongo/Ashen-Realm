export function independentFingers(input){
 let code=input;
 function replace(a,b){if(!code.includes(a))throw Error('Missing touch control anchor: '+a);code=code.replace(a,b);}
 replace(" let finger=null;", " let finger=null;const secondary=new Map();");
 replace(" function reset(){finger=null;pad.hidden=true;move(0,0);}", " function clearStick(){finger=null;pad.hidden=true;move(0,0);}\n function reset(){clearStick();secondary.clear();}");
 replace("  if(finger)return;\n  const rect=root.getBoundingClientRect(),id=event.pointerId;\n  stop();\n  finger={id,x:event.clientX,y:event.clientY,dragged:false};", `  const id=event.pointerId;
  if(finger||secondary.size){
   if(secondary.size>=3)return;
   if(finger)finger.usedForChord=true;
   secondary.set(id,{x:event.clientX,y:event.clientY,dragged:false});
   canvas.setPointerCapture(id);
   return;
  }
  const rect=root.getBoundingClientRect();
  finger={id,x:event.clientX,y:event.clientY,dragged:false,usedForChord:false};`);
 replace(" function onMove(event){\n  if(!finger", ` function onMove(event){
  const other=secondary.get(event.pointerId);
  if(other){if(Math.hypot(event.clientX-other.x,event.clientY-other.y)>=9)other.dragged=true;return;}
  if(!finger`);
 replace(` function end(event){
  if(!finger||event.pointerId!==finger.id)return;
  const isTap=event.type==='pointerup'&&!finger.dragged;
  reset();
  if(isTap&&canPlay())tap(event);
 }`,` function end(event){
  const other=secondary.get(event.pointerId);
  if(other){
   secondary.delete(event.pointerId);
   if(event.type==='pointerup'&&!other.dragged&&canPlay())tap(event);
   return;
  }
  if(!finger||event.pointerId!==finger.id)return;
  const isTap=event.type==='pointerup'&&!finger.dragged&&!finger.usedForChord;
  clearStick();
  if(isTap&&canPlay())tap(event);
 }`);
 replace('Drag to move. Tap a target to act, or an empty tile to select it.','Drag to move. Tap a target to act. While moving, tap with another finger.');
 return code;
}
