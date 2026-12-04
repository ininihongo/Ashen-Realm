export function attachTouchControls({canvas,canPlay,move,tap,stop,shortcut,block}){
 const root=canvas.parentElement;
 const layer=document.createElement('div');
 layer.className='touch-controls';layer.hidden=true;
 layer.innerHTML=`<div class="touch-pad" hidden aria-hidden="true"><i></i></div>
 <button type="button" class="touch-menu-button" aria-label="Interaction menu" aria-controls="touch-menu" aria-expanded="false">☰</button>
 <section class="touch-menu" id="touch-menu" hidden aria-label="Interaction menu">
 <strong>Interaction menu</strong><p>Drag to move. Tap a target to act. While moving, tap with another finger.</p>
 <div class="touch-menu-grid"></div></section>`;
 const entries=[
  ['Use selection','useSelected'],['Use nearby / finish','e'],['Build','build'],['Spellbook','spellbook'],['Pack','pack'],
  ['Quests','quests'],['SPECIAL','special'],['Town ledger','ledger'],['Field guide','radio'],
  ['Realm','room'],['Game options','options'],['Display','display'],['Controls','help'],
  ['Melee formation','1'],['Ranged formation','2'],['Magic formation','3'],
  ['Charge','charge'],['Hold position','g'],['Follow','f'],
  ['Inspect terrain','inspect'],['Undo market flag','undoFlag'],['Heal','h'],['Shield','r'],['Zoom in','arrowup'],['Zoom out','arrowdown'],['Cancel / wake','escape']
 ];
 const trigger=layer.querySelector('button'),menu=layer.querySelector('section'),grid=layer.querySelector('.touch-menu-grid'),pad=layer.querySelector('.touch-pad');
 root.append(layer);
 let finger=null;const secondary=new Map();
 function closeMenu(){menu.hidden=true;trigger.setAttribute('aria-expanded','false');}
 function clearStick(){finger=null;pad.hidden=true;move(0,0);}
 function reset(){clearStick();secondary.clear();}
 for(const [label,key] of entries){
  const el=document.createElement('button');el.type='button';el.textContent=label;el.dataset.touchAction=key;
  el.onclick=()=>{closeMenu();if(canPlay())shortcut(key);};
  grid.append(el);
 }
 const guard=document.createElement('button');guard.type='button';guard.textContent='Hold to block';
 guard.onpointerdown=e=>{e.preventDefault();if(canPlay()){guard.setPointerCapture(e.pointerId);block(true);}};
 for(const name of ['pointerup','pointercancel','lostpointercapture'])guard.addEventListener(name,()=>block(false));
 grid.append(guard);
 trigger.onclick=()=>{
  if(!canPlay())return;
  const open=menu.hidden;reset();stop();
  menu.hidden=!open;trigger.setAttribute('aria-expanded',String(open));
 };
 function start(event){
  if(event.pointerType!=='touch'||!canPlay())return;
  event.preventDefault();
  layer.hidden=false;
  if(!menu.hidden){closeMenu();return;}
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
  finger.dragged=true;pad.hidden=false;
  const radius=38,scale=Math.max(radius,d);
  pad.style.setProperty('--stick-x',(dx/scale*radius)+'px');
  pad.style.setProperty('--stick-y',(dy/scale*radius)+'px');
  move(d<6?0:dx/scale,d<6?0:dy/scale);
 }
 function end(event){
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
 }
 canvas.addEventListener('pointerdown',start,{passive:false});
 canvas.addEventListener('pointermove',onMove);
 for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,end);
 const refresh=()=>{layer.hidden=!canPlay()||(!matchMedia('(any-pointer: coarse)').matches&&navigator.maxTouchPoints===0);if(layer.hidden){reset();closeMenu();}};
 window.addEventListener('blur',()=>{reset();closeMenu();});
 new MutationObserver(refresh).observe(document.getElementById('lobby'),{attributes:true,attributeFilter:['hidden']});
 refresh();
 return {reset,closeMenu};
}
