import {awardCivicLabor} from './civic-ranks.mjs';
import {INDUSTRY_ITEMS,INDUSTRY_RECIPES} from './industry.mjs';
import {DAY,realmCalendarTime,realmDayLength,cellKey,chunkAt,hash,wetPlacementTile,wetPlacementFootprint,nodeAt,roadTier,wallBlocks} from './world.mjs';
import {GEAR,display,itemPrice} from './rules.mjs';
import {GEAR_BLUEPRINTS,gearBuild,gearCommissionCost,generateGearPart,gearEquippedItem} from './gear.mjs';

const civicOk=message=>({ok:true,message});
const civicNo=message=>({ok:false,message});
const civicItems=['food','water','wood','fiber','stone','ore','crystal','seed','dirt',...Object.keys(INDUSTRY_ITEMS)];
const civForSale=new Set(civicItems);
export const TAVERN_MENU=Object.freeze({food:3,water:5,bread:7,stew:9});
const civTavernItems=Object.keys(TAVERN_MENU);
const civGap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const civCoins=(o,k='gold')=>Number.isSafeInteger(o?.[k])&&o[k]>0?o[k]:0;
const civEnsure=(o,k)=>o[k]??={};
const civClean=(o,k,n)=>n>0?o[k]=n:delete o[k];
const civIncrement=(o,k,n)=>civClean(o,k,civCoins(o,k)+n);
const civNearest=(rows,to)=>rows.reduce((winner,b)=>!winner||civGap(b,to)<civGap(winner,to)?b:winner,null);
function civMove(from,to,k,n){
 const amount=Math.min(civCoins(from,k),Math.max(0,Math.floor(n)));
 if(amount){civIncrement(from,k,-amount);civIncrement(to,k,amount);}
 return amount;
}
const civByDay=s=>Math.floor(realmCalendarTime(s)/DAY);
const civDayPhase=s=>((realmCalendarTime(s)%DAY)+DAY)%DAY;
const civDaylight=s=>civDayPhase(s)>=10&&civDayPhase(s)<140;
const civicShift=s=>civDayPhase(s)>=10&&civDayPhase(s)<134;
const civValidId=(o,k)=>typeof k==='string'&&o&&Object.hasOwn(o,k)?o[k]:null;
// Mail, food and coins in a resident’s personal pack are not work freight.
const civCountPackLoad=pack=>Object.keys(pack??{}).some(k=>!['gold','food','water'].includes(k)&&civCoins(pack,k)>0);
const civStalled=(n)=>n?.civicStall?.phase==='open';

export function civicWork(s,n,units=1){
 if(!s.localDialogue||!n||!Number.isSafeInteger(units)||units<=0)return 0;
 const c=civEnsure(n,'civic');const cap=Number.MAX_SAFE_INTEGER;
 c.payDue=Math.min(cap,(c.payDue??0)+units);
 if(s.royalRealms===1)awardCivicLabor(s,n,units);
 return c.payDue;
}
export function civicEat(s,n){
 if(!s.localDialogue)return false;
 const purse=civicPurse(n);
 const food=civCoins(n.householdGoods,'food')?n.householdGoods:purse;
 const water=civCoins(n.householdGoods,'water')?n.householdGoods:purse;
 if(!civCoins(food,'food')||!civCoins(water,'water'))return false;
 civIncrement(food,'food',-1);civIncrement(water,'water',-1);
 n.mealUntil=s.time+realmDayLength(s);return true;
}

