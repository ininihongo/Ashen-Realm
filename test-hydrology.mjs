import assert from 'node:assert/strict';
import {createRealm,enableDirector,advanceRealm,applyRealm} from './public/realms/sim.mjs';
import {enableOceanCycle,advanceOceanCycle} from './public/realms/hydrology.mjs';
import {realmClimate,groundHeight,marineWaterAt,nativeWaterAt,consumeNativeWater,waterAt,setRealmOptions,surfaceAt} from './public/realms/world.mjs';
import {tickVoxelTerrain,placeLooseWater,writeVoxelSolid} from './public/realms/voxels.mjs';

const dry={rain:0,snow:0,temperature:10},cold={rain:0,snow:1,temperature:-4},rain={rain:1,snow:0,temperature:8};
const sum=o=>Object.values(o??{}).reduce((a,b)=>a+b,0);
const mass=s=>sum(s.waterFeeds)+sum(s.voxelWater)+sum(s.snowWater)+Object.values(s.waterCycle.regions).reduce((n,r)=>n+r.cloud,0);
const balance=s=>assert.equal(mass(s),s.waterCycle.taken-s.waterCycle.returned,'ocean debit balances cloud, snow, groundwater and surface water');
const make=()=>{const s=createRealm(123,3);enableDirector(s);setRealmOptions(s,{hazards:0,worldEvents:0,weatherIntensity:0,hunger:0,thirst:0});return s;};
const pulse=(s,c,active=[2])=>{s.time=s.waterCycle.next;advanceOceanCycle(s,active,c);};
const settle=s=>{s.time=s.voxelFlow.next;return tickVoxelTerrain(s);};

{
 const s=make();s.waters['2,4']={used:9};
 assert(enableOceanCycle(s));assert(!enableOceanCycle(s));
 for(let i=0;i<8;i++)pulse(s,dry);
 const region=Object.values(s.waterCycle.regions)[0];
 assert(region.ocean&&marineWaterAt(s,region.ocean.x,region.ocean.y));
 assert.equal(nativeWaterAt(s,2,4),12,'migration preserves freshwater already scooped in old worlds');
 assert.equal(nativeWaterAt(s,2,5),21);
 assert.equal(sum(s.voxelWater),0);balance(s);
 for(let i=0;i<18;i++)pulse(s,rain);
 assert(s.waterCycle.precipitated>10&&sum(s.voxelWater)>0,'ocean vapor precipitates onto actual upland cells');
 balance(s);
 const cleared=JSON.parse(JSON.stringify(s)),originalMass=mass(s),oldRain=s.waterCycle.precipitated;
 for(const current of [s,cleared])pulse(current,dry);
 assert.deepEqual(s.waterCycle,cleared.waterCycle);assert.equal(s.waterCycle.precipitated,oldRain);
 assert(mass(s)<=originalMass);balance(s);
}
{
 const s=make();enableOceanCycle(s);
 for(let i=0;i<12;i++)pulse(s,cold);
 const snow=sum(s.snowWater),wet=sum(s.voxelWater);
 assert(snow>8);assert.equal(wet,0,'subfreezing precipitation accumulates as snow, not liquid');
 balance(s);
 const copy=structuredClone(s);
 for(let i=0;i<25;i++)pulse(copy,dry,[]); // An active catchment can melt beyond the hero's view.
 assert(sum(copy.snowWater)<snow);
 assert(sum(copy.voxelWater)>wet);balance(copy);
}
{
 const s=make();enableOceanCycle(s);
 for(let i=0;i<8;i++)pulse(s,dry);
 s.nodes['2,4']={kind:'clear'};s.nodes['2,5']={kind:'clear'};
 const water=s.waterCycle;
 for(const [x,y,n] of [[0,0,0],[1,0,-2],[2,0,-5],[2,1,-3],[1,1,-1],[0,-1,2],[0,1,2],[-1,0,2]])writeVoxelSolid(s,x,y,n);
 assert(groundHeight(s,2.5,.5)<groundHeight(s,.5,.5));
 assert(placeLooseWater(s,0,0,3));water.taken+=3;
 for(let i=0;i<10;i++)settle(s);
 assert((s.voxelWater['2,0']??0)>=2,'runoff converges in the downhill basin');
 assert.equal(s.voxelWater['0,0'],undefined);balance(s);
}
{
 const s=make();enableOceanCycle(s);
 let c=null;
 for(let y=-140;y<=140&&!c;y++)for(let x=-140;x<=140&&!c;x++)
  if(!marineWaterAt(s,x,y)&&marineWaterAt(s,x+1,y))c={x,y};
 assert(c);const {x,y}=c;
 for(const [u,v] of [[x-1,y],[x,y+1],[x,y-1]])writeVoxelSolid(s,u,v,8);
 writeVoxelSolid(s,x,y,4);
 const old=s.waterCycle.returned;
 const marine=nativeWaterAt(s,x+1,y),debit=s.waterCycle.taken;
 assert(marine>=1&&consumeNativeWater(s,x+1,y,1));
 assert.equal(nativeWaterAt(s,x+1,y),marine,'a coastal scoop draws from the ocean without drying one isolated sea tile');
 assert.equal(s.waterCycle.taken,debit+1);
 s.waterCycle.taken--;// Treat this unit as returned before testing surface runoff.

 assert(placeLooseWater(s,x,y,3));s.waterCycle.taken+=3;
 for(let i=0;i<12;i++)settle(s);
 assert.equal(s.waterCycle.returned-old,3,'runoff entering the sea credits the ocean reservoir');
 assert(!s.voxelWater[(x+1)+','+y]);balance(s);
}
{
 const s=make();enableOceanCycle(s);assert(!setRealmOptions(s,{rainfall:0}).error);
 advanceRealm(s,.6,[2]);assert(Object.keys(s.waterCycle.regions).length&&s.waterCycle.taken>=0);
 const same=structuredClone(s);advanceRealm(same,.2,[2]);assert.equal(same.waterCycle.tick,s.waterCycle.tick);
}
console.log('PASS: finite surveyed ocean water, legacy withdrawals, rain, stored snow, melt, gravity pooling, ocean return, and water accounting across save/reload.');
