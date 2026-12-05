import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=f=>import(pathToFileURL(resolve(process.argv[2],f)));
const {createRealm,enableDirector,enableSteadyWater}=await load('sim.mjs');
const {enableOceanCycle}=await load('hydrology.mjs');
const {placeLooseWater,advanceLiquidWindow,advanceVoxelWaves,WATER_FLOW_SLICE}=await load('voxels.mjs');
const {carryWaterFlow}=await load('waves.mjs');
const {groundHeight,cellKey,setRealmOptions,drawOceanWater}=await load('world.mjs');
const {waterCrestOffset,waterBlend,waterTravelDuration,waterMix}=await load('terrain3d.mjs');
const X=15,Y=2,at=(x,y)=>cellKey(x,y),quiet=()=>({wind:0});
function pond(fast){
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);
 setRealmOptions(s,{voxelDynamics:1,tideStrength:0,hazards:0,weatherIntensity:0});
 s.time=0;
 for(let y=Y-2;y<=Y+2;y++)for(let x=X-3;x<=X+7;x++){
  const bed=y===Y&&x>=X&&x<X+5?.44:2.6,base=groundHeight(s,x+.5,y+.5),delta=Math.round((bed-base)*10);
  (s.tileEarth??={})[at(x,y)]=delta;(s.sedimentBed??={})[at(x,y)]=Math.round((bed-base-.1*delta)*100);
 }
 for(let x=X;x<X+5;x++){assert(drawOceanWater(s,16));assert(placeLooseWater(s,x,Y,16,false));}
 assert(enableSteadyWater(s,fast));assert(!enableSteadyWater(s,fast));
 carryWaterFlow(s,X,Y,X+1,Y,.24,false);
 s.voxelFlow.next=WATER_FLOW_SLICE/(fast?2:1);
 return s;
}
const mass=s=>Object.values(s.voxelWater).reduce((a,b)=>a+b,0);
const slow=pond(false),fast=pond(true);
const before=mass(slow);assert.equal(mass(fast),before);
const move=(s,end)=>{
 while(s.time<end-1e-8){
  const start=s.time;s.time=Math.min(end,start+.2);
  advanceLiquidWindow(s,start,[],quiet);
  assert.equal(s.time,Math.min(end,start+.2),'water-only steps must not advance the game clock');
 }
};
move(slow,2.52);move(fast,2.52);
assert.equal(slow.voxelFlow.tick,6);assert.equal(fast.voxelFlow.tick,12);
assert.equal(slow.waterWaves.tick,14);assert.equal(fast.waterWaves.tick,28);
assert.equal(mass(slow),before);assert.equal(mass(fast),before);
assert(Math.abs(Object.values(fast.waterWaves.cells).reduce((n,c)=>n+c.h,fast.waterWaves.retired))<1e-7);
const migrated=JSON.parse(JSON.stringify(slow)),snapshot=JSON.stringify(migrated.voxelWater);
assert(enableSteadyWater(migrated,true));assert(!enableSteadyWater(migrated,true));
assert.equal(migrated.waterFlowPace,2);assert.equal(JSON.stringify(migrated.voxelWater),snapshot);
assert(migrated.voxelFlow.next-migrated.time<=WATER_FLOW_SLICE/2+1e-9);
assert(migrated.waterWaves.next-migrated.time<=.09+1e-9);
const [left]=waterCrestOffset(.3,.25,.12,0,0),[right]=waterCrestOffset(.3,.12,.25,0,0);
assert(left<-.09&&right>.09,'as the measured neighboring crest moves, the local crest moves through the tile');
assert.deepEqual(waterCrestOffset(0,.4,.4,.4,.4),[0,0]);
assert.deepEqual(waterCrestOffset(.3,.3,.3,.3,.3),[0,0]);
const {duration}=waterTravelDuration(1.60,1,.6,.56);
assert(duration>.6&&duration<.7,'next wave packet arrives while the previous interpolation is still moving');
const values=[0,.15,.3,.45,.6].map(t=>waterMix(left,right,waterBlend(1+t,1,duration)));
assert(values.every((v,i)=>i===0||v>values[i-1]));
assert(waterBlend(1.60,1,duration)<1);
assert.equal(waterBlend(1.60,1.60,duration),0,'the next packet starts at the currently displayed point, never the old target');
console.log('PASS: double actual bounded flow rounds and wave ticks; unchanged world clock and water mass; migration, translating crest, and overlapping packet interpolation');
