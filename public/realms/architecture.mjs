/* Site styles are original interpretations of medieval building types. The
 * shape is in each building's local frame: +X is always the door approach.
 * Beveled foundations change the actual room walls, not the lot/setback. */
const architectureStyles=Object.freeze({
 flag:['Claim flag','banner',0,'#806144','#aa7256'],
 tent:['Tent','canvas',0,'#a68562','#ccb78e'],
 hovel:['Hovel','thatch',0,'#be9c72','#a4874f'],
 house:['House','gable',0,'#d2b897','#9e5848'],
 home:['Home','jetty',0,'#c8ac85','#854941'],
 gatherer:['Gatherer','shed',.25,'#baaa7a','#86845b'],
 lumber:['Lumberyard','shed',0,'#a17751','#966440'],
 mine:['Mineshaft','turf',.38,'#827a71','#6a734e'],
 store:['Storehouse','barn',0,'#b0946a','#7e7955'],
 market:['Market','pavilion',.36,'#cbad8b','#b17250'],
 bank:['Bank','buttress',.29,'#a6a192','#876f56'],
 smith:['Blacksmith','forge',.19,'#9b8a79','#645866'],
 barracks:['Barracks','hall',0,'#a49b8c','#964f45'],
 range:['Archery range','lean',0,'#ae9869','#777d55'],
 university:['University','clerestory',.29,'#b3a9a1','#755d83'],
 tower:['Watchtower','crenel',.81,'#969489','#85806e'],
 bloomery:['Bloomery','forge',.30,'#9b8270','#784f48'],
 joinery:['Joinery','shed',0,'#b69371','#986949'],
 tannery:['Tannery','lean',.23,'#9d846d','#87775f'],
 dyehouse:['Dyehouse','clerestory',.22,'#b5a086','#865d74'],
 pottery:['Potter’s kiln','kiln',.37,'#b6927c','#a46753'],
 glassworks:['Glassworks','kiln',.32,'#a9a69b','#57847f'],
 gristmill:['Gristmill','mill',.66,'#b2a28a','#82745c'],
 bakehouse:['Bakehouse','forge',.22,'#c6a281','#995838'],
 loomhouse:['Loomhouse','jetty',.18,'#b8a29a','#756984'],
 farmstead:['Farmstead','hayloft',0,'#ba9f76','#a58450']
});
const architectureGenericStyle=Object.freeze(['Workshop','gable',0,'#ba9c79','#886759']);
export function architectureStyle(b,plan){
 const [name,roof,bevel,wall,tiles]=architectureStyles[b.type]??architectureGenericStyle;
 if(b.type==='hovel'){
  const n=plan?.variant??0;
  return {name,roof:['thatch','cruck','turf','lean'][n]??roof,bevel,wall,tiles};
 }
 if(b.type==='house'){
  const n=plan?.variant??0;
  return {name,roof:['gable','jetty','thatch','hall'][n]??roof,bevel,wall,tiles};
 }
 if(b.type==='home'){
  const n=plan?.variant??0;
  return {name,roof:['jetty','clerestory','hall','buttress'][n]??roof,bevel,wall,tiles};
 }
 return {name,roof,bevel,wall,tiles};
}
export function architectureBounds(b){
 const radius=b.radius??.85,cut=architectureStyles[b.type]?.[2]??0;
 return {w:radius*.85,h:radius*.68,gap:.47,cut};
}
const architectureBevelInset=({w,h,cut})=>Math.min(Math.max(0,h-.34),Math.min(w,h)*cut);
export function architectureOutline(b,pad=0){
 const bounds=architectureBounds(b),{w,h}=bounds,x=w+pad,y=h+pad,s=architectureBevelInset(bounds);
 return s?[[x,-y+s],[x,y-s],[x-s,y],[-x+s,y],[-x,y-s],[-x,-y+s],[-x+s,-y],[x-s,-y]]:
  [[x,-y],[x,y],[-x,y],[-x,-y]];
}
export function architectureContains(bounds,u,v){
 const {w,h,cut}=bounds,a=Math.abs(u),b=Math.abs(v);
 return a<w&&b<h&&(!cut||a+b<w+h-architectureBevelInset(bounds));
}
export function architectureWallAt(bounds,u,v,doorOpen){
 const {w,h,gap,cut}=bounds,a=Math.abs(u),b=Math.abs(v),s=architectureBevelInset(bounds),pad=.14;
 if(Math.abs(v)<h-s+pad){
  if(Math.abs(u+w)<pad)return true;
  if(Math.abs(u-w)<pad&&(b>=gap||!doorOpen))return true;
 }
 if(a<w-s+pad&&Math.abs(b-h)<pad)return true;
 return s>0&&a>w-s-pad&&b>h-s-pad&&Math.abs(a+b-(w+h-s))<pad*Math.SQRT2;
}
export function entranceSign(b){
 const style=architectureStyles[b.type];
 if(b.hp<=0||b.buried||b.noSign||b.type==='flag'||!style)return null;
 const label=style[0],a=Number.isFinite(b.angle)?b.angle:(b.facing??0)*Math.PI/2;
 const {w,h,cut}=architectureBounds(b),u=w+.12,v=Math.min(h*(1-cut)-.095,.51);
 return {label,u,v,x:b.x+u*Math.cos(a)-v*Math.sin(a),y:b.y+u*Math.sin(a)+v*Math.cos(a),
  z:b.type==='tent'?.84:1.28,width:Math.max(.38,Math.min(.66,label.length*.053))};
}
