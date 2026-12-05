// Stock components shared by factories, stores, market baskets and wagon trade.
export const REALM_FORAGE={
 blackberry:['Blackberries',3,35],salmonberry:['Salmonberries',3,34],
 huckleberry:['Huckleberries',4,38],serviceberry:['Serviceberries',3,36]
};
export const INDUSTRY_RAW={
 ...Object.fromEntries(Object.entries(REALM_FORAGE).map(([k,[name,price]])=>[k,[name,price]])),
 meat:['Meat',4],sand:['Sand',1],clay:['Clay',2],hide:['Raw hide',4],grain:['Grain',2],bark:['Tannin bark',2],ash:['Wood ash',1]
};
export const INDUSTRY_STATIONS={
 bloomery:'Bloomery',joinery:'Joinery',tannery:'Tannery',loomhouse:'Loomhouse',dyehouse:'Dyehouse',
 pottery:'Potter’s kiln',glassworks:'Glassworks',gristmill:'Gristmill',bakehouse:'Bakehouse',farmstead:'Farmstead'
};
const industrialRecipes=[
 ['ash','Wood ash',1,'bloomery','Burn a small ash batch',{wood:2},2,7],
 ['bark','Tannin bark',2,'joinery','Strip tanning bark',{wood:2},2,7],
 ['charcoal','Charcoal',3,'bloomery','Charcoal clamp',{wood:3},5,12],
 ['ironBloom','Iron bloom',11,'bloomery','Smelt an iron bloom',{ore:3,charcoal:2},2,18],
 ['ironBar','Iron bar',16,'smith','Hammer iron bars',{ironBloom:2,charcoal:1},2,12],
 ['ironFittings','Iron fittings',19,'smith','Forge fittings',{ironBar:2,charcoal:1},2,10],
 ['horseshoes','Horseshoes',12,'smith','Forge horseshoes',{ironBar:1,charcoal:1},2,8],
 ['lockpick','Lockpick',15,'smith','Forge lockpicks',{ore:2,charcoal:1},2,14],
 ['plank','Sawn boards',2,'joinery','Saw boards',{wood:3},4,7],
 ['barrel','Barrel',10,'joinery','Cooper a barrel',{plank:3,ironFittings:1},2,12],
 ['wheel','Cart wheel',13,'joinery','Build wheels',{plank:4,ironFittings:1},2,13],
 ['tannin','Tannin liquor',4,'tannery','Steep tanning liquor',{bark:2,water:1},2,7],
 ['leather','Leather',8,'tannery','Tan hides',{hide:2,tannin:2,water:1},2,14],
 ['strap','Leather straps',4,'tannery','Cut leather straps',{leather:2},4,7],
 ['yarn','Spun yarn',3,'loomhouse','Spin fiber',{fiber:3},3,7],
 ['cloth','Woven cloth',7,'loomhouse','Weave cloth',{yarn:4},2,12],
 ['canvas','Canvas',9,'loomhouse','Weave heavy canvas',{yarn:5},2,12],
 ['dye','Dyestuff',3,'dyehouse','Render an ash-and-berry dye',{food:1,ash:1,water:1},2,8],
 ['dyedCloth','Dyed cloth',9,'dyehouse','Dye woven cloth',{cloth:2,dye:2,water:1},2,10],
 ['fullcloth','Fulled cloth',11,'dyehouse','Full woven cloth',{cloth:2,water:2,ash:1},2,10],
 ['brick','Fired bricks',3,'pottery','Fire clay bricks',{clay:3,wood:1},3,12],
 ['pot','Earthenware pot',7,'pottery','Throw and fire pots',{clay:3,charcoal:1},2,13],
 ['glass','Glass',7,'glassworks','Melt glass batch',{sand:3,ash:2,charcoal:1},2,15],
 ['bottle','Glass bottle',10,'glassworks','Blow bottles',{glass:2,charcoal:1},2,12],
 ['flour','Flour',3,'gristmill','Grind grain',{grain:3},3,8],
 ['meal','Coarse meal',2,'gristmill','Mill coarse meal',{grain:2},3,6],
 ['dough','Bread dough',3,'bakehouse','Mix and knead dough',{flour:2,water:1},3,6],
 ['bread','Bread',5,'bakehouse','Bake bread',{dough:3,wood:1},3,13],
 ['stew','Pottage',6,'bakehouse','Simmer pottage',{meal:2,food:1,water:2,wood:1},3,10],
 ['grain','Grain',2,'farmstead','Sow, water, and reap grain',{grain:1,water:2},5,65]
];
export const INDUSTRY_RECIPES=Object.fromEntries(industrialRecipes.map(([item,name,price,station,label,inputs,count,seconds])=>[item,{item,name,price,station,label,inputs,count,seconds}]));
export const INDUSTRY_ITEMS={...INDUSTRY_RAW,...Object.fromEntries(industrialRecipes.map(([key,name,price])=>[key,[name,price]]))};
const industrialOwn=(o,k)=>Object.hasOwn(o,k);
const industrialLookup=(o,k)=>typeof k==='string'&&industrialOwn(o,k)?o[k]:undefined;
const industrialQty=(pack,k)=>industrialOwn(pack,k)&&Number.isSafeInteger(pack[k])&&pack[k]>0?pack[k]:0;
const industrialSet=(pack,k,n)=>{if(n)pack[k]=n;else delete pack[k];};
const industrialOk=message=>({ok:true,message}),industrialBad=message=>({ok:false,message});
const industrialCanPay=(pack,cost)=>Object.entries(cost).every(([k,n])=>industrialQty(pack,k)>=n);
const industrialCanAdd=(pack,k,n)=>Number.isSafeInteger(industrialQty(pack,k)+n);
const industrialPay=(pack,cost)=>{for(const [k,n] of Object.entries(cost))industrialSet(pack,k,industrialQty(pack,k)-n);};

