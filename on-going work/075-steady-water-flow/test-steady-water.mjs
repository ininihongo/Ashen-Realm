import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=f=>import(pathToFileURL(resolve(process.argv[2],f)));
const {createRealm,enableDirector,enableSteadyWater}=await load('sim.mjs');
const {enableOceanCycle}=await load('hydrology.mjs');
const {groundHeight,cellKey,setRealmOptions,drawOceanWater,returnOceanWater}=await load('world.mjs');
const {placeLooseWater,tickVoxelTerrain,wakeVoxel,WATER_FLOW_SLICE,WATER_FLOW_SLICE_CAP}=await load('voxels.mjs');
const X=15,Y=2,at=(x,y=Y)=>cellKey(x,y);
const mark=(s,x,y=Y)=>s.voxelWater?.[at(x,y)]??0;
function tick(s,n=1){
 const rounds=[];
 for(let i=0;i<n;i++){s.time=s.voxelFlow.next;rounds.push(tickVoxelTerrain(s));}
 return rounds;
}
function bed(s,x,y,height){
 delete s.tileEarth?.[at(x,y)];delete s.sedimentBed?.[at(x,y)];
 const old=groundHeight(s,x+.5,y+.5),n=Math.round((height-old)*10);
 (s.tileEarth??={})[at(x,y)]=n;
 (s.sedimentBed??={})[at(x,y)]=Math.round((height-old-.1*n)*100);
}
function add(s,x,y,n){assert(drawOceanWater(s,n));assert(placeLooseWater(s,x,y,n,false));}
function fixture(open){
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);assert(enableSteadyWater(s));assert(!enableSteadyWater(s));
 setRealmOptions(s,{voxelDynamics:1,tideStrength:0,hazards:0,worldEvents:0,weatherIntensity:0});
 for(let y=Y-2;y<=Y+2;y++)for(let x=X-3;x<=X+3;x++)bed(s,x,y,2.4);
 bed(s,X-1,Y,.13);bed(s,X,Y,.30);
 bed(s,X+1,Y,open?.44:2.4);
 add(s,X-1,Y,16);
 tick(s);
 assert(mark(s,X)>0,'actual source discharged into the middle cell');
 assert(s.voxelFlow.arrivals[at(X)][at(X-1)]>s.time,'the actual entry direction was recorded');
 const remaining=mark(s,X-1);assert(placeLooseWater(s,X-1,Y,-remaining,false));assert(returnOceanWater(s,remaining));
 add(s,X,Y,14);
 // Reopen only the junction for testing the first decision after the
 // change in hydraulic head; the previous route is still legal.
 s.voxelFlow.front={[at(X)]:s.voxelFlow.tick+26};s.voxelFlow.slice=0;s.voxelFlow.cursor=0;
 return s;
}
const total=s=>Object.values(s.voxelWater).reduce((a,b)=>a+b,0);
{
 const s=fixture(true),saved=JSON.parse(JSON.stringify(s)),before=total(s);
 tick(s);tick(saved);
 assert.equal(mark(s,X-1),0,'even though it is lower, do not immediately retrace the actual arrival path');
 assert(mark(s,X+1)>0,'the open alternate outlet receives water');
 assert.equal(total(s),before);assert.deepEqual(s.voxelWater,saved.voxelWater,'save/reload retains recent direction and result');
 s.voxelFlow.front={[at(X)]:s.voxelFlow.tick+26};s.voxelFlow.slice=0;
 const expiry=s.voxelFlow.arrivals[at(X)][at(X-1)];
 s.voxelFlow.next=expiry+.3;
 tick(s);
 assert(mark(s,X-1)>0,'once arrival history expires, normal leveling resumes');
}
{
 const s=fixture(false),before=total(s);
 tick(s);
 assert(mark(s,X-1)>0,'water drains back when all alternative exits are blocked');
 assert.equal(mark(s,X+1),0);assert.equal(total(s),before);
}
{
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);enableSteadyWater(s);
 setRealmOptions(s,{voxelDynamics:1,tideStrength:0,hazards:0,worldEvents:0,weatherIntensity:0});
 // An overfull front of independent sources yields distinct bounded
 // cohorts, rather than letting the nearest visual region burst together.
 const sources=[];
 for(let i=0;i<22;i++){
  const x=42+i*4,y=51;
  for(let v=y-1;v<=y+1;v++)for(let u=x-1;u<=x+1;u++)bed(s,u,v,2.2);
  bed(s,x,y,.49);bed(s,x+1,y,.16);add(s,x,y,20);sources.push(at(x,y));
 }
 s.voxelFlow.front=Object.fromEntries(sources.map(key=>[key,26]));s.voxelFlow.cursor=0;
 const before=total(s),start=s.voxelFlow.next;
 const [first]=tick(s);
 assert(first.water>0&&first.water<=WATER_FLOW_SLICE_CAP);
 assert.equal(Object.keys(s.voxelFlow.processed).length,WATER_FLOW_SLICE_CAP);
 assert(Math.abs(s.voxelFlow.next-start-WATER_FLOW_SLICE)<1e-7);
 const [second]=tick(s);
 assert(second.water>0&&second.water<=WATER_FLOW_SLICE_CAP);
 assert(Object.keys(s.voxelFlow.processed).length>WATER_FLOW_SLICE_CAP);
 assert.equal(s.voxelFlow.tick,1,'both cohorts belong to the same round');
 assert.equal(total(s),before);
}
console.log('PASS: actual ingress memory blocks premature reversals, closed outlets still drain, reload/expiry work, staggered slices stay capped and conserve water');
