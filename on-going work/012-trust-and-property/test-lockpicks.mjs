import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const moduleDir=process.argv[2]?pathToFileURL(process.argv[2].replace(/\/?$/,'/')):new URL('./docs/realms/',import.meta.url);
const {createRealm,enableDirector,applyRealm,advanceRealm}=await import(new URL('sim.mjs',moduleDir));
const {INDUSTRY_RECIPES,lockpickCraftReady,produceMarketGoods}=await import(new URL('industry.mjs',moduleDir));
const {COMMODITIES,display,itemPrice}=await import(new URL('rules.mjs',moduleDir));
const {maybeCivicSmithOrder,assignCivicMerchant,tickCivicResident}=await import(new URL('civic-economy.mjs',moduleDir));

const id='lockpick',recipe=INDUSTRY_RECIPES[id];
assert(COMMODITIES.includes(id));
assert.equal(display(id),'Lockpick');
assert(itemPrice(id)>0);
const make=(id,type,x,y,stock={})=>({id,type,x,y,hp:100,flag:'flag',radius:1,stock,qualities:{},queue:[]});
function fixture(){
 const s=createRealm(123,3);enableDirector(s,{combat:true});s.localDialogue=true;
 s.buildings={
  flag:{...make('flag','flag',2.5,5.5),owner:2,nextVisitor:10000},
  store:make('store','store',-1.5,4.5,{food:14,water:14,ore:4,charcoal:2}),
  smith:make('smith','smith',-7.5,4.5),
  home:make('home','tent',-1.5,8.5)
 };
 s.claims={'0,0':'flag','-1,0':'flag'};
 const npc=(id,job,x,y)=>({id,name:id,job,flag:'flag',home:'home',hp:100,yes:true,settled:true,pack:{},quality:{},civic:{purse:{}},food:90,water:90,mode:'resident',buffs:{},mealUntil:10000,x,y});
 s.people={
  smithy:npc('smithy','smith',-7.5,3), vendor:npc('vendor',null,2.5,6), porter:npc('porter','store',-1.5,3)
 };
 return s;
}
{
 let s=fixture(),p=s.players[2],smith=s.buildings.smith;
 p.pack={...recipe.inputs};p.inside=smith.id;
 const run=(mode,item=id)=>applyRealm(s,p.role,{action:'industry',id:smith.id,mode,item});
 assert.equal(run('start').ok,false,'untrained player must not craft');
 assert.deepEqual(p.pack,recipe.inputs,'rejected batch cannot charge materials');
 p.stats.perception=3;p.gearSkills={latch:5};
 assert(!lockpickCraftReady(p));p.gearSkills.latch++;
 assert(lockpickCraftReady(p));assert(run('start').ok);
 assert.deepEqual(p.pack,{});
 assert.equal(run('claim').ok,false,'do not claim before complete');
 s=JSON.parse(JSON.stringify(s));p=s.players[2];
 s.time+=recipe.seconds;
 assert(run('claim').ok);assert.equal(p.pack[id],recipe.count);
 assert(!run('claim').ok,'reload cannot duplicate claimed batch');
 s=JSON.parse(JSON.stringify(s));assert.equal(s.players[2].pack[id],recipe.count);
}
{
 const s=fixture(),p=s.players[2],b=s.buildings.smith,n=s.people.smithy;
 assert.notEqual(maybeCivicSmithOrder(s,n,b)?.item,id,'untrained local smith does not produce lockpicks');
 b.queue.length=0;b.civicForge={completed:3};b.civicGear=Object.fromEntries(Array.from({length:8},(_,i)=>['equipment-'+i,{}]));
 s.time+=5;
 const reserve=(s,b,k)=>k==='charcoal'?0:b.stock[k]??0;
 assert.equal(maybeCivicSmithOrder(s,n,b,{freeAt:reserve}),null,'reserved materials cannot start a batch');
 s.time+=5;
 const order=maybeCivicSmithOrder(s,n,b);assert.equal(order.item,id);assert.deepEqual(order.req,recipe.inputs);
 n.pack.gold=1;
 const max=s.time+55;
 while(s.time<max&&!b.civicForge.lockpickDrop)advanceRealm(s,.2,[]);
 assert(b.civicForge.lockpickDrop,'smith hauls raw materials, waits at forge and provides a physical output drop');
 assert.equal(s.buildings.store.stock.ore,2);
 assert.equal(s.buildings.store.stock.charcoal,1);
 assert.equal(n.pack.gold,1,'smith does not put its own coins in the production order');
 const waiting=Object.values(s.drops).reduce((sum,d)=>sum+(d.pack[id]??0),0)+(s.buildings.store.stock[id]??0)+(s.people.porter.pack[id]??0);
 assert.equal(waiting,recipe.count,'the craft batch exists exactly once in the supply chain');
}
{
 const s=fixture(),p=s.players[2],vendor=s.people.vendor,store=s.buildings.store,flag=s.buildings.flag;
 store.stock[id]=2; s.time=30;
 flag.marketZone={slots:[{x:3.5,y:8.5}]};
 Object.assign(p,{x:vendor.x,y:vendor.y});
 assert(assignCivicMerchant(s,p,vendor).ok);
 const h={walk:(s,n,q)=>{n.x=q.x;n.y=q.y;return true;},atBuilding:b=>({x:b.x+.75,y:b.y}),freeAt:(_s,b,k)=>k===id?Math.max(0,(b.stock[id]??0)-1):b.stock[k]??0};
 for(let i=0;i<20&&vendor.civicStall?.phase!=='open';i++){
  s.time+=.5;tickCivicResident(s,vendor,flag,null,.5,h);
 }
 assert.equal(vendor.civicStall.phase,'open');assert.equal(vendor.civicStall.stock[id],1);
 assert.equal(store.stock[id],1,'vendor respects storehouse reserves');
 Object.assign(p,{x:vendor.x+.3,y:vendor.y,inside:null,pack:{gold:100}});
 const buy=()=>applyRealm(s,2,{action:'civicStallBuy',id:vendor.id,item:id});
 assert(buy().ok);
 assert.equal(p.pack[id],1);
 assert.equal(p.pack.gold,100-itemPrice(id));
 assert.equal(vendor.civicStall.till.gold,itemPrice(id));
 assert(!buy().ok,'stall does not create new stock on purchase');
 const townStock={ore:100,charcoal:100};
 produceMarketGoods('city',townStock,5);assert(!townStock[id],'abstract regional counter must not create lockpicks');
}
console.log('PASS: skilled and timed forge work, saved batches, NPC production and physical drop, reserved market stock, exact vendor gold and inventory changes, no fake replenishment.');
