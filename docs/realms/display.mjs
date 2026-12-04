const PREFS='ashen-realms-display-v1';
const layouts=new Set(['windowed','borderless','fullscreen']);
export const SIZE_LIMITS=Object.freeze({width:4096,height:4096,pixels:8_847_360,minWidth:320,minHeight:180});
export const defaultDisplay=Object.freeze({mode:'windowed',resolution:'auto',width:1920,height:1080});
const dimension=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
export function displaySettings(o){
 if(!o||!layouts.has(o.mode)||!['auto','custom'].includes(o.resolution))return null;
 const w=o.width,h=o.height,l=SIZE_LIMITS;
 if(!dimension(w,l.minWidth,l.width)||!dimension(h,l.minHeight,l.height)||w*h>l.pixels)return null;
 return {mode:o.mode,resolution:o.resolution,width:w,height:h};
}
export function displayGeometry(areaWidth,areaHeight,dpr,prefs){
 const areaW=Math.max(1,Number(areaWidth)||1),areaH=Math.max(1,Number(areaHeight)||1);
 if(prefs.resolution==='custom'){
  const widthFits=areaW*prefs.height<=areaH*prefs.width;
  return {width:prefs.width,height:prefs.height,cssWidth:widthFits?areaW:areaH*prefs.width/prefs.height,
   cssHeight:widthFits?areaW*prefs.height/prefs.width:areaH};
 }
 const l=SIZE_LIMITS,scale=Math.min(1.75,Number(dpr)||1,l.width/areaW,l.height/areaH,Math.sqrt(l.pixels/(areaW*areaH)));
 return {width:Math.max(1,Math.floor(areaW*scale)),height:Math.max(1,Math.floor(areaH*scale)),cssWidth:areaW,cssHeight:areaH};
}
export function createDisplay(root,viewport,canvas,ctx,storageKey=k=>k){
 const prefsKey=storageKey(PREFS);
 const doc=root.ownerDocument;
 let prefs={...defaultDisplay};
 try{
  const local=JSON.parse(globalThis.localStorage.getItem(prefsKey));
  if(displaySettings(local)&&local.mode!=='fullscreen')prefs=local;
 }catch{}
 let layout=prefs.mode,returnTo=layout,dirty=true,box=null,dpr=null;
 const saved=()=>{try{globalThis.localStorage.setItem(prefsKey,JSON.stringify(prefs));}catch{}};
 const present=()=>{root.dataset.display=layout;dirty=true;};
 const leaving=()=>{
  if(layout==='fullscreen'&&doc.fullscreenElement!==root){layout=returnTo;present();}
 };
 doc.addEventListener('fullscreenchange',leaving);
 globalThis.addEventListener('resize',()=>{dirty=true;});
 new ResizeObserver(()=>{dirty=true;}).observe(viewport);
 present();
 function resize(camera){
  const ratio=globalThis.devicePixelRatio||1;
  if(!dirty&&dpr===ratio)return;
  dirty=false;dpr=ratio;
  const {width,height,cssWidth,cssHeight}=displayGeometry(viewport.clientWidth,viewport.clientHeight,ratio,prefs);
  if(!box||box.cssWidth!==cssWidth)canvas.style.width=cssWidth+'px';
  if(!box||box.cssHeight!==cssHeight)canvas.style.height=cssHeight+'px';
  if(canvas.width!==width)canvas.width=width;
  if(canvas.height!==height)canvas.height=height;
  const rect=canvas.getBoundingClientRect();
  camera.w=Math.max(1,rect.width);camera.h=Math.max(1,rect.height);
  ctx.setTransform(width/camera.w,0,0,height/camera.h,0,0);
  box={width,height,cssWidth,cssHeight};
 }
 async function apply(values){
  const next=displaySettings(values);
  if(!next)return {ok:false,message:'Use a whole-number resolution from 320 × 180 up to 4096 pixels per side, at most 8.85 million pixels total.'};
  if(next.mode==='fullscreen'){
   if(doc.fullscreenElement!==root){
    if(!root.requestFullscreen||doc.fullscreenEnabled===false)return {ok:false,message:'This browser does not allow fullscreen here. Try Borderless Window, or open the game in its own tab.'};
    try{await root.requestFullscreen();}
    catch{return {ok:false,message:'The browser blocked fullscreen. Try Borderless Window, or open the game in its own tab.'};}
   }
   returnTo=prefs.mode;
   prefs={...next,mode:returnTo};
  }else{
   if(doc.fullscreenElement===root){
    try{await doc.exitFullscreen();}
    catch{return {ok:false,message:'Use Esc to leave browser fullscreen, then try again.'};}
   }
   prefs=next;returnTo=next.mode;
  }
  layout=next.mode;present();saved();
  return {ok:true,message:layout==='fullscreen'?'Fullscreen enabled. Esc returns to your previous layout.':'Display settings saved on this browser.'};
 }
 return {
  resize,apply,
  current:()=>({...prefs,mode:layout}),
  normalLayout:()=>returnTo,
  status:()=>box&&[box.width,box.height],
 };
}
