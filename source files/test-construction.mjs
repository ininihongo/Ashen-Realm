import assert from 'node:assert/strict';
import {createRealm,enableDirector,applyRealm,advanceRealm,doorPoint} from './public/realms/sim.mjs';
import {setRealmOptions,cellKey,chunkAt,realmCalendarTime} from './public/realms/world.mjs';
import {BUILD,structureLabor} from './public/realms/rules.mjs';

function fixture(){
 const s=createRealm(123,3),d=enableDirector(s);
 s.localDialogue=true;setRealmOptions(s,{worldEvents:0,raidFrequency:0,townGrowth:0,diplomacy:0,expeditions:0,visitorRate:0,foundationTilt:2});
 d.lastSurvey=d.nextEvolution=1e8;
 const p=s.players[2];Object.assign(p,{x:.5,y:.5,hp:100,inside:null,pack:{wood:8,stone:4}});
 for(let y=-10;y<=12;y++)for(let x=-10;x<=12;x++)s.nodes[cellKey(x,y)]={kind:'clear',ready:0};
 return [s,p];
}
const act=(s,a)=>applyRealm(s,2,a);
const ok=(s,a)=>{const r=act(s,a);assert(r.ok,r.message);return r;};
const tick=(s,seconds,active=[2])=>advanceRealm(s,seconds,active,true);
const jobs=s=>Object.values(s.construction??{});
const [w,initial]=fixture();
ok(w,{action:'build',type:'flag',x:.5,y:.5});
assert.deepEqual(initial.pack,{});assert.equal(jobs(w).length,1);assert.equal(Object.keys(w.buildings).length,0);
tick(w,2,[]);assert.equal(jobs(w)[0].work,0,'offline heroes do not build');
tick(w,2);assert(jobs(w)[0].work>0);assert(!Object.keys(w.claims).length);
const s=JSON.parse(JSON.stringify(w)),p=s.players[2];
tick(s,structureLabor('flag')+1);
const f=Object.values(s.buildings).find(b=>b.type==='flag');assert(f);assert.equal(jobs(s).length,0);
const store=s.buildings.ds={id:'ds',type:'store',flag:f.id,x:.5,y:6.5,radius:1,hp:100,stock:{wood:6,fiber:2,stone:4},qualities:{}};
const rival=s.buildings.rival={id:'rival',type:'flag',flag:'rival',owner:3,x:9.5,y:9.5,radius:.72,hp:100};
s.buildings.other={id:'other',type:'store',flag:rival.id,x:9.5,y:6.5,radius:1,hp:100,stock:{wood:111,fiber:111}};
const woodBefore=store.stock.wood;
s.markets.reserved={reserves:{[store.id]:{wood:3}},errands:{},phase:'loading'};
const tent={action:'build',type:'tent',x:4.5,y:.5};
Object.assign(p,{x:4.5,y:.5,pack:{wood:1}});
assert(!act(s,tent).ok);assert.equal(store.stock.wood,woodBefore);assert.equal(p.pack.wood,1);
p.pack.fiber=1;ok(s,tent);
assert.deepEqual(store.stock,{wood:3,stone:4});assert.deepEqual(p.pack,{});assert.equal(s.buildings.other.stock.wood,111);
assert(!act(s,tent).ok);assert.equal(jobs(s).length,1);
assert(!Object.values(s.buildings).some(b=>b.type==='tent'));
tick(s,2);assert(jobs(s)[0].work>0);
Object.assign(p,{x:10,y:0});tick(s,2);
const elapsed=jobs(s)[0].work;tick(s,2);assert.equal(jobs(s)[0].work,elapsed);
Object.assign(p,{x:4.5,y:.5});tick(s,structureLabor('tent')+.1);
const built=Object.values(s.buildings).find(b=>b.type==='tent');assert(built);assert.equal(jobs(s).length,0);
delete s.markets.reserved;store.stock.wood=9;store.stock.stone=4;
Object.assign(p,{x:built.x,y:built.y,inside:built.id});
ok(s,{action:'upgrade',id:built.id});assert.equal(built.type,'tent');assert.deepEqual(store.stock,{});
tick(s,structureLabor('tent'));assert.equal(built.type,'tent','higher tier takes longer than a tent');
tick(s,structureLabor('hovel'));assert.equal(built.type,'hovel');assert.equal(jobs(s).length,0);
Object.assign(p,{x:built.x,y:built.y,inside:built.id});
store.stock.wood=15;store.stock.stone=9;ok(s,{action:'upgrade',id:built.id});
const job=jobs(s)[0];ok(s,{action:'cancelConstruction',id:job.id});
assert.equal(built.type,'hovel');assert.deepEqual(Object.values(s.drops).at(-1).pack,{wood:15,stone:9});assert.equal(jobs(s).length,0);
const smith=s.buildings.smith={id:'smith',x:0,y:0,type:'smith',flag:f.id,radius:1,hp:100,stock:{wood:50,ore:50},queue:[],qualities:{}};
store.stock.wood=50;store.stock.ore=50;p.pack={};Object.assign(p,{x:0,y:0,inside:smith.id});
const craft=act(s,{action:'forge',id:smith.id,item:'axe',self:true});
assert(!craft.ok,'access to settlement stock does not allow free self crafting');
assert.equal(store.stock.ore,50);
// A resident walks to the stakes and builds while the hero is outside the area.
const hero=s.players[2];store.stock.fiber=9;
let planned=null;
for(const [x,y] of [[2.5,4.5],[3.5,4.5],[4.5,5.5],[2.5,-4.5],[5.5,-4.5],[7.5,.5],[7.5,5.5],[8.5,1.5]]){
 Object.assign(hero,{x,y,inside:null});
 if(act(s,{action:'build',type:'tent',x,y}).ok){planned={x,y};break;}
}
assert(planned,'the fixture has another buildable lot');
const npc=s.people.worker={id:'worker',flag:f.id,x:planned.x-3,y:planned.y+.2,hp:100,settled:true,pack:{},quality:{},mealUntil:1e8,buffs:{}};
Object.assign(hero,{x:15,y:10});
const nx=npc.x,ny=npc.y;
tick(s,.8,[]);
assert(npc.x!==nx||npc.y!==ny);
assert(!Object.values(s.buildings).some(b=>b.x===planned.x&&b.y===planned.y));
// Aborted work must not accrue a wage, even if the resident already did labor.
const cancelled=JSON.parse(JSON.stringify(s));
Object.assign(cancelled.players[2],planned);
ok(cancelled,{action:'cancelConstruction',id:jobs(cancelled)[0].id});
assert.equal(cancelled.people.worker.civic?.payDue??0,0);
assert.equal(cancelled.people.worker.construction,undefined);

