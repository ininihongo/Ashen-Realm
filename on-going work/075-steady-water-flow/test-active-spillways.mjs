import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const folder=resolve(process.argv[2]),load=f=>import(pathToFileURL(resolve(folder,f)));
const {createRealm,enableDirector,advanceRealm,enableSteadyWater}=await load('sim.mjs');
const {enableOceanCycle}=await load('hydrology.mjs');
const {groundHeight,groundCornerHeight,wallRun,cellKey,setRealmOptions,drawOceanWater,marineWaterAt}=await load('world.mjs');
const {placeLooseWater,tickVoxelTerrain,writeVoxelSolid,wakeVoxel}=await load('voxels.mjs');
const {carryWaterFlow}=await load('waves.mjs');

const build=()=>{
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);enableSteadyWater(s);
 setRealmOptions(s,{tideStrength:0,hazards:0,worldEvents:0,weatherIntensity:0});
 const y=2;
 const row=[[14,1.38],[15,.32],[16,.35],[17,.68],[18,.44],[19,.23],[20,.12],[21,.18]];
 const level=(x,u,h)=>writeVoxelSolid(s,x,u,Math.round((h-groundHeight(s,x+.5,u+.5))*10));
 for(const [x,h] of row){level(x,y,h);level(x,y-1,1.27);level(x,y+1,1.27);assert(!marineWaterAt(s,x,y));}
 level(13,y,1.9);level(22,y,1.8);
 s.voxelWater={};
 return {s,y};
};
const add=(s,x,y,n)=>{assert(drawOceanWater(s,n));assert(placeLooseWater(s,x,y,n,false));};
const step=(s,n=1)=>{for(let i=0;i<n*3;i++){s.time=s.voxelFlow.next;tickVoxelTerrain(s);}};
const mark=(s,x,y)=>s.voxelWater[cellKey(x,y)]??0;
const sum=s=>Object.values(s.voxelWater).reduce((a,b)=>a+b,0);
{
 const {s,y}=build();
 add(s,15,y,2);add(s,16,y,2);
 carryWaterFlow(s,15,y,16,y,.52,false);step(s,12);
 assert.equal(mark(s,17,y),0,'unfunded surface motion and a low pool cannot overtop a raised sill');
 assert.equal(mark(s,20,y),0);assert.equal(sum(s),4);
 for(let i=0;i<12;i++){add(s,14,y,2);step(s,5);}
 step(s,28);
 assert(mark(s,15,y)>0&&mark(s,16,y)>0,'the low part of the first basin remains filled');
 assert(mark(s,17,y)>0,'high water enters a raised bank below its own surface');
 for(const [x,h] of [[16,.29],[17,.20],[18,.12],[19,.01],[20,-.14],[21,-.26]]){
  writeVoxelSolid(s,x,y,0);
  writeVoxelSolid(s,x,y,Math.round((h-groundHeight(s,x+.5,y+.5))*10));
  (s.sedimentBed??={})[cellKey(x,y)]=Math.round((h-groundHeight(s,x+.5,y+.5))*100);
  writeVoxelSolid(s,x,y-1,0);writeVoxelSolid(s,x,y+1,0);
  for(const j of [y-1,y+1])writeVoxelSolid(s,x,j,Math.round((h+.18-groundHeight(s,x+.5,j+.5))*10));
 }
 s.mapRevision++;wakeVoxel(s,16,y);wakeVoxel(s,17,y);
 step(s,45);
 assert(mark(s,19,y)+mark(s,20,y)+mark(s,21,y)>0,'opening a real downhill notch lets stored water fill the downstream canyon');
 assert.equal(sum(s),28);assert.equal(sum(s),s.waterCycle.taken-s.waterCycle.returned);
 const reloaded=JSON.parse(JSON.stringify(s));
 delete s.voxelFlow;delete reloaded.voxelFlow;
 const p=s.players[2];Object.assign(p,{x:702,y:789});Object.assign(reloaded.players[2],{x:p.x,y:p.y});
 advanceRealm(s,13,[]);advanceRealm(reloaded,13,[]);
 assert.deepEqual(reloaded.voxelWater,s.voxelWater,'the offscreen basin and its outlet resume consistently after save/load');
 assert.equal(sum(s),28);
}
// One extra scoop crosses the outlet and reaches the bottom, before
// either the simulation clock or the ordinary flow scheduler advances.
for(const dammed of [false,true]){
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);enableSteadyWater(s);
 setRealmOptions(s,{tideStrength:0,hazards:0,worldEvents:0,weatherIntensity:0});
 const y=1,level=(x,u,h)=>writeVoxelSolid(s,x,u,Math.round((h-groundHeight(s,x+.5,u+.5))*10));
 for(const [x,h] of [[14,.35],[15,.30],[16,.23],[17,.14],[18,-.02],[19,-.24],[20,-.51],[21,.59]]){
  level(x,y,h);level(x,y-1,x<=15?1.42:h+.23);level(x,y+1,x<=15?1.42:h+.23);
  assert(!marineWaterAt(s,x,y));
 }
 level(13,y,1.4);
 const lip=Math.max(groundHeight(s,16.5,1.5),Math.min(groundCornerHeight(s,16,1),groundCornerHeight(s,16,2)));
 const floor=groundHeight(s,15.5,1.5),charges=Math.floor((lip+.1-floor)/.1)+1;
 add(s,15,y,charges-1);add(s,14,y,charges);
 if(dammed){const [gate]=wallRun({x:16,y:0},{x:16,y:2});s.walls[gate.id]=gate;}
 const before=s.time;
 assert(drawOceanWater(s,1));assert(placeLooseWater(s,15,y,1,true));
 assert.equal(s.time,before,'the action has not advanced time');
 if(dammed){assert.equal(mark(s,16,y),0,'the closed dam holds the overflowing basin');assert(!s.waterSpillRevision);}
 else{
  assert(mark(s,20,y)>0,'one funded overflow follows all five edges in the same action');
  assert.equal(mark(s,16,y),0,'it did not leave a new puddle stranded at the lip');
  assert.equal(s.waterSpillRevision,1,'the client sees one fast overflow update');
 }
 assert.equal(sum(s),charges*2);assert.equal(sum(s),s.waterCycle.taken-s.waterCycle.returned);
}
console.log('PASS: a higher bed holds water, a downhill notch drains it, an overtopped sill spills across lower beds immediately, and replay conserves volume.');
