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
 well:['Well','open',0,'#aaa490','#5b8891'],
 lumber:['Lumberyard','shed',0,'#a17751','#966440'],
 mine:['Mineshaft','turf',.38,'#827a71','#6a734e'],
 store:['Storehouse','barn',0,'#b0946a','#7e7955'],
 market:['Market','pavilion',.36,'#cbad8b','#b17250'],
 bank:['Bank','buttress',.29,'#a6a192','#876f56'],
 tavern:['Tavern','hall',.16,'#c49a70','#874931'],
 school:['School','schoolbell',.16,'#c6aa78','#42625d'],
 smith:['Blacksmith','forge',.19,'#9b8a79','#645866'],
 builder:['Construction Hut','shed',.16,'#aa8b64','#746244'],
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
 if(b?.type==='well')return null;
 const style=architectureStyles[b.type];
 if(b.hp<=0||b.buried||b.noSign||b.type==='flag'||!style)return null;
 const label=style[0],a=Number.isFinite(b.angle)?b.angle:(b.facing??0)*Math.PI/2;
 const {w,h,cut}=architectureBounds(b),u=w+.12,v=Math.min(h*(1-cut)-.095,.51);
 return {label,u,v,x:b.x+u*Math.cos(a)-v*Math.sin(a),y:b.y+u*Math.sin(a)+v*Math.cos(a),
  z:b.type==='tent'?.84:1.28,width:Math.max(.38,Math.min(.66,label.length*.053))};
}

const residenceFurniture=[
 [[['hearth',-.55,-.17],['table',-.03,.27],['basket',.48,-.54],['cot',-.49,.55]], [['cot',-.56,.02],['chest',.23,.04]], [['books',-.54,-.06],['table',.27,.08]]],
 [[['hearth',-.55,.30],['counter',.05,.40],['sack',-.54,-.55],['cot',.31,-.60]], [['cot',.28,.00],['chest',-.56,.05]], [['loom',-.55,.06],['stool',.22,-.07]]],
 [[['hearth',-.60,-.49],['table',.09,-.31],['logs',.28,.60],['cot',-.56,.50]], [['cot',-.53,.02],['table',.31,.04],['bowl',.31,.04,.36]], [['shelf',-.60,-.03],['counter',.24,.07]]],
 [[['hearth',-.57,.47],['bench',-.49,-.20],['chest',.42,.56],['cot',.39,-.57]], [['cot',.33,-.01],['books',-.57,.00]], [['lectern',-.54,.08],['chest',.35,-.05]]]
];
const campFurnishings=[['cot',-.47,.38],['sack',-.45,-.47],['chest',-.18,-.45]];

export function residenceLayout(b,story,plan){
 if(b.type==='tent')return campFurnishings;
 if(!plan)return null;
 const variant=plan.variant??0,layout=(residenceFurniture[variant]??residenceFurniture[0])[Math.min(2,story)];
 if(plan.stories>1&&story===0){
  const furnishing=layout.filter(a=>a[0]!=='cot');
  if(b.familyCot)furnishing.push(['cot',-.43,plan.ramps[0]?.v<0?.73:-.73]);
  return furnishing;
 }
 return layout;
}
// Normalized positions leave the center aisle and the doorway clear.
export const SCHOOL_SEATS=Object.freeze([
 [-.24,-.55],[-.24,.55],[.13,-.55],[.13,.55],
 [.50,-.55],[.50,.55]
].map(Object.freeze));
export const SCHOOL_TEACHER=Object.freeze([-.48,0]);
export function schoolRoomPoint(b,index=0){
 const points=index<0?SCHOOL_TEACHER:SCHOOL_SEATS[Math.max(0,Math.floor(index)||0)%SCHOOL_SEATS.length];
 const {w,h}=architectureBounds(b),u=points[0]*w,v=points[1]*h;
 const a=Number.isFinite(b.angle)?b.angle:(b.facing??0)*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
 return {x:b.x+u*c-v*s,y:b.y+u*s+v*c};
}
export const TAVERN_COTS=Object.freeze([[-.70,.58],[-.70,-.58],[-.30,.63],[-.30,-.64]].map(Object.freeze));
export function architectureBed(b,story,plan){
 const layout=residenceLayout(b,story,plan),cot=layout?.find(row=>row[0]==='cot');if(!cot)return null;
 const {w,h}=architectureBounds(b),x=cot[1]*w,y=cot[2]*h,half=.15*Math.max(.44,Math.min(1.35,w,h*1.24));
 return plan?.ramps?.some(r=>(r.lower===story||r.lower+1===story)&&Math.abs(y-r.v)<r.half+half+.06)?null:{x,y};
}
