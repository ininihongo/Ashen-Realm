import assert from 'node:assert/strict';
import {createRealm,enableDirector,advanceRealm} from './public/realms/sim.mjs';
import {enableOceanCycle,advanceOceanCycle} from './public/realms/hydrology.mjs';
import {waterParticleKernels,tickWaterDetail} from './public/realms/detail-water.mjs';
import {placeLooseWater,advanceVoxelWaves,tickVoxelTerrain,writeVoxelSolid} from './public/realms/voxels.mjs';
import {splashWave} from './public/realms/waves.mjs';
import {cellKey,terrain,groundHeight,marineWaterAt,setRealmOptions,drawOceanWater,waterSurfaceLevel,wallRun} from './public/realms/world.mjs';

const sum=o=>Object.values(o??{}).reduce((a,b)=>a+b,0);
const volume=s=>sum(s.voxelWater)+sum(s.waterFeeds)+sum(s.snowWater)+Object.values(s.waterCycle.regions)
 .reduce((v,r)=>v+r.cloud+r.vapor.reduce((n,p)=>n+p.units,0),0);
const conserve=s=>assert.equal(volume(s),s.waterCycle.taken-s.waterCycle.returned);
const make=(seed=123)=>{
 const s=createRealm(seed,3);enableDirector(s);enableOceanCycle(s);
 assert(setRealmOptions(s,{tideStrength:0,hazards:0,worldEvents:0,weatherIntensity:0}).ok);return s;
};
const wave=(s,active=[])=>{
 s.time=Math.max(s.time+.18,s.waterWaves?.next??0);
 return advanceVoxelWaves(s,active,{wind:0});
};
const bed=(s,x,y)=>groundHeight(s,x+.5,y+.5);

{
 const center=waterParticleKernels(0),inner=waterParticleKernels(1);
 assert(center.density>inner.density&&center.spiky>inner.spiky&&center.viscosity>inner.viscosity);
 assert.deepEqual(waterParticleKernels(1.53),{density:0,spiky:0,viscosity:0});
}
{
 const s=make(),w={cells:{},momentum:{}},bedAt=(x,y)=>({x,y,head:1,floor:0});
 Object.assign(s.players[2],{x:.5,y:.5});
 for(let y=-1;y<2;y++)for(let x=-2;x<3;x++)w.cells[cellKey(x,y)]={x,y,h:0,v:0,dx:0,dy:0,foam:0};
 for(let i=0;i<20;i++)assert.deepEqual(tickWaterDetail(s,w,[2],bedAt,()=>false),{},'a still flat surface must stay still');
 w.cells['0,0'].h=.20;w.cells['0,0'].v=.18;
 const block=(x,y,from)=>from&&((x<0)!==(from.x<0));
 let propagated=false;
 for(let i=0;i<12;i++){
  const sn=tickWaterDetail(s,w,[2],bedAt,block);
  if(Math.abs(s.waterDetail['1,0'].z-1)>.0005)propagated=true;
  assert(!sn['-1,0']?.lift,'the SPH kernel does not communicate through a closed bank');
  assert(Object.values(sn).every(q=>Math.abs(q.lift)<=.08));
 }
 assert(propagated,'a free-surface disturbance affects a connected nearby cell');
 const copy=JSON.parse(JSON.stringify(s));
 assert.deepEqual(tickWaterDetail(s,w,[2],bedAt,block),tickWaterDetail(copy,w,[2],bedAt,block));
 Object.assign(s.players[2],{x:100,y:100});
 assert.deepEqual(tickWaterDetail(s,w,[2],bedAt,block),{});
 assert.equal(Object.keys(s.waterDetail).length,0,'detail disappears beyond the active radius without removing real water');
}
{
 const s=make();Object.assign(s.players[2],{x:.5,y:.5});
 for(let x=-1;x<5;x++){writeVoxelSolid(s,x,0,-5);assert(drawOceanWater(s,8));assert(placeLooseWater(s,x,0,8,false));}
 for(let i=0;i<3;i++)splashWave(s,0,0,4);
 let detail=false;
 for(let i=0;i<18;i++){
  wave(s,[2]);
  if(Object.values(s.waterMotion??{}).some(q=>q.crest))detail=true;
  assert(Object.values(s.waterMotion??{}).every(q=>q.lift===undefined));
 }
 assert(detail,'real wave publishes only its transported surface volume');conserve(s);
}
{
 const s=make(),x=780,y=515;
 for(const [a,b] of [[x,y],[x+1,y],[x-1,y],[x,y-1],[x,y+1],[x+2,y]]){
  if(terrain(s,a,b)==='ocean'){
   // This terrain remains above sea level after the edited channel.
   const k=cellKey(Math.floor(a/16),Math.floor(b/16));s.earth[k]=28;
  }
 }
 writeVoxelSolid(s,x,y,4);writeVoxelSolid(s,x+1,y,-3);writeVoxelSolid(s,x+2,y,-6);
 for(const [u,v] of [[x-1,y],[x,y-1],[x,y+1]])writeVoxelSolid(s,u,v,12);
 assert(!marineWaterAt(s,x,y)&&!marineWaterAt(s,x+1,y));
 // Model a dormant save (persistent water but no visible front and no heroes).
 assert(drawOceanWater(s,4));s.voxelWater={[cellKey(x,y)]:4};
 const copy=JSON.parse(JSON.stringify(s));advanceRealm(s,6,[]);advanceRealm(copy,6,[]);
 assert.notEqual(s.voxelWater[cellKey(x,y)],4);
 assert(Object.values(s.voxelWater).some(n=>n>0));
 assert.deepEqual(s.voxelWater,copy.voxelWater);conserve(s);
 assert(!Object.keys(s.waterDetail??{}).length,'coarse runoff runs offscreen without a particle batch');
}
{
 const s=make();s.director.towns.remote={id:'remote',x:842,y:320};
 for(let i=0;i<56;i++){
  s.time=s.waterCycle.next;advanceOceanCycle(s,[],{rain:1,snow:0,temperature:8});
 }
 assert(s.waterCycle.precipitated>0,'a known distant catchment receives real ocean-funded precipitation even without a local hero');
 assert(Object.values(s.waterCycle.regions).every(r=>r.ocean));
 conserve(s);
}