function civOrient(a,b,c){return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);}
function civOnEdge(a,b,c){
 return Math.abs(civOrient(a,b,c))<1e-7&&Math.min(a.x,b.x)-1e-7<=c.x&&c.x<=Math.max(a.x,b.x)+1e-7&&Math.min(a.y,b.y)-1e-7<=c.y&&c.y<=Math.max(a.y,b.y)+1e-7;
}
function civIntersects(a,b,c,d){
 const a1=civOrient(a,b,c),a2=civOrient(a,b,d),b1=civOrient(c,d,a),b2=civOrient(c,d,b);
 return a1*a2<0&&b1*b2<0||civOnEdge(a,b,c)||civOnEdge(a,b,d)||civOnEdge(c,d,a)||civOnEdge(c,d,b);
}
export function insideMarketZone(points,x,y){
 const test={x,y};let inside=false;
 for(let j=points.length-1,i=0;i<points.length;j=i++){
  const a=points[j],b=points[i];
  if(civOnEdge(a,b,test))return true;
  if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }
 return inside;
}
const civOwns=(s,f,x,y)=>s.claims[cellKey(...chunkAt(x,y))]===f.id;
function civStallGround(s,x,y,places){
 const i=Math.floor(x),j=Math.floor(y);
 return !wetPlacementFootprint(s,x,y,.75)&&[null,undefined,'clear'].includes(nodeAt(s,i,j))&&!roadTier(s,i,j)&&!wallBlocks(s,x,y,.8)&&
  !places.some(b=>civGap({x,y},b)<b.radius+.95);
}
export function defineMarketZone(s,p,id,input,canBuild=null){
 const f=civValidId(s.buildings,id);
 if(!s.localDialogue||!f||f.type!=='flag'||f.generated||f.hp<=0||!(canBuild?canBuild(s,p,f):(f.owner??2)===p.role)||p.ghost||p.hp<=0||civGap(f,p)>8)
  return civicNo('Stand at your own claim banner to mark a market zone.');
 if(!Array.isArray(input)||input.length<3||input.length>12)return civicNo('Place between three and twelve flags to mark the market.');
 const points=[];
 for(const o of input){
  if(!o||typeof o.x!=='number'||typeof o.y!=='number'||!Number.isFinite(o.x+o.y))return civicNo('Choose valid flag positions.');
  const q={x:Math.floor(o.x)+.5,y:Math.floor(o.y)+.5};
  if(wetPlacementTile(s,q.x,q.y)||!civOwns(s,f,q.x,q.y)||civGap(q,f)>18||points.some(a=>civGap(q,a)<.9))
   return civicNo('Use separate flags on claimed tiles within 18 tiles of the banner.');
  points.push(q);
 }
 let area=0;
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length];
  area+=a.x*b.y-b.x*a.y;
  for(let j=0;j<i-1;j++){
   if(j===0&&i===points.length-1)continue;
   if(civIntersects(a,b,points[j],points[j+1]))return civicNo('The market boundary crosses itself. Walk its perimeter in order.');
  }
 }
 if(Math.abs(area)<12||Math.abs(area)>280)return civicNo('Mark an area between 6 and 140 square tiles.');
 const l=Math.min(...points.map(a=>a.x)),r=Math.max(...points.map(a=>a.x)),t=Math.min(...points.map(a=>a.y)),b=Math.max(...points.map(a=>a.y));
 const candidates=[],places=Object.values(s.buildings).filter(o=>o.hp>0);
 for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
  if(!insideMarketZone(points,x,y))continue;
  if(!civOwns(s,f,x,y))return civicNo('The whole market must be within your claim.');
  if(civStallGround(s,x,y,places))candidates.push({x,y});
 }
 // A single dry tile on a flag line isn't enough to hold a tent.
 const inset=candidates.filter(({x,y})=>[[.65,0],[-.65,0],[0,.65],[0,-.65]].every(([u,v])=>insideMarketZone(points,x+u,y+v)));
 if(!inset.length)return civicNo('Leave clear, dry room inside the flags for at least one stall.');
 if(Object.values(s.people).some(n=>n.flag===f.id&&n.civicStall))return civicNo('Wait for current merchants to pack up and settle their tills before moving the market.');
 const center={x:(l+r)/2,y:(t+b)/2},slots=[];
 for(const point of inset.sort((a,b)=>civGap(a,center)-civGap(b,center))){
  if(slots.every(a=>civGap(a,point)>=2.4))slots.push(point);
  if(slots.length>=6)break;
 }
 f.marketZone={points,slots};
 return civicOk('Market zone marked with '+slots.length+' stall '+(slots.length===1?'space.':'spaces.'));
}

const civRealmCivicCache=new WeakMap();
function civDistrict(s,f){
 let c=civRealmCivicCache.get(s);
 if(!c||c.rev!==s.mapRevision||c.until<=s.time||c.from>s.time){
  c={from:s.time,until:s.time+.65,rev:s.mapRevision,districts:new Map()};
  const at=id=>{
   let r=c.districts.get(id);
   if(!r){r={pop:[],banks:[],stores:[],smiths:[],levies:[]};c.districts.set(id,r);}
   return r;
  };
  for(const b of Object.values(s.buildings))if(b.hp>0&&['bank','store','smith','tavern'].includes(b.type))at(b.flag)[b.type==='tavern'?'levies':b.type+'s'].push(b);
  for(const n of Object.values(s.people))if(n.hp>0)at(n.flag).pop.push(n);
  civRealmCivicCache.set(s,c);
 }
 return c.districts.get(f.id)??{pop:[],banks:[],stores:[],smiths:[],levies:[]};
}
function civPriceOf(s,k,h){return Math.max(1,Math.floor(h.price?.(s,k,'buy')??itemPrice(k)));}
const civHandoff=(s,n,b,dt,h,inside=false)=>inside&&h.walkToWork?h.walkToWork(s,n,b,dt):h.walk(s,n,inside?b:h.atBuilding(b),dt,2.85);
const civSpendable=(s,b,k,h)=>Math.min(civCoins(b.stock,k),Math.max(0,h.freeAt?.(s,b,k)??civCoins(b.stock,k)));
const civAgeFuel=(s,n)=>n.home&&s.buildings[n.home]?.hp>0?s.buildings[n.home]:null;
const civSaleNote=(s,h,type,data)=>h.note?.(s,type,data);

