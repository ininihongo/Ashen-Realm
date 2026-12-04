function once(source, from, to, name) {
 if (source.indexOf(from)===-1||source.indexOf(from)!==source.lastIndexOf(from)) throw Error('Lockpicks: expected one anchor in '+name+': '+from.slice(0,95));
 return source.replace(from,to);
}
export const lockpickModules=['industry.mjs','industry-ui.mjs','civic-economy.mjs','sim.mjs','shop.mjs','shop-ui.mjs'];
export function addLockpicks(name,source){
 const edit=(from,to)=>{source=once(source,from,to,name);};
 if(name==='industry.mjs'){
  edit(" ['horseshoes','Horseshoes',12,'smith','Forge horseshoes',{ironBar:1,charcoal:1},2,8],"," ['horseshoes','Horseshoes',12,'smith','Forge horseshoes',{ironBar:1,charcoal:1},2,8],\n ['lockpick','Lockpick',15,'smith','Forge lockpicks',{ore:2,charcoal:1},2,14],");
  edit('export const activeIndustryBatch=',`export const LOCKPICK_SKILL_TEXT='Requires Perception 5, or Perception 3 and 6 crafted trigger assemblies.';
export function lockpickCraftReady(p){
 const perception=p.stats?.perception??1,practice=p.gearSkills?.latch??0;
 return perception>=5||perception>=3&&practice>=6;
}
export const activeIndustryBatch=`);
  edit(" if(q)return industrialBad('Collect your current batch first.');"," if(q)return industrialBad('Collect your current batch first.');\n if(rec.item==='lockpick'&&!lockpickCraftReady(p))return industrialBad(LOCKPICK_SKILL_TEXT);");
  edit("filter(k=>k!=='grain')","filter(k=>k!=='grain'&&k!=='lockpick')");
 }else if(name==='industry-ui.mjs'){
  edit('activeIndustryBatch,INDUSTRY_RECIPES,industryRecipes','activeIndustryBatch,INDUSTRY_RECIPES,industryRecipes,LOCKPICK_SKILL_TEXT,lockpickCraftReady');
  edit("  button(r.label,{act:'industry',id:b.id,mode:'start',item:r.item})+'</article>')",`  (r.item==='lockpick'?'<small>'+esc(LOCKPICK_SKILL_TEXT)+'</small>':'')+
  (r.item!=='lockpick'||lockpickCraftReady(p)?button(r.label,{act:'industry',id:b.id,mode:'start',item:r.item}):'')+'</article>')`);
 }else if(name==='civic-economy.mjs'){
  edit("import {INDUSTRY_ITEMS}", "import {INDUSTRY_ITEMS,INDUSTRY_RECIPES}");
  edit(" if(!s.localDialogue||!b||!Array.isArray(b.queue)||b.queue.length||Object.keys(b.civicGear??{}).length>=8)return null;"," if(!s.localDialogue||!b||!Array.isArray(b.queue)||b.queue.length)return null;");
  edit(" const m=civDistrict(s,{id:b.flag}),options=",` const m=civDistrict(s,{id:b.flag});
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
 const options=`);
  edit("if(['food','water','wood'].some(k=>civCoins(q.stock,k)<=2&&m.stores.some(st=>civSpendable(s,st,k,h)>0)))","if(['food','water','wood','lockpick'].some(k=>civCoins(q.stock,k)<=(k==='lockpick'?0:2)&&m.stores.some(st=>civSpendable(s,st,k,h)>0)))");
 }else if(name==='sim.mjs'){
  edit("industryStation,industryRecipes} from './industry.mjs'","industryStation,industryRecipes,INDUSTRY_RECIPES} from './industry.mjs'");
  edit(" if(!has(o.loaded,o.req)){\n  if(count(n.pack)){\n   if(walk(s,n,door,dt))for(const [k,c] of things(n.pack))shift(n.pack,o.loaded,k,c);",` if(!has(o.loaded,o.req)){
  const carried=o.lockpickBatch?things(o.req).map(([k,c])=>[k,Math.min(n.pack[k]??0,Math.max(0,c-(o.loaded[k]??0)))]).filter(([,c])=>c>0):things(n.pack);
  if(carried.length){
   if(walk(s,n,door,dt))for(const [k,c] of carried)shift(n.pack,o.loaded,k,c);`);
  edit(" o.progress+=dt;\n if(o.civic){",` o.progress+=dt;
 if(o.lockpickBatch){
  const recipe=INDUSTRY_RECIPES.lockpick;
  if(o.progress<rate(s,recipe.seconds,'workSpeed'))return;
  // Drop the output by the forge so the usual porter carries it to the store.
  const goods=depositDrop(s,atBuilding(b),{[recipe.item]:recipe.count},b.flag);
  if(!goods)return;
  b.civicForge.lockpickDrop=goods.id;b.queue.shift();civicWork(s,n,1);
  return;
 }
 if(o.civic){`);
  edit("  if(b&&HOUSING.includes(k))houses.push(b);\n }\n if(!houses.length)",`  if(b&&HOUSING.includes(k))houses.push(b);
 }
 // Established settlements can have a small stock made before the world starts.
 // Never seed the market shelf, or give a new camp/empty town manufactured stock.
 if(s.localDialogue&&['town','city'].includes(q.kind)&&q.stage!=='founding'&&t.structures.some(id=>s.buildings[id]?.type==='smith')){
  const depot=t.structures.map(id=>s.buildings[id]).find(v=>v?.type==='store');
  if(depot)Object.assign(depot.stock,{lockpick:q.kind==='city'?4:2,ore:4,charcoal:2});
 }
 if(!houses.length)`);
  edit(" case 'barter':{\n  const q=record(s.known,a.id);"," case 'barter':{\n  if(item==='lockpick'&&s.localDialogue){err='Buy lockpicks from a stocked market stall.';break;}\n  const q=record(s.known,a.id);");
 }else if(name==='shop.mjs'){
  edit(" const stock=realmShopStock(s,p,a.id);\n if(!stock)",` const stock=realmShopStock(s,p,a.id);
 if(s.localDialogue&&['buy','sell'].some(side=>shopOwn(shopOwn(a.draft,side),'lockpick')!==undefined))
  return shopError('Lockpicks are sold at stocked market stalls, not this counter.');
 if(!stock)`);
 }else if(name==='shop-ui.mjs'){
  edit('const html=counterItems.map(item=>{',"const html=counterItems.map(item=>{\n  if(session.stallOnlyLockpicks&&item==='lockpick')return '';");
  edit('Object.assign(session,{stock,pack:p.pack,price:', 'Object.assign(session,{stock,pack:p.pack,stallOnlyLockpicks:s.localDialogue,price:');
  edit("  '<div class=\"shop-tools\"",`  (s.localDialogue?'<p class="dim">Looking for lockpicks? Ask an open market stall. Its supply comes from the town storehouse.</p>':'')+
  '<div class="shop-tools"`);
 }else if(name==='test-industry.mjs'){
  edit(' p.houseHeight=0;\n assert.equal(act(', " p.houseHeight=0;\n if(key==='lockpick')p.stats.perception=5;\n assert.equal(act(");
  edit("role:3,inside:'work',pack:{...rec.inputs}", "role:3,inside:'work',pack:{...rec.inputs},stats:{...p.stats}");
 }
 return source;
}