export const INDUSTRY_FOOD={meat:30,bread:46,stew:52,...Object.fromEntries(Object.entries(REALM_FORAGE).map(([k,[,,nutrition]])=>[k,nutrition]))};
export const LOCKPICK_SKILL_TEXT='Requires Perception 5, or Perception 3 and 6 crafted trigger assemblies.';
export function lockpickCraftReady(p){
 const perception=p.stats?.perception??1,practice=p.gearSkills?.latch??0;
 return perception>=5||perception>=3&&practice>=6;
}
export const activeIndustryBatch=p=>p.industryBatch??null;
const industryByStation=new Map();
for(const r of Object.values(INDUSTRY_RECIPES)){
 if(!industryByStation.has(r.station))industryByStation.set(r.station,[]);
 industryByStation.get(r.station).push(r);
}
const industryNoRecipes=Object.freeze([]);
export const industryRecipes=station=>industryByStation.get(station)??industryNoRecipes;
export const industryStation=station=>station==='smith'||industrialOwn(INDUSTRY_STATIONS,station);
export function workshopAction(s,p,b,a){
 if(!Number.isInteger(p.role)||p.role<1||p.ghost)return industrialBad('No active workshop visitor.');
 if(a.mode==='recover'){
  const q=activeIndustryBatch(p),r=industrialLookup(INDUSTRY_RECIPES,q?.item);
  if(!q||!r||s.buildings[q.station]?.hp>0)return industrialBad('There is no retired work order to recover.');
  if(Object.entries(r.inputs).some(([k,n])=>!industrialCanAdd(p.pack,k,n)))return industrialBad('Your pack cannot hold the recovered ingredients.');
  for(const [k,n] of Object.entries(r.inputs))industrialSet(p.pack,k,industrialQty(p.pack,k)+n);
  delete p.industryBatch;
  return industrialOk('Recovered the ingredients from the ruined workshop.');
 }
 if(!b||b.hp<=0||!industryStation(b.type)||p.inside!==b.id||Math.round(p.houseHeight??0)!==0||p.houseRamp!=null||p.ghost)return industrialBad('Enter the matching workshop at street level.');
 const q=activeIndustryBatch(p);
 if(a.mode==='claim'){
  if(!q||q.station!==b.id||s.time<q.ready)return industrialBad('Your batch has not finished.');
  const rec=industrialLookup(INDUSTRY_RECIPES,q.item);
  if(!rec||rec.station!==b.type||!industrialCanAdd(p.pack,rec.item,rec.count))return industrialBad('Your pack cannot hold this batch.');
  industrialSet(p.pack,rec.item,industrialQty(p.pack,rec.item)+rec.count);delete p.industryBatch;
  return industrialOk('Collected '+rec.count+' '+rec.name.toLowerCase()+'.');
 }
 const rec=industrialLookup(INDUSTRY_RECIPES,a.item);
 if(a.mode!=='start'||!rec||rec.station!==b.type)return industrialBad('This workshop does not make that product.');
 if(q)return industrialBad('Collect your current batch first.');
 if(rec.item==='lockpick'&&!lockpickCraftReady(p))return industrialBad(LOCKPICK_SKILL_TEXT);
 if(!industrialCanPay(p.pack,rec.inputs))return industrialBad('Bring the listed ingredients in your pack.');
 industrialPay(p.pack,rec.inputs);p.industryBatch={station:b.id,item:rec.item,ready:s.time+rec.seconds};
 return industrialOk(rec.label+' begun. Come back for the finished batch.');
}

// Generated merchants begin with industrialRegional raw supplies. Their manufactured
// goods are made from those stocks using the same industrialRecipes as the player.
const industrialRawStock={
 farm:{grain:35,hide:8,bark:5,clay:4,sand:4,ash:4},
 village:{grain:21,hide:12,bark:15,clay:16,sand:12,ash:8},
 town:{grain:38,hide:18,bark:24,clay:24,sand:24,ash:18},
 city:{grain:60,hide:30,bark:38,clay:42,sand:46,ash:28}
};
const industrialRegional={
 farm:['meal','flour','dough','bread','stew'],
 village:['plank','yarn','cloth','canvas','charcoal','tannin','leather','strap','brick','pot','flour','meal','dough','bread','stew'],
 town:['charcoal','ironBloom','ironBar','ironFittings','horseshoes','plank','barrel','wheel','tannin','leather','strap','yarn','cloth','canvas','dye','dyedCloth','fullcloth','brick','pot','flour','meal','dough','bread','stew'],
 city:industrialRecipes.map(r=>r[0]).filter(k=>k!=='grain'&&k!=='lockpick')
};
export const industryRawStock=kind=>industrialRawStock[kind]??{};
export function produceMarketGoods(kind,stock,days=1){
 const catalog=industrialRegional[kind]??[];
 // One logical production pass per simulated day, capped against huge gaps.
 for(let i=0;i<Math.min(5,days);i++)for(const key of catalog){
  const r=INDUSTRY_RECIPES[key];
  if(industrialQty(stock,key)>=(kind==='city'?12:kind==='town'?8:5)||!industrialCanPay(stock,r.inputs)||!industrialCanAdd(stock,key,r.count))continue;
  industrialPay(stock,r.inputs);industrialSet(stock,key,industrialQty(stock,key)+r.count);
 }
}
