// UI preferences only. Never add layout state to a realm or network frame.
export const LAYOUT_KEY='nan-interface-layout-v1';
const clamp=n=>Math.min(1,Math.max(0,n));
const finitePair=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const limit=128, gap=3;
export function readLayoutPositions(value){
 const clean=Object.create(null);
 if(value&&typeof value==='object'&&!Array.isArray(value))
  for(const [key,pos] of Object.entries(value).slice(0,limit))if(/^[a-z][a-zA-Z0-9-]{0,47}$/.test(key)&&finitePair(pos))
   clean[key]=pos.map(clamp);
 return clean;
}
export function layoutArea(view,rect,[t,r,b,l]){
 const x=view.left+l+gap,y=view.top+t+gap;
 return {x,y,w:Math.max(0,view.right-r-gap-x-rect.width),h:Math.max(0,view.bottom-b-gap-y-rect.height)};
}
export function installLayoutEditor({viewport,dialog,targets,toggles,reset,canEdit,onToggle=()=>{}}){
 const load=()=>{try{return readLayoutPositions(JSON.parse(localStorage.getItem(LAYOUT_KEY)));}catch{return readLayoutPositions(null);}};
 let positions=load(),changed=new Set(),clearAll=false;
 function save(){
  if(!clearAll&&!changed.size)return;
  const merged=clearAll?readLayoutPositions(null):load();
  for(const k of changed){if(positions[k])merged[k]=positions[k];else delete merged[k];}
  for(const k of Object.keys(merged).slice(0,Math.max(0,Object.keys(merged).length-limit)))delete merged[k];
  try{localStorage.setItem(LAYOUT_KEY,JSON.stringify(merged));}catch{}
  changed.clear();clearAll=false;
 }
 window.addEventListener('storage',e=>{
  if(e.key!==LAYOUT_KEY&&e.key!==null)return;
  const newer=load();
  for(const k of changed){if(positions[k])newer[k]=positions[k];else delete newer[k];}
  positions=newer;invalidate();
 });
 const list=[];
 const probe=document.createElement('div');probe.className='layout-safe-probe';probe.setAttribute('aria-hidden','true');viewport.append(probe);
 const keys=()=>list;
 let active=false,selected=null,drag=null,frame=0,padArmed=false;
 const keyFor=p=>p.el===dialog?'sheet-'+(/^[a-z][a-zA-Z0-9-]{0,39}$/.test(dialog.dataset.sheet??'')?dialog.dataset.sheet:'default'):p.id;
 const visible=p=>p.el.getClientRects().length>0&&(!dialog.open||p.el===dialog);
 const panels=()=>keys().filter(visible);
 function area(p,rect){
  const border=p.el===dialog?{left:0,top:0,right:document.documentElement.clientWidth,bottom:document.documentElement.clientHeight}:viewport.getBoundingClientRect();
  const st=getComputedStyle(probe);
  return layoutArea(border,rect,[st.paddingTop,st.paddingRight,st.paddingBottom,st.paddingLeft].map(v=>parseFloat(v)||0));
 }
 function apply(p){
  if(!p.el.getClientRects().length)return;
  const pos=positions[keyFor(p)];
  p.el.toggleAttribute('data-layout-custom',!!pos);
  if(!pos){p.el.style.removeProperty('translate');p.dx=p.dy=0;return;}
  const rect=p.el.getBoundingClientRect(),v=area(p,rect);
  p.dx=v.x+pos[0]*v.w-rect.left+p.dx;
  p.dy=v.y+pos[1]*v.h-rect.top+p.dy;
  p.el.style.translate=p.dx+'px '+p.dy+'px';
 }
 function refresh(){
  frame=0;
  for(const p of keys())apply(p);
  if(active&&!panels().includes(selected))choose(panels()[0]??null);
 }
 function invalidate(){if(!frame)frame=requestAnimationFrame(refresh);}
 function choose(p){
  if(selected)delete selected.el.dataset.layoutSelected;
  selected=p;
  if(p&&active)p.el.dataset.layoutSelected='true';
 }
 function move(p,x,y){
  const rect=p.el.getBoundingClientRect(),v=area(p,rect),k=keyFor(p);
  const a=v.w?clamp((x-v.x)/v.w):positions[k]?.[0]??.5;
  const b=v.h?clamp((y-v.y)/v.h):positions[k]?.[1]??.5;
  changed.add(k);positions[k]=[a,b];apply(p);
 }
 function nudge(p,x,y){
  if(!p||(!x&&!y))return;
  const r=p.el.getBoundingClientRect();move(p,r.left+x,r.top+y);
 }
 function release(){
  if(!drag)return;
  const {button,ident}=drag;drag=null;
  if(button.hasPointerCapture?.(ident))button.releasePointerCapture(ident);
  save();
 }
 const obs=new ResizeObserver(invalidate);obs.observe(viewport);
 for(const [el,id,name] of targets){
  if(!el)continue;
  const p={el,id,dx:0,dy:0};list.push(p);obs.observe(el);el.dataset.layoutPanel=id;
  const g=document.createElement('button');g.className='layout-grip';g.type='button';
  g.textContent='✥';g.title=el===dialog?'Move this menu':'Move '+name;g.setAttribute('aria-label',g.title);
  (el===dialog?el.querySelector('header'):el).prepend(g);
  g.addEventListener('focus',()=>{if(active)choose(p);});
  g.addEventListener('pointerdown',e=>{
   if(!active||e.button!==0||drag)return;
   e.preventDefault();e.stopPropagation();choose(p);g.focus({preventScroll:true});
   const r=el.getBoundingClientRect();drag={button:g,ident:e.pointerId,p,ox:e.clientX-r.left,oy:e.clientY-r.top};
   g.setPointerCapture(e.pointerId);
  });
  g.addEventListener('pointermove',e=>{
   if(drag?.ident!==e.pointerId||drag.button!==g)return;
   move(p,e.clientX-drag.ox,e.clientY-drag.oy);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])g.addEventListener(type,e=>{if(drag?.ident===e.pointerId&&drag.button===g)release();});
  g.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();choose(p);});
 }
 const watch=new MutationObserver(invalidate);
 watch.observe(dialog,{attributes:true,attributeFilter:['open','data-sheet']});
 window.addEventListener('resize',invalidate);
 window.visualViewport?.addEventListener('resize',invalidate);
 document.addEventListener('fullscreenchange',invalidate);
 function set(on,source=null){
  if((on&&!canEdit())||active===on)return;
  release();active=on;padArmed=false;
  document.body.classList.toggle('layout-editing',active);
  for(const b of toggles){b.setAttribute('aria-pressed',String(active));b.title=active?'Lock interface layout':'Move interface panels';}
  if(reset)reset.hidden=!active;
  const preferred=panels().find(p=>source&&p.el.contains(source));
  choose(active?(preferred??panels()[0]??null):null);
  if(!active)save();
  onToggle(active);
  invalidate();
 }
 for(const b of toggles)b.addEventListener('click',()=>set(!active,b));
 reset?.addEventListener('click',()=>{positions=readLayoutPositions(null);changed.clear();clearAll=true;save();refresh();});
 window.addEventListener('pagehide',save);
 const arrows={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
 return {active:()=>active,lock:()=>set(false),sync(){for(const p of list)apply(p);},syncDialog(){const p=list.find(p=>p.el===dialog);if(p)apply(p);invalidate();},
  key(e){
   const writing=e.target?.matches?.('input,textarea,select,[contenteditable=true]');
   if(!e.synthetic&&e.key==='F8'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&canEdit()){
    e.preventDefault();if(!e.repeat)set(!active,e.target);return true;
   }
   if(!active)return false;
   if(e.key==='Escape'){e.preventDefault();set(false);return true;}
   if(!writing&&arrows[e.key]){
    e.preventDefault();nudge(selected,...arrows[e.key].map(x=>x*(e.shiftKey?28:9)));save();
   }
   return true; // Native Tab, typing and button activation still work.
  },
  pad(state,dt,pad){
   if(!active)return false;
   if(state.pushed(pad.back)||state.pushed(pad.menu)||state.pushed(pad.accept)){set(false);return true;}
   const available=panels();let i=available.indexOf(selected);
   if(i<0||state.pushed(pad.zoomOut)||state.pushed(pad.zoomIn)){
    if(i<0)i=0;else i=(i+(state.pushed(pad.zoomOut)?-1:1)+available.length)%available.length;
    choose(available[i]??null);
   }
   if(state.pushed(pad.inventory)&&selected){const k=keyFor(selected);changed.add(k);delete positions[k];apply(selected);save();}
   const [x,y]=state.move;
   const dx=Number(state.down(pad.right))-Number(state.down(pad.left)),dy=Number(state.down(pad.down))-Number(state.down(pad.up));
   if(!x&&!y&&!dx&&!dy)padArmed=true;
   if(padArmed)nudge(selected,(dx||x)*320*dt,(dy||y)*320*dt);
   return true;
  }
 };
}