{
 const s=make();let shore=null;
 for(let y=-96;y<=96&&!shore;y++)for(let x=-128;x<=128&&!shore;x++){
  if(terrain(s,x,y)!=='ocean'||!marineWaterAt(s,x,y)||terrain(s,x+1,y)!=='sand')continue;
  const level=bed(s,x+1,y);
  if(level>=0&&level<.075&&[[x+2,y],[x+1,y-1],[x+1,y+1]].every(([u,v])=>terrain(s,u,v)!=='ocean'))shore={x,y};
 }
 assert(shore);
 const {x,y}=shore,sea=cellKey(x,y),beach=cellKey(x+1,y),inland=cellKey(x+2,y);
 writeVoxelSolid(s,x,y,-3);
 for(const [a,b] of [[x-1,y],[x,y-1],[x,y+1]])if(!marineWaterAt(s,a,b))writeVoxelSolid(s,a,b,8);
 for(const [a,b] of [[x+1,y-1],[x+1,y+1]])writeVoxelSolid(s,a,b,8);
 writeVoxelSolid(s,x+2,y,-4); // A downhill inland dip must not be pumped by the returning cap.
 assert(waterSurfaceLevel(s,x,y)!==null&&bed(s,x+2,y)<bed(s,x+1,y)-.2);
 // Recover a single legacy run-up unit from an older save, then
 // verify that later ordinary waves do not leave the beach flooded.
 assert(drawOceanWater(s,1));assert(placeLooseWater(s,x+1,y,1,false));
 s.waterWaves={next:s.time+.18,publishAt:0,windAt:0,tick:0,cells:{},momentum:{
  [beach]:{dx:-1,dy:0,energy:.08}},runup:{},beach:{
  [beach]:{x,y,until:s.time+5}}};
 for(let i=0;i<22;i++){
  for(let j=0;j<14;j++)splashWave(s,x,y,4);
  wave(s);
  for(let j=0;j<4;j++){s.time+=.42;tickVoxelTerrain(s);}
 }
 s.waterWaves.cells={};for(let i=0;i<28;i++)wave(s);
 assert(s.waterCycle.returned>=1,'legacy deposit drains down its previous return path');
 assert(!s.voxelWater?.[inland],'waves do not fill a lower inland pocket without a physical connection');
 assert(!s.voxelWater?.[beach]);assert(!s.voxelWater?.[sea]);conserve(s);
 // A real wall across an open edge must stop surface transfer.
 if((x+1)%2===0){
  const y0=Math.floor(y/2)*2;
  const [w]=wallRun({x:x+1,y:y0},{x:x+1,y:y0+2});s.walls[w.id]=w;assert(s.walls[w.id]);
  for(let j=0;j<14;j++)splashWave(s,x,y,4);
  wave(s);assert(!s.voxelWater?.[beach]);
 }
}
console.log('PASS: paper kernels, resting and responsive surface detail, barrier separation, real wave publication, saved distant runoff, weather catchments, coastline backwash, and mass conservation.');
