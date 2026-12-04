import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]),load=f=>import(pathToFileURL(resolve(root,f)));
const {createRealm,advanceRealm,enableDirector,enableHostileFrontier}=await load('sim.mjs');
const {wildHabitat,scoutWildPacks,seededHostileSize,HOSTILE_GROUP_RANGES,hostileBandWalk}=await load('wildlife.mjs');
const {cellKey,terrain,waterAt}=await load('world.mjs');
for(const [kind,[min,max]] of Object.entries(HOSTILE_GROUP_RANGES)){
 const all=new Set(Array.from({length:128},(_,i)=>seededHostileSize(17591,i-64,11,kind)));
 assert(all.size>1&&all.has(min)&&all.has(max),kind+' varies across sites throughout its inclusive range');
 assert.equal(seededHostileSize(17591,2,8,kind),seededHostileSize(17591,2,8,kind));
}
function arena(){
 const s=createRealm(91822,5);enableDirector(s,{combat:true});s.localDialogue=true;enableHostileFrontier(s);
 for(const p of Object.values(s.players))p.offline=true;
 return s;
}
let h,a,band,scout;
const roam=(s,p)=>scoutWildPacks(s,p,()=>false,(id,q)=>s.foes[id]={...q,id,x0:q.x,y0:q.y,hp:100});
const generated=arena();
for(let y=-9;y<10&&!band;y++)for(let x=-9;x<10&&!band;x++){
 const q=wildHabitat(generated,x,y);if(q?.species!=='orc')continue;
 a=arena();scout={x:q.x-13,y:q.y};roam(a,scout);band=a.hostileBands['wild:'+cellKey(x,y)];
 if(band)h=q;
}
assert(h&&band,'fixture has spawned a generated orc band');
const b=arena();roam(b,{...scout});
assert.equal(band.members.length,h.size);assert.deepEqual(a.hostileBands,b.hostileBands);
assert.deepEqual(a.foes,b.foes);
assert(band.members.every(id=>Math.hypot(a.foes[id].x-h.x,a.foes[id].y-h.y)<8));
const n=a.foes[band.members[0]];
a.time=band.moveAt+1;
let walked=0;
assert(hostileBandWalk(a,n,.2,()=>false,(_s,_n,goal)=>{assert(Math.hypot(goal.x-n.x,goal.y-n.y)>3);walked++;}));
assert.equal(walked,1,'orc plans an actual outbound walk');
{
 const s=arena(),q={id:'drought',x:190,y:170,x0:190,y0:170,creature:'Stray Orc',warKind:'Orc',hp:.25,water:0,food:5,pack:{wood:2},buffs:{}};
 s.foes[q.id]=q;advanceRealm(s,1,[]);
 assert.equal(q.dead,true);assert.equal(q.hp,0);
 assert.equal(Object.values(s.drops).filter(p=>p.pack.wood===2).length,1);
 advanceRealm(s,.1,[]);assert.equal(Object.values(s.drops).filter(p=>p.pack.wood===2).length,1);
}
{
 const s=arena();s.foes.e={id:'e',x:1.5,y:1.5,x0:1.5,y0:1.5,creature:'Orc forager',warKind:'Orc',
  hp:54,food:22,water:10,pack:{water:1,food:1},buffs:{}};
 advanceRealm(s,.15,[]);
 assert(s.foes.e.food>50&&s.foes.e.water>35);
 assert.deepEqual(s.foes.e.pack,{});
}
{
 const s=arena(),q={id:'picker',x:1.5,y:1.5,x0:1.5,y0:1.5,creature:'Orc forager',warKind:'Orc',
  hp:54,food:20,water:98,pack:{},buffs:{},frontierNeed:{x:1.5,y:1.5,kind:'food',until:s.time+2}};
 s.foes[q.id]=q;s.nodes['1,1']={kind:'bush',count:3,amount:3,capacity:3,food:2,fiber:1,ready:0};
 advanceRealm(s,.15,[]);assert(q.food>30,'hungry orc took actual fruit');assert(!q.pack.food,'fruit was consumed');
}
console.log('PASS: per-kind seeded ranges and realized orc rosters, outbound travel, consumable supplies, finite fruit and unique deprivation death loot.');
{
 const s=arena(),q={id:'intake',x:5.5,y:.5,x0:5.5,y0:.5,creature:'Orc forager',warKind:'Orc',hp:56,food:95,water:2,
  pack:{},buffs:{},frontierNeed:{x:6.5,y:.5,kind:'water',until:s.time+4}};
 s.foes[q.id]=q;
 s.voxelWater={'6,0':2};s.nodes['5,0']={kind:'clear',ready:0};s.nodes['6,0']={kind:'clear',ready:0};
 assert(terrain(s,6,0)!=='ocean'&&waterAt(s,6,0)>0);
 advanceRealm(s,.15,[]);
 assert(q.water>30,'drank freshwater');assert((s.voxelWater['6,0']??0)<2,'drinking depleted the finite tile');
}