export function civicMarketSale(s,n,gross,units=1){
 if(!s.localDialogue||!n?.civicStall||!Number.isSafeInteger(gross)||gross<=0)return;
 const q=n.civicStall;
 q.units=(q.units??0)+units;
}
export function civicSmithSale(s,b,gross){
 if(!s.localDialogue||b?.type!=='smith'||!Number.isSafeInteger(gross)||gross<1)return;
 civRecordLevy(b,gross);
}
function civRecordLevy(b,gross){
 const tax=(b.civicTaxRemainder??0)+gross;
 b.civicTaxRemainder=tax%4;b.civicTaxDue=(b.civicTaxDue??0)+Math.floor(tax/4);
}
export function buyTavernServing(s,p,b,k,h={}){
 if(!s.localDialogue||b?.type!=='tavern'||b.hp<=0||p.hp<=0||p.ghost||p.inside!==b.id||civGap(p,b)>b.radius+1||!Object.hasOwn(TAVERN_MENU,k))return civicNo('Enter a tavern and choose an item on the menu.');
 if(!civCoins(b.stock,k))return civicNo('The tavern is out of '+display(k).toLowerCase()+'.');
 const staff=civDistrict(s,s.buildings[b.flag]??{id:b.flag}).pop.some(n=>n.hp>0&&n.job===b.id&&n.inside===b.id&&!n.event&&!n.party&&!n.unit);
 if(!staff)return civicNo('The innkeeper is away. Try again after they return.');
 const purse=p.role?p.pack:(civCoins(p.civic?.purse)>=TAVERN_MENU[k]?p.civic.purse:p.pack);
 const cost=TAVERN_MENU[k];
 if(civCoins(purse)<cost)return civicNo('You need '+cost+' gold.');
 civMove(purse,b.stock,'gold',cost);
 civMove(b.stock,p.role?p.pack:purse,k,1);
 civRecordLevy(b,cost);
 civSaleNote(s,h,'tavern.retail',{person:p.id,tavern:b.id,item:k,amount:cost,town:b.flag});
 return civicOk('Bought '+display(k).toLowerCase()+' for '+cost+' gold.');
}
function civTavernWork(s,n,b,dt,h,m){
 const c=civEnsure(n,'civic');
 if(c.tavernCargo&&c.tavernCargo.tavern!==b?.id){
  const old=s.buildings[c.tavernCargo.tavern];
  const dest=old?.hp>0?old:civNearest(m.stores,n);
  if(!dest)return false; // Keep carrying it until a valid depot exists.
  if(!civHandoff(s,n,dest,dt,h,dest.type==='tavern'))return true;
  for(const k of civTavernItems)civMove(c.tavernCargo.goods,dest.stock,k,civCoins(c.tavernCargo.goods,k));
  delete c.tavernCargo;return true;
 }
 if(b?.type!=='tavern'||b.hp<=0)return false;
 if(c.tavernCargo){
  if(!civHandoff(s,n,b,dt,h,true))return true;
  for(const k of civTavernItems)civMove(c.tavernCargo.goods,b.stock,k,civCoins(c.tavernCargo.goods,k));
  delete c.tavernCargo;civicWork(s,n,1);
 }
 if(civicShift(s)&&(c.tavernCheckAt??0)<=s.time){
  c.tavernCheckAt=s.time+3;
  c.tavernSource=civNearest(m.stores.filter(st=>st.hp>0&&civTavernItems.some(k=>civCoins(b.stock,k)<=3&&civSpendable(s,st,k,h)>0)),n)?.id??null;
 }
 const src=civicShift(s)&&s.buildings[c.tavernSource];
 if(src?.hp>0&&src.flag===b.flag){
  if(!civHandoff(s,n,src,dt,h))return true;
  const goods={};
  for(const k of civTavernItems)civMove(src.stock,goods,k,Math.min(8-civCoins(b.stock,k),civSpendable(s,src,k,h)));
  if(Object.keys(goods).length)c.tavernCargo={tavern:b.id,goods};
  c.tavernSource=null;
  return true;
 }
 if(civicShift(s)||Object.values(b.tavernGuests??{}).some(v=>v>s.time)){
  civHandoff(s,n,b,dt,h,true);return true;
 }
 return false;
}
function civBuyStall(s,p,n,k,h){
 const q=n?.civicStall;
 if(!q||q.phase!=='open'||!n.hp||!civForSale.has(k)||!civCoins(q.stock,k))return civicNo('This stall does not have that item.');
 const cost=civPriceOf(s,k,h),purse=civicPurse(p);
 if(civCoins(purse)<cost)return civicNo('You need '+cost+' gold.');
 civMove(purse,q.till,'gold',cost);civMove(q.stock,purse,k,1);
 civicMarketSale(s,n,cost);
 h.talk?.(s,p,n);
 civSaleNote(s,h,'market.retail',{person:p.id,vendor:n.id,item:k,amount:cost,town:n.flag});
 return civicOk('Bought '+display(k).toLowerCase()+' for '+cost+' gold.');
}
export function buyCivicStall(s,p,id,k,h={}){
 const n=civValidId(s.people,id),q=n?.civicStall;
 if(!s.localDialogue||!q||p.hp<=0||p.ghost||civGap(p,n)>2.4||civGap(p,q)>2.55||
    (p.inside??null)!==(q.counter??null)||(n.inside??null)!==(q.counter??null)||
    (q.counter&&(!(s.buildings[q.counter]?.hp>0)||Math.round(p.houseHeight??0)||Math.round(n.houseHeight??0))))
  return civicNo(q?.counter?'Meet the merchant at the counter inside the market.':'Approach a merchant at an open stall.');
 return civBuyStall(s,p,n,k,h);
}
const civForgeId=s=>'gear-'+(s.seed>>>0)+'-'+(++s.serial);
function civCreateGear(s,kind,rank){
 const def=GEAR_BLUEPRINTS[kind];
 if(!def)return null;
 const rarity=Math.max(0,Math.min(4,rank));
 const parts=def.slots.map((part,i)=>generateGearPart(part,rarity,hash(s.seed,s.serial,i,930),civForgeId(s)));
 return gearBuild(kind,parts,civForgeId(s));
}
export function maybeCivicSmithOrder(s,n,b,h={}){
 if(!s.localDialogue||!b||!Array.isArray(b.queue)||b.queue.length)return null;
 const c=civEnsure(b,'civicForge');
 if(s.time<(c.next??0))return null;
 c.next=s.time+5;
 const m=civDistrict(s,{id:b.flag});
 const recipe=INDUSTRY_RECIPES.lockpick;
 const town=s.director?.towns?.[n.town];
 const trained=!!(b.generated&&['town','city'].includes(town?.kind))||(c.completed??0)>=3;
 // Reserve only the materials already in this district; none are created by the shop.
 if(trained&&m.stores.length&&!s.drops?.[c.lockpickDrop]&&
  m.stores.reduce((sum,st)=>sum+civCoins(st.stock,'lockpick'),0)+m.pop.reduce((sum,v)=>sum+civCoins(v.civicStall?.stock,'lockpick')+civCoins(v.pack,'lockpick'),0)<4&&
  Object.entries(recipe.inputs).every(([k,q])=>m.stores.reduce((sum,st)=>sum+civSpendable(s,st,k,h),0)>=q)){
  const order={item:recipe.item,req:{...recipe.inputs},loaded:{},progress:0,civic:true,lockpickBatch:true};
  b.queue.push(order);
  return order;
 }
 if(Object.keys(b.civicGear??{}).length>=8)return null;
 const options=['hatchet','quarterstaff','leathers','pick','shovel','sword','bow','armor'];
 const cycle=options.slice((c.index??0)%options.length).concat(options.slice(0,(c.index??0)%options.length));
 for(const kind of cycle){
  const req=gearCommissionCost(s,kind);if(!req||!Object.entries(req).every(([k,n])=>m.stores.reduce((a,st)=>a+civSpendable(s,st,k,h),0)>=n))continue;
  const order={item:kind,req,loaded:{},progress:0,civic:true};
  b.queue.push(order);c.index=(options.indexOf(kind)+1)%options.length;return order;
 }
 return null;
}
export function civicForgeOutput(s,n,b,o){
 if(!s.localDialogue||!o?.civic||!Object.entries(o.req??{}).every(([k,n])=>civCoins(o.loaded,k)>=n))return false;
 const practice=b.civicForge?.completed??0;
 const rarity=Math.min(4,Math.floor(practice/4)+(hash(s.seed,s.serial,practice,935)<.27?1:0));
 const item=civCreateGear(s,o.item,rarity);if(!item)return false;
 civEnsure(b,'civicGear')[item.id]=item;civEnsure(b,'civicForge').completed=practice+1;
 civicWork(s,n,1);
 return true;
}
function civSmithItems(b,condition){
 return [...Object.values(b.civicGear??{}).filter(v=>v.durability>0&&condition(v.kind)).map(item=>({item,kind:item.kind,rarity:item.rarity})),
  ...Object.keys(GEAR).filter(k=>civCoins(b.stock,k)>0&&condition(k)).map(kind=>({kind,rarity:Math.max(0,Math.min(4,(b.qualities?.[kind]??1)-1))}))];
}
function civSmithPrice(s,q,h){return civPriceOf(s,q.kind,h)+q.rarity*3;}
function civBuySmith(s,p,b,q,h){
 const cost=civSmithPrice(s,q,h),purse=civicPurse(p);
 if(civCoins(purse)<cost)return civicNo('You need '+cost+' gold.');
 if(Object.keys(p.gearItems??{}).length>=64)return civicNo('Your gear pouch is full.');
 let item=q.item??civCreateGear(s,q.kind,q.rarity);
 if(!item)return civicNo('This item is no longer for sale.');
 if(Object.hasOwn(p.gearItems??{},item.id)){
  const id=civForgeId(s),parts=item.parts.map(p=>({...p,id:civForgeId(s)}));
  item={...item,id,parts};
  if(Object.hasOwn(p.gearItems??{},id))return civicNo('Try selecting this piece of equipment again.');
 }
 if(q.item)delete b.civicGear[q.item.id];else civIncrement(b.stock,q.kind,-1);
 civMove(purse,civEnsure(b,'stock'),'gold',cost);
 civEnsure(p,'gearItems')[item.id]=item;
 if(!p.role){
  const slot=GEAR[item.kind].slot;
  civEnsure(p,'gearEquipped')[slot==='tool'?item.kind:slot]=item.id;
  if(slot!=='tool')p[slot]=item.kind;
 }
 civicSmithSale(s,b,cost);
 civSaleNote(s,h,'forge.retail',{person:p.id,smith:b.id,item:item.kind,equipment:item.id,amount:cost,town:b.flag});
 return civicOk('Bought '+item.kind+' for '+cost+' gold.');
}
export function buyCivicSmithGear(s,p,b,id,h={}){
 if(!s.localDialogue||!b||b.type!=='smith'||b.hp<=0||p.hp<=0||p.ghost||p.inside!==b.id||civGap(p,b)>b.radius+1)
  return civicNo('Enter the smithy to buy equipment.');
 const q=civSmithItems(b,()=>true).find(v=>v.item?.id===id||!v.item&&v.kind===id);
 if(!q)return civicNo('That item is no longer available.');
 return civBuySmith(s,p,b,q,h);
}