const failed=JSON.parse(JSON.stringify(s));
failed.buildings.obstacle={...built,...planned,id:'obstacle'};
tick(failed,structureLabor('tent')+22,[]);
assert(jobs(failed)[0]?.blockedAt!=null,'obstructed completion did not place a building');
assert.equal(failed.people.worker.civic?.payDue??0,0);

tick(s,structureLabor('tent')+22,[]);
assert(Object.values(s.buildings).some(b=>b.type==='tent'&&b.x===planned.x&&b.y===planned.y),JSON.stringify(jobs(s)));
assert.equal(jobs(s).length,0);
assert.equal(npc.civic?.payDue,1,'one completed construction task accrues one gold');
assert.equal(npc.civic.purse?.gold??0,0,'no payment before bank arrival');
assert.equal(npc.construction,undefined);
const pay=JSON.parse(JSON.stringify(s));
const builder=pay.people.worker;
const bank=pay.buildings.paybank={id:'paybank',type:'bank',flag:f.id,x:-3.5,y:2.5,radius:1.12,hp:100,stock:{gold:3},qualities:{}};
assert.equal(realmCalendarTime(pay),pay.time,'fixture uses unscaled calendar');
pay.time=137;
tick(pay,.2,[]);
assert.equal(builder.civic.payDue,1,'even at dusk the worker must reach the bank');
assert.equal(bank.stock.gold,3);
for(let i=0;i<180&&builder.civic.payDue;i++)tick(pay,.2,[]);
assert.equal(builder.civic.payDue,0,JSON.stringify({builder,bank}));
assert.equal(builder.inside,bank.id,'builder entered the bank');
assert.equal(builder.civic.purse.gold,1);
assert.equal(bank.stock.gold,2);
tick(pay,3,[]);
assert.equal(builder.civic.purse.gold,1,'payout never repeats');
assert.equal(bank.stock.gold,2);
console.log('PASS: storehouse-first atomic building payment, reserved and foreign stock excluded, checked labor/tiers, save/resume, cancellation conservation, crafting separation, and physical construction wages after reload.');
