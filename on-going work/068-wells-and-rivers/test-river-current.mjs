import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
const root=resolve(process.argv[2]??'docs/realms'),load=n=>import(root+'/'+n+'.mjs');
const {createRealm,enableDirector,enableRetribution}=await load('sim');
const {enableOceanCycle}=await load('hydrology');
const {cellKey,terrain,drawOceanWater,looseWaterAt,groundHeight,marineWaterAt,wallRun,setRealmOptions}=await load('world');
const {placeLooseWater,wakeVoxel,tickVoxelTerrain,advanceVoxelWaves,riverPacketRate,VOXEL_FRONT_MAX}=await load('voxels');
const {waterMomentumRetention}=await load('waves');
const {waterCurrentBands,waterRenderHead}=await load('terrain3d');
const x=-62,first=-150;
function channel({dam=false,drop=.024}={}){
 const s=createRealm(1234,5);enableDirector(s);s.localDialogue=true;enableRetribution(s);enableOceanCycle(s);
 assert(setRealmOptions(s,{tideStrength:0,hazards:0,worldEvents:0,weatherIntensity:0}).ok);
 const points=[];
 function setBed(u,v,z){
  const k=cellKey(u,v),old=groundHeight(s,u+.5,v+.5),coarse=Math.round((z-old)*10);
  (s.tileEarth??={})[k]=coarse;
  (s.sedimentBed??={})[k]=Math.round((z-old-coarse/10)*100);
 }
 for(let i=-1;i<=7;i++)for(let j=-1;j<=1;j++){
  const y=first+i,p=x+j;
  const on=j===0&&i>=0&&i<7,z=on?.46-i*drop:i>=0&&i<7?.61-i*drop:1.25;
  setBed(p,y,z);
  if(!on)continue;
  assert.equal(terrain(s,x,y),'river');
  assert(!marineWaterAt(s,x,y));points.push(y);
 }
 for(const y of points.slice(0,-1)){
  assert(drawOceanWater(s,1));
  assert(placeLooseWater(s,x,y,1,false));
 }
 for(const y of points)wakeVoxel(s,x,y);
 if(dam){
  for(const wall of wallRun({x:x-1,y:first+3},{x:x+2,y:first+3}))s.walls[wall.id]=wall;
 }
 return {s,points};
}
const allWater=s=>Object.values(s.voxelWater??{}).reduce((a,b)=>a+b,0);
const step=(s,n)=>{for(let i=0;i<n;i++){
 s.time=s.voxelFlow.next;
 tickVoxelTerrain(s);
 advanceVoxelWaves(s,[],{wind:0});
}};
const {s,points}=channel();
const before=structuredClone(s.voxelWater);
assert(riverPacketRate(.10,.014)<riverPacketRate(.5,.014),'shallow water has greater bed drag');
assert(riverPacketRate(.30,.005)<riverPacketRate(.30,.08),'a steeper hydraulic gradient has greater discharge');
assert(waterMomentumRetention(.05,true)<waterMomentumRetention(.8,true),'surface motion has greater resistance in shallows');
assert(waterMomentumRetention(.05,true)<waterMomentumRetention(.05,false),'shallow rooted banks damp river waves');
step(s,1);
assert.equal(looseWaterAt(s,x,points[0]),before[cellKey(x,points[0])],'viscous shallow flow over a gentle wet reach waits until a full tenth can move');
step(s,9);
assert(looseWaterAt(s,x,points.at(-1))>0,'a gentle river moves finite packets downstream into a deeper basin');
assert(looseWaterAt(s,x,points[0])===0,'the movement removed actual upstream volume');
assert.equal(s.waterCycle.taken-s.waterCycle.returned,allWater(s));
assert.equal(allWater(s),6,'all six funded tenths preserved');
for(const [id,row] of Object.entries(s.waterMotion??{}))if(row.flow){
 assert(row.y>.9&&Math.abs(row.x)<.1,'authoritative current points downstream');
 const [u,v]=id.split(',').map(Number);if(waterRenderHead(s,u,v)===null)continue;
 const before=waterCurrentBands(s,u,v,0,row),after=waterCurrentBands(s,u,v,.5,row);
 assert(before.length>0&&before.every(q=>q.v>.9)&&before[0].start!==after[0].start,'render lines move down the real current');
}
assert(Object.values(s.waterMotion).some(q=>q.flow>0),'both views receive real current even without wind');
assert.equal(waterRenderHead(s,x,points[0]),null,'no ghost water after upstream drained');
const frozen=structuredClone(s);
step(s,16);step(frozen,16);
assert.deepEqual(s.voxelWater,frozen.voxelWater,'viscous credit and river volumes survive save reload');
const blocked=channel({dam:true});step(blocked.s,38);
const onFirstSide=blocked.points.slice(0,4).reduce((n,y)=>n+looseWaterAt(blocked.s,x,y),0);
assert.equal(onFirstSide,4,'closed dam does not admit flow to the other side of its face');
assert.equal(allWater(blocked.s),6);
const benchmark=channel();
for(let i=0;i<14;i++)for(let j=-12;j<=12;j+=3)wakeVoxel(benchmark.s,x+j,first+i*3);
const time=performance.now();step(benchmark.s,64);const elapsed=performance.now()-time;
assert(Object.keys(benchmark.s.voxelFlow.front).length<=VOXEL_FRONT_MAX);
assert(Object.keys(benchmark.s.voxelFlow.riverCredits??{}).length<=VOXEL_FRONT_MAX);
assert(Object.keys(benchmark.s.waterWaves.currents??{}).length<=224);
assert.equal(allWater(benchmark.s),6);
console.log('PASS: conservative downstream river flow on gentle grades, viscous delay and wave drag, current animation, dam, save, and bounded frontier ('+(elapsed/64).toFixed(2)+' ms per fixture tick).');