function civicPurse(n){
 return n.role?civEnsure(n,'pack'):civEnsure(civEnsure(n,'civic'),'purse');
}
export function assignCivicMerchant(s,p,n,canAssign=null){
 const f=s.buildings[n?.flag];
 if(!s.localDialogue||!f||!f.marketZone||f.generated||!(canAssign?canAssign(s,p,f):(f.owner??2)===p.role)||!n.settled||!n.hp||n.unit||n.watch||n.event||n.messenger||n.party||n.advisor||n.task?.kind==='road'||p.ghost||civGap(p,n)>2.5||(p.inside??null)!==(n.inside??null))
  return civicNo('Speak to an available resident of your own market zone.');
 if(n.civicStall)return civicNo('This merchant is already tending a stall.');
 if(Object.values(s.markets).some(o=>o.runner===n.id||Object.hasOwn(o.errands??{},n.id)))return civicNo('Wait for this merchant to finish the caravan.');
 n.civicVocation='merchant';n.job=null;n.task=null;n.dest=null;n.workAt=0;delete n.nav;
 for(const d of Object.values(s.drops))if(d.reserved===n.id)d.reserved=null;
 for(const j of Object.values(s.roadJobs))if(j.worker===n.id)j.worker=null;
 return civicOk(n.name+' will set up a market stall.');
}

