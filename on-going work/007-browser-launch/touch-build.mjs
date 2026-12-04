export function installTouchHooks(source){
 function replace(needle,replacement){
  if(!source.includes(needle))throw Error('Missing touch integration point: '+needle);
  source=source.replace(needle,replacement);
 }
 source="import {attachTouchControls} from './touch.mjs';\n"+source;
 source=source.replaceAll('keys.size','movingInput()');
 replace('function sample(now){',`let touchX=0,touchY=0;
 const movingInput=()=>keys.size||touchX!==0||touchY!==0;
 let resetTouch=()=>{},touchInspect=false;
 function sample(now){`);
 replace("const u=Number(keys.has('d'))-Number(keys.has('a')),v=Number(keys.has('s'))-Number(keys.has('w'));","const u=touchX||touchY?touchX:Number(keys.has('d'))-Number(keys.has('a')),v=touchX||touchY?touchY:Number(keys.has('s'))-Number(keys.has('w'));");
 replace("const [x,y]=cam.fp?perspectiveAxes(u,v,cam.fp.yaw):keyboardWorldAxes(u,v,drawingRelief);","const onTouch=touchX!==0||touchY!==0,touchDirection=onTouch&&drawingRelief?screenShift3d(cam,u,v):null;const [x,y]=touchDirection?[touchDirection.x,touchDirection.y]:cam.fp?perspectiveAxes(u,v,cam.fp.yaw):keyboardWorldAxes(u,v,drawingRelief);");
 replace("replayRealmMotion(s,p,[[x,y,ms]]);","replayRealmMotion(s,p,[[x,y,onTouch?ms*Math.min(1,Math.hypot(u,v)):ms]]);");
 replace(" keys.clear();inputClock=performance.now();"," resetTouch();keys.clear();inputClock=performance.now();");
 replace("if(e.pointerType!=='mouse'){e.preventDefault();mapPress(e,true);}","if(e.pointerType==='pen'){e.preventDefault();mapPress(e,true);}");
 replace("if(e.pointerType!=='mouse')mapRelease(e);","if(e.pointerType==='pen')mapRelease(e);");
 replace(" if(!press.touch)updateMouseAim(e);"," if(press.directTap)pointer={x:e.clientX,y:e.clientY};else if(!press.touch)updateMouseAim(e);");
 replace(" if(e.shiftKey||e.altKey||press.touch){",` if(press.directTap){
  const point=screen(e);
  if(touchInspect){touchInspect=false;const tile={sel:'ground',label:'Terrain',x:Math.floor(point.x)+.5,y:Math.floor(point.y)+.5,forceTerrain:true};selected=tile;return open('terrain',tile);}
  const picked=targetAt(point);selected=picked?.sel==='node'?null:picked;hud(true);
  if(guardKey||me().hp<=0)return;
  if(picked?.sel==='node'){
   const {eye,aim}=lookingAround(),d=distance(eye,picked);
   if(d>1.7||eye.inside||houseLevel(eye))return hint('Move closer to gather this resource.');
   if(!canGather(picked.kind,Math.floor(picked.x),Math.floor(picked.y)))return hint('Nothing to gather here right now.');
   return gatherClick(picked,d>.06?[(picked.x-eye.x)/d,(picked.y-eye.y)/d]:aim);
  }
  if(['building','drop','ballista','site','project','bed','door','person','partner'].includes(picked?.sel))return void useSelected();
  const {eye,aim}=lookingAround();pointer=null;
  if(s.combatRules===2)return void primaryCombat(aim);
  const foe=frontActor(eye,aim);if(foe)return void action({action:'attack',target:foe.id,aim});
  return;
 }
 if(e.shiftKey||e.altKey||press.touch){`);
 replace("window.addEventListener('keydown',keydown);",`const touchControls=attachTouchControls({
 canvas,canPlay:()=>!!mode&&!$('dialog').open&&!cam.fp&&me().hp>0,
 move(x,y){sample(performance.now());touchX=x;touchY=y;},
 tap(e){drag={button:0,directTap:true};mapRelease(e);},
 stop:stopMotion,block:on=>blockInput('button',on),
 shortcut(key){
  if(['build','spellbook','pack','quests','special','ledger','radio','room','options','display','help'].includes(key))return $(key).click();
  if(key==='charge')return void order('charge');
  if(key==='inspect'){if(!placing){touchInspect=true;hint('Tap a terrain tile to inspect it.');}return;}
  if(key==='undoFlag'){if(placing?.type==='marketZone'&&!placing.pending&&placing.points.length){placing.points.pop();hud();}return;}
  if(key==='escape')touchInspect=false;
  keydown({key,target:canvas,preventDefault(){}});
 }
 });
 resetTouch=()=>touchControls.reset();
 window.addEventListener('keydown',keydown);`);
 return source;
}
