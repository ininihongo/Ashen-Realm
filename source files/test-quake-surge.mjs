import assert from 'node:assert/strict';
import {advanceRealm,createRealm,enableDirector,enableTectonics,realmCustomEvent} from './public/realms/sim.mjs';
import {enableOceanCycle} from './public/realms/hydrology.mjs';
import {advanceTidalWater,placeLooseWater} from './public/realms/voxels.mjs';
import {cellKey,groundHeight,marineWaterAt,setRealmOptions,wallRun,looseWaterAt,drawOceanWater} from './public/realms/world.mjs';

function make(){
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);enableTectonics(s);
 assert(setRealmOptions(s,{hazards:0,worldEvents:0,weatherIntensity:0,tideStrength:0}).ok);
 return s;
}
const liquid=s=>Object.values(s.voxelWater??{}).reduce((n,v)=>n+v,0);
const quake=(s,x,y)=>{
 const p=s.players[2];Object.assign(p,{x,y});
 const result=realmCustomEvent(s,p,'earthquake');assert(result.ok,result.message);return result.event;
};
{
 const s=make(),event=quake(s,.5,.5),fault=s.geology.faults[0];
 const forks=new Map();
 const point=(u,v)=>({x:fault.x+fault.nx*u-fault.ny*v,y:fault.y+fault.ny*u+fault.nx*v});
 const original=structuredClone(s);
 for(const [a,b,c,d,w,depth] of fault.channels){
  const k=cellKey(a,b);forks.set(k,(forks.get(k)??0)+1);
 }
 assert([...forks.values()].filter(n=>n>1).length>=2);
 const cuts=fault.channels.map(([a,b,c,d,w,depth])=>point((a+c)/2,(b+d)/2));
 advanceRealm(s,20,[]);
 assert(s.director.journal.some(j=>j.type==='event.resolved'&&j.event===event));
 assert(cuts.filter(q=>groundHeight(s,q.x,q.y)<groundHeight(original,q.x,q.y)-.62).length>=7);
 assert.equal(liquid(s),0,'a dry inland quake never creates liquid');
 assert.equal(s.waterCycle.taken,0);
}
{
 const s=make(),id=quake(s,-78.5,8.5);
 const house=(id,x,y)=>s.buildings[id]={id,type:'tent',x,y,radius:.65,hp:88,stock:{}};
 const wet=house('wet',-89.5,26.5),safe=house('safe',-71.5,25.5);
 s.drops.washed={id:'washed',x:wet.x,y:wet.y,pack:{wood:3}};
 s.drops.safe={id:'safe',x:safe.x,y:safe.y,pack:{wood:4}};
 advanceRealm(s,10,[]);assert.equal(wet.hp,88,'no radius-only damage before the wave reaches the structure');
 advanceRealm(s,3,[]);const w=s.director.wave;assert(w?.quake===id&&w.shore.length>2);
 const first=new Set(Object.keys(s.voxelWater));assert(first.size>=12,'wave is a real sheet of water, not a single tile effect');
 const save=structuredClone(s);
 advanceRealm(s,12,[]);advanceRealm(save,12,[]);
 assert(Object.keys(s.voxelWater).some(k=>!first.has(k)),'water moves past its initial contact area');
 assert.equal(wet.hp,0);assert(wet.flooded);assert(!s.drops.washed);
 assert.equal(safe.hp,88);assert(s.drops.safe);
 assert.equal(s.waterCycle.taken-s.waterCycle.returned,liquid(s));
 assert(s.waterCycle.taken>0&&s.waterCycle.returned>0);
 assert.deepEqual(s.voxelWater,save.voxelWater);
 assert.deepEqual(s.buildings,save.buildings);
 assert(s.director.journal.some(j=>j.kind==='tidal surge'&&j.quake===id&&j.lost>=2));
}
{
 const s=make(),face={x:-79,y:9,dx:1,dy:0};
 assert(marineWaterAt(s,-79,9)&&!marineWaterAt(s,-78,9));
 const wall=wallRun({x:-78,y:8},{x:-78,y:10})[0];s.walls[wall.id]=wall;
 const w={x:-78.5,y:9.5,start:s.time-2.5,shore:[face],budget:9,fronts:{}};
 assert.equal(advanceTidalWater(s,w).length,0);
 assert.equal(s.waterCycle.taken,0);
 delete s.walls[wall.id];assert(advanceTidalWater(s,w).length>0);
 assert(looseWaterAt(s,-78,9)>0);
 assert.equal(s.waterCycle.taken,liquid(s));
}
{
 const s=make();
 // Existing water (already debited elsewhere) gets a quake impulse;
 // no ocean connection exists anywhere in this local stretch.
 s.tileEarth={'0,0':3,'1,0':-5,'2,0':-8,'0,1':5,'0,-1':5,'-1,0':5};
 assert(drawOceanWater(s,10)&&placeLooseWater(s,0,0,10,false));
 const w={x:.5,y:.5,start:s.time,shore:[],budget:0,fronts:{'0,0':{x:0,y:0,dx:1,dy:0,energy:.65}}};
 assert.equal(advanceTidalWater(s,w)[0]?.x,1);
 assert(advanceTidalWater(s,w).some(v=>v.x===2),'the impulse continues through the new lower corridor');
 assert(looseWaterAt(s,2,0)>0);
 assert.equal(s.waterCycle.taken,10);
 assert.equal(liquid(s),10,'the seismic impulse moves water without filling dry ground by fiat');
}
console.log('PASS: branching real canyons, dry inland quakes, ocean-funded moving sheets, physical flood impacts only where wet, intact seawall, deterministic save and finite water.');