function civicMarketSlots(s,f,b,h){
 if(f.marketZone)return f.marketZone.slots;
 if(!f.generated||b?.type!=='market')return [];
 // Fixed markets have staffed counters; built market zones still use tents.
 if(s.directed&&h.workPoint)return [0,-1,1].map(i=>({...h.workPoint(s,b,i),counter:b.id}));
 const entry=h.atBuilding(b),vx=entry.x-b.x,vy=entry.y-b.y,len=Math.hypot(vx,vy)||1;
 return [0,-1,1].map(i=>({x:entry.x-vy/len*i*1.45,y:entry.y+vx/len*i*1.45}));
}
function civicVendor(s,n,f,b,dt,h,m){
 let q=n.civicStall;
 const working=civicShift(s)&&!h.urgent&&(b?.type==='market'&&b.hp>0||n.civicVocation==='merchant');
 const slots=working?civicMarketSlots(s,f,b,h):[];
 if(!q){
  if(!slots.length)return false;
  if((n.civicRetryAt??0)>s.time)return false;
  const eligible=slots.find(a=>m.pop.every(v=>!v.civicStall||civGap(v.civicStall,a)>(a.counter ? .25 : .6)));
  if(!eligible){n.civicRetryAt=s.time+4;return false;}
  q=n.civicStall={...eligible,phase:'fetch',stock:{},till:{},units:0,day:civByDay(s)};
 }
 // Move a legacy outdoor table to an indoor counter without resetting stock
 // or the merchant's till. A working merchant must walk there before selling.
 if(working&&slots[0]?.counter&&!q.counter){
  const desk=slots.find(a=>m.pop.every(v=>v===n||!v.civicStall||civGap(v.civicStall,a)>.25))??slots[0];
  Object.assign(q,desk);
  if(q.phase==='open'){q.phase='pitch';q.ready=null;}
 }
 if(!working||q.day!==civByDay(s)){
  if(!['pack','rehouse','bank'].includes(q.phase)){q.phase='pack';q.ready=null;}
 }
 const anchor={x:q.x,y:q.y};
 if(q.phase==='fetch'){
  // Move real goods out of each storehouse, respecting caravan reservations.
  let src=civValidId(s.buildings,q.source);
  if(!src?.hp||!civicItems.some(k=>(q.stock[k]??0)<civicStockLimit(k)&&civSpendable(s,src,k,h)>0))
   src=civNearest(m.stores.filter(v=>civicItems.some(k=>(q.stock[k]??0)<civicStockLimit(k)&&civSpendable(s,v,k,h)>0)),n);
  q.source=src?.id??null;
  if(src&&!civHandoff(s,n,src,dt,h))return true;
  if(src)for(const k of civicItems){const want=Math.min(civicStockLimit(k)-civCoins(q.stock,k),civSpendable(s,src,k,h));civMove(src.stock,q.stock,k,want);}
  q.phase='pitch';q.ready=null;
 }
 if(q.phase==='pitch'){
  if(!q.counter&&wetPlacementFootprint(s,q.x,q.y,.75)){q.phase='pack';return true;}
  if(!h.walk(s,n,anchor,dt,2.8))return true;
  q.ready??=s.time+1.9;
  if(s.time>=q.ready){q.phase='open';q.ready=null;q.next=s.time+4;}
  return true;
 }
 if(q.phase==='open'){
  const x=Math.floor(q.x),y=Math.floor(q.y);
  if(!working||!q.counter&&wetPlacementFootprint(s,q.x,q.y,.75)){q.phase='pack';return true;}
  if(civGap(n,q)>.22||q.counter&&n.inside!==q.counter)h.walk(s,n,anchor,dt,2.8);
  if(s.time>=q.next){
   q.next=s.time+8;
   if(['food','water','wood','lockpick'].some(k=>civCoins(q.stock,k)<=(k==='lockpick'?0:2)&&m.stores.some(st=>civSpendable(s,st,k,h)>0))){
    q.phase='fetch';
   }
  }
  return true;
 }
 if(q.phase==='pack'){
  if(!h.walk(s,n,anchor,dt,2.8))return true;
  q.ready??=s.time+1.5;
  if(s.time<q.ready)return true;
  q.phase='rehouse';q.ready=null;
 }
 if(q.phase==='rehouse'){
  const src=m.stores.find(v=>v.id===q.source)??civNearest(m.stores,n);
  if(civicItems.some(k=>civCoins(q.stock,k))){
   if(!src){if(!civDaylight(s))return false;return true;}
   if(!civHandoff(s,n,src,dt,h))return true;
   for(const k of civicItems)civMove(q.stock,src.stock,k,civCoins(q.stock,k));
  }
  q.phase='bank';
 }
 if(q.phase==='bank'){
  if(!civCoins(q.till)){delete n.civicStall;return false;}
  const bank=civNearest(m.banks,n);
  if(!bank){n.civicRetryAt=s.time+5;return false;}
  if(!civHandoff(s,n,bank,dt,h,true))return true;
  const earned=civCoins(q.till),carry=(n.civic.marketRemainder??0)+q.units;
  n.civic.marketRemainder=carry%4;
  const share=Math.min(earned,Math.floor(carry/4));
  civMove(q.till,civicPurse(n),'gold',share);
  civMove(q.till,civEnsure(bank,'stock'),'gold',civCoins(q.till));
  civSaleNote(s,h,'market.settled',{person:n.id,town:f.id,gross:earned,items:q.units,commission:share,payee:bank.id});
  delete n.civicStall;
  return false;
 }
 return false;
}
const civicStockLimit=k=>k==='food'||k==='water'?12:5;

