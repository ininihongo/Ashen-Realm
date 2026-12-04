export function contextualTapUI(code){
 const start=code.indexOf(' if(press.directTap){');
 const end=code.indexOf(' if(e.shiftKey||e.altKey||press.touch){',start);
 if(start<0||end<0||!code.slice(start,end).includes('void primaryCombat(aim)'))throw Error('Missing mobile tap handler');
 code=code.slice(0,start)+` if(press.directTap){
  const point=screen(e),x=Math.floor(point.x),y=Math.floor(point.y);
  if(!fogShown(cam.mist,x+.5,y+.5,2)||!explored(me(),x,y)){
   selected=null;pointer=null;hud(true);return hint('Move closer to this tile to interact.');
  }
  const tile={sel:'ground',label:'Terrain',x:x+.5,y:y+.5,forceTerrain:true};
  if(touchInspect){touchInspect=false;selected=tile;return open('terrain',tile);}
  const picked=targetAt(point);
  selected=picked??tile;hud(true);
  if(me().hp<=0)return;
  if(picked?.sel==='node'){
   if(guardKey)return;
   const {eye,aim}=lookingAround(),d=distance(eye,picked);pointer=null;
   if(d>1.7||eye.inside||houseLevel(eye))return hint('Move closer to gather this resource.');
   if(!canGather(picked.kind,Math.floor(picked.x),Math.floor(picked.y)))return hint('Nothing to gather here right now.');
   return gatherClick(picked,d>.06?[(picked.x-eye.x)/d,(picked.y-eye.y)/d]:aim);
  }
  if(picked?.sel==='enemy'){
   if(guardKey)return;
   const foe=s.foes[picked.id];
   if(!foe||foe.hp<=0||foe.dead)return;
   const {eye,aim:prior}=lookingAround(),dx=foe.x-eye.x,dy=foe.y-eye.y,d=Math.hypot(dx,dy);
   const aim=d>.02?[dx/d,dy/d]:prior;
   pointer=null;localAim=aim;
   if(s.combatRules===2)return void primaryCombat(aim);
   return void action({action:'attack',target:foe.id,aim});
  }
  if(picked)return void useSelected();
  pointer=null;
  return;
 }
`+code.slice(end);
 const hint="  if(key==='charge')return void order('charge');";
 if(!code.includes(hint))throw Error('Missing touch shortcut handler');
 return code.replace(hint,"  if(key==='useSelected')return void useSelected();\n"+hint);
}
export function contextualTouchMenu(code){
 const old=" <strong>Interaction menu</strong><p>Drag to move. Tap a resource to gather, or tap a direction to attack.</p>";
 if(!code.includes(old))throw Error('Missing mobile help text');
 return code.replace(old,' <strong>Interaction menu</strong><p>Drag to move. Tap a target to act, or an empty tile to select it.</p>')
  .replace("['Use / talk','e']","['Use selection','useSelected'],['Use nearby / finish','e']");
}