function civicNightBank(s,n,f,b,dt,h,m){
 const c=civEnsure(n,'civic'),phase=civDayPhase(s),purse=civicPurse(n);
 const official=b?.type==='bank'&&m.banks.includes(b);
 if(civCoins(c.bankCargo)){
  const dest=m.banks.find(q=>q.id===c.bankBank)??civNearest(m.banks,n);
  if(!dest)return false;
  if(!civHandoff(s,n,dest,dt,h,true))return true;
  const sum=civMove(c.bankCargo,civEnsure(dest,'stock'),'gold',civCoins(c.bankCargo));
  if(sum){civSaleNote(s,h,'bank.deposit',{person:n.id,town:f.id,amount:sum});civicWork(s,n,1);}
  delete c.bankCargo;delete c.bankBank;
 }
 if(official&&(phase>=135||phase<10)){
  const targets=[...m.smiths,...m.levies].filter(q=>q.hp>0&&q.civicTaxDue>0&&civCoins(q.stock)>0);
  const target=civNearest(targets,n);
  if(target){
   if(!civHandoff(s,n,target,dt,h,true))return true;
   const sum=civMove(target.stock,civEnsure(c,'bankCargo'),'gold',target.civicTaxDue);
   target.civicTaxDue-=sum;c.bankBank=b.id;
   if(sum)civSaleNote(s,h,target.type==='tavern'?'bank.tavern_collection':'bank.forge_collection',{person:n.id,[target.type==='tavern'?'tavern':'smith']:target.id,town:f.id,amount:sum});
   return true;
  }
 }
 if(!(phase>=135||phase<10)||!c.payDue||s.time<(c.payRetry??0))return false;
 const bank=civNearest(m.banks.filter(q=>civSpendable(s,q,'gold',h)>0),n);
 if(!bank){c.payRetry=s.time+4;return false;}
 if(!civHandoff(s,n,bank,dt,h,true))return true;
 const amount=civMove(bank.stock,purse,'gold',Math.min(c.payDue,civSpendable(s,bank,'gold',h)));
 c.payDue-=amount;c.payRetry=s.time+3;
 if(amount)civSaleNote(s,h,'bank.wages',{person:n.id,town:f.id,bank:bank.id,gold:amount,unpaid:c.payDue});
 return false;
}
function civicGearDesire(n,b){
 const tool={lumber:'hatchet',mine:'pick',gatherer:'shovel'}[b?.type];
 if(tool){
  const item=gearEquippedItem(n,tool);
  if(!item||item.durability<=0)return k=>k===tool;
 }
 const w=gearEquippedItem(n,'weapon');
 if(!w||w.durability<=0)return k=>GEAR[k].slot==='weapon';
 const a=gearEquippedItem(n,'armor');
 if(!a||a.durability<=0)return k=>GEAR[k].slot==='armor';
 return ()=>false;
}
function civicShopping(s,n,f,b,dt,h,m){
 const c=n.civic,purse=civicPurse(n),home=civAgeFuel(s,n);
 if(!civDaylight(s))return false;
 const fuelDue=home&&home.civicHeatDay!==civByDay(s),wood=civCoins(n.householdGoods,'wood')?n.householdGoods:purse;
 const wish=['food','water'].filter(k=>civCoins(purse,k)+civCoins(n.householdGoods,k)<2);
 if(fuelDue&&!civCoins(wood,'wood'))wish.push('wood');
 if(fuelDue&&civCoins(wood,'wood')&&n.inside===home.id){
  civIncrement(wood,'wood',-1);home.civicHeatDay=civByDay(s);
 }
 const table=[];
 for(const seller of m.pop)if(n!==seller&&civStalled(seller)&&
    (!seller.civicStall.counter||seller.inside===seller.civicStall.counter&&s.buildings[seller.civicStall.counter]?.hp>0)){
  const k=wish.find(k=>civCoins(seller.civicStall.stock,k)&&civPriceOf(s,k,h)<=civCoins(purse));
  if(k)table.push({seller,k,pt:seller.civicStall});
 }
 const pick=civNearest(table.map(v=>({...v,x:v.pt.x,y:v.pt.y})),n);
 if(pick){
  // Shoppers approach the booth, never snap directly onto its owner.
  if((civGap(n,pick)>1.32||pick.pt.counter&&n.inside!==pick.pt.counter)&&!h.walk(s,n,pick,dt,2.75))return true;
  if(pick.pt.counter&&(n.inside!==pick.pt.counter||pick.seller.inside!==pick.pt.counter))return false;
  civBuyStall(s,n,pick.seller,pick.k,h);c.buyAt=s.time+2.5;return true;
 }
 if(home&&fuelDue&&civCoins(wood,'wood')){
  if(!civHandoff(s,n,home,dt,h,true))return true;
  civIncrement(wood,'wood',-1);home.civicHeatDay=civByDay(s);
  c.buyAt=s.time+4;return true;
 }
 const reserved=wish.length?civPriceOf(s,'food',h)+civPriceOf(s,'water',h):0;
 const desire=civicGearDesire(n,b);
 const sellers=m.smiths.filter(q=>m.pop.some(a=>a.job===q.id&&a.hp>0)&&Object.keys(q.civicGear??{}).length+Object.keys(q.stock??{}).length>0);
 const rows=sellers.map(q=>({b:q,...civSmithItems(q,desire).filter(o=>civSmithPrice(s,o,h)+reserved<=civCoins(purse)).sort((a,b)=>civSmithPrice(s,a,h)-civSmithPrice(s,b,h))[0]})).filter(q=>q.kind);
 const offer=rows.sort((a,b)=>civGap(a.b,n)-civGap(b.b,n))[0];
 if(offer){
  if(!civHandoff(s,n,offer.b,dt,h,true))return true;
  const result=civBuySmith(s,n,offer.b,offer,h);
  if(result.ok){const smith=m.pop.find(a=>a.job===offer.b.id&&a.inside===offer.b.id&&a.hp>0);if(smith)h.talk?.(s,n,smith);}
  c.buyAt=s.time+10;return true;
 }
 c.buyAt=s.time+9;return false;
}

export function tickCivicResident(s,n,f,b,dt,h){
 if(!s.localDialogue||!n.settled||!n.hp||n.unit||n.watch||n.party||n.event||n.messenger||!f||f.hp<=0)return false;
 if(!n.civic&&!n.civicStall&&!n.civicVocation&&!b)return false;
 const c=civEnsure(n,'civic');
 const marketWork=!!(n.civicStall||n.civicVocation==='merchant'||b?.type==='market');
 const phase=civDayPhase(s),afterHours=phase>=135||phase<10;
 const bankWork=!!(civCoins(c.bankCargo)||afterHours&&(c.payDue||b?.type==='bank'));
 const shopping=civicShift(s)&&(c.buyAt??0)<=s.time&&(civCoins(civicPurse(n))>0||civCoins(n.householdGoods,'wood')>0);
 const tavernWork=b?.type==='tavern'||!!c.tavernCargo;
 if(!marketWork&&!bankWork&&!shopping&&!tavernWork&&!(b?.hp>0&&!n.adventurer&&civicShift(s)))return false;
 const caravan=s.markets?.[n.job];
 const shipping=caravan&&!['done','cancelled'].includes(caravan.phase);
 if(shipping||h.urgent){
  // The outbound order remains authoritative. A packed stall keeps its
  // actual inventory and till until the merchant is free to return them.
  if(n.civicStall?.phase==='open'){n.civicStall.phase='rehouse';n.civicStall.ready=null;}
  return false;
 }
 const m=civDistrict(s,f);
 if(n.bed&&civDaylight(s))n.bed=false;
 if(marketWork&&civicVendor(s,n,f,b,dt,h,m))return true;
 if(tavernWork&&Object.values(b?.tavernGuests??{}).some(v=>v>s.time)&&civTavernWork(s,n,b,dt,h,m))return true;
 if(bankWork&&civicNightBank(s,n,f,b,dt,h,m))return true;
 if(tavernWork&&civTavernWork(s,n,b,dt,h,m))return true;
 if(b?.hp>0&&b.type!=='tavern'&&!n.leader&&!n.advisor&&!n.customJob&&!n.civicVocation&&!c.tavernCargo&&!civCoins(c.bankCargo)&&!civCountPackLoad(n.pack)&&n.task?.kind!=='road'&&!n.adventurer&&civicShift(s)){
  if(c.tavernTryAt==null)c.tavernTryAt=s.time+35+hash(s.seed,n.x,n.y,882)*50;
  if(c.tavernTryAt<=s.time){
   const inn=civValidId(s.buildings,c.tavernInterest)??civNearest(m.levies.filter(v=>v.type==='tavern'&&v.hp>0&&m.pop.some(a=>a.job===v.id&&a.hp>0)),n);
   if(!inn?.hp||!m.pop.some(a=>a.job===inn.id&&a.hp>0&&!a.unit&&!a.party&&!a.event)||m.pop.filter(a=>a.adventurer===inn.id).length>=4){c.tavernTryAt=s.time+36;delete c.tavernInterest;}
   else{
    c.tavernInterest=inn.id;
    if(!civHandoff(s,n,inn,dt,h,true))return true;
    n.adventurer=inn.id;delete c.tavernInterest;
    civSaleNote(s,h,'tavern.adventurer_joined',{person:n.id,tavern:inn.id,town:f.id});
    return true;
   }
  }
 }
 if(!shopping)return false;
 return civicShopping(s,n,f,b,dt,h,m);
}

// Return real holdings to the ground when a civilian dies or their flag
// is lost. A temporary new duty closes rather than forfeits a stall.
export function sweepCivicResidents(s,drop){
 if(!s.localDialogue||(s.civicSweepAt??0)>s.time)return;
 s.civicSweepAt=s.time+2;
 for(const n of Object.values(s.people??{})){
  const q=n.civicStall,c=n.civic,flag=s.buildings[n.flag];
  if(n.hp>0&&flag?.hp>0){
   if((n.unit||n.party||n.watch)&&q?.phase==='open'){q.phase='rehouse';q.ready=null;}
   continue;
  }
  const cargo={};
  for(const source of [q?.stock,q?.till,c?.bankCargo,c?.tavernCargo?.goods,...(n.hp<=0?[c?.purse,n.householdGoods]:[])]){
   if(!source)continue;
   for(const [k,v] of Object.entries(source))civMove(source,cargo,k,v);
  }
  if(Object.keys(cargo).length)drop(s,n,cargo,n.flag);
  delete n.civicStall;if(c){delete c.bankCargo;delete c.bankBank;delete c.tavernCargo;delete c.tavernSource;}
 }
}
