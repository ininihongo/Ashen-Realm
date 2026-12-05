import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=f=>import(pathToFileURL(resolve(process.argv[2],f)));
const {createRealm,enableDirector,enableSteadyWater,takeSurfaceWater}=await load('sim.mjs');
const {enableOceanCycle,prepareRiverChunk,advanceOceanCycle}=await load('hydrology.mjs');
const {advanceLiquidWindow,placeLooseWater,WATER_FLOW_SLICE}=await load('voxels.mjs');
const {groundHeight,cellKey,chunkAt,terrain,waterSurfaceLevel,setRealmOptions,drawOceanWater,wallRun,marineWaterAt}=await load('world.mjs');
const {waterRenderHead,waterDiamond,tileElevation}=await load('terrain3d.mjs');

const source=[57,-127],reach=[58,-127],protectedKey=cellKey(59,-127);
const chunks=[[3,-9],[3,-8],[4,-9],[4,-8]];
const quiet=()=>({wind:0,temperature:4,rain:0,snow:0,hail:0});
const sum=o=>Object.values(o??{}).reduce((a,b)=>a+b,0);
const balance=s=>sum(s.voxelWater)+sum(s.waterFeeds)+sum(s.snowWater)+s.waterCycle.returned-s.waterCycle.taken;
function fixture(){
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);enableSteadyWater(s,true);s.localDialogue=true;
 setRealmOptions(s,{voxelDynamics:1,tideStrength:0,hazards:0,weatherIntensity:0});
 s.riverChart=Object.fromEntries(chunks.map(([x,y])=>[cellKey(x,y),1]));
 assert.equal(terrain(s,...source),'river');
 assert.equal(terrain(s,...reach),'sand');assert(!marineWaterAt(s,...reach));
 assert(drawOceanWater(s,7));assert(placeLooseWater(s,...source,7,false));assert.equal(balance(s),0);
 return s;
}
function connected(s){
 const queue=[source],seen=new Set([cellKey(...source)]);
 for(let i=0;i<queue.length;i++){
  const [x,y]=queue[i];if(marineWaterAt(s,x,y))return true;
  if(Math.abs(x-source[0])+Math.abs(y-source[1])>12)continue;
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
   const a=x+dx,b=y+dy,id=cellKey(a,b);
   if(!seen.has(id)&&waterSurfaceLevel(s,a,b)!==null){seen.add(id);queue.push([a,b]);}
  }
 }
 return false;
}
function tick(s,elapsed){
 const end=s.time+elapsed;
 while(s.time<end-1e-8){
  const begin=s.time;s.time=Math.min(end,begin+.2);advanceLiquidWindow(s,begin,[],quiet);
 }
}
{
 const s=JSON.parse(JSON.stringify(fixture())),p=s.players[2];
 p.x=source[0]+.5;p.y=source[1]+.5;
 assert(!connected(s),'in the old one-time survey, a river with missing mobile packets disconnects from its sea');
 for(const [x,y] of chunks)prepareRiverChunk(s,x,y);
 assert(connected(s),'upgraded old chart contains a real wet path into the ocean');
 assert.equal(balance(s),0);
 const bed=groundHeight(s,reach[0]+.5,reach[1]+.5);
 assert(waterSurfaceLevel(s,...reach)>bed&&waterRenderHead(s,...reach)>tileElevation(s,...reach));
 assert(waterDiamond(s,...reach),'3D has the actual new wet surface');
 assert.equal(s.riverChart[cellKey(...chunkAt(...reach))],2);
 const mark=s.waterCycle.taken,units=s.voxelWater[cellKey(...source)],start=s.time;
 assert.equal(s.waterFlowPace,2);assert(s.voxelFlow.next-start<=WATER_FLOW_SLICE/2+1e-8);
 tick(s,9);
 assert.equal(balance(s),0);assert(connected(s),'after physical movement subsides the finite shallows keep the connection');
 assert(s.voxelFlow.tick>=40,'retaining the shallow channel does not slow the existing faster clock');
 assert((s.voxelWater[cellKey(...source)]??0)<units,'surplus still flows out of the original river tile');
 const r=JSON.parse(JSON.stringify(s));
 assert.equal(prepareRiverChunk(r,...chunkAt(...reach)),false);
 assert.equal(r.waterCycle.taken,mark,'re-reading an already surveyed save never draws sea water again');
 const before=r.waterFeeds[cellKey(...reach)];
 for(let i=0;i<before;i++)assert(takeSurfaceWater(r,...reach),'the shallow bed contains real collectible water');
 assert.equal(r.waterFeeds[cellKey(...reach)],0);
 assert.equal(prepareRiverChunk(r,...chunkAt(...reach)),false);
 assert.equal(r.waterFeeds[cellKey(...reach)],0,'deliberate draining is not automatically undone');
}
{
 const s=fixture(),[x,y]=reach;
 s.tileEarth={[protectedKey]:5};
 for(const [a,b] of [[{x,y},{x:x+1,y}],[{x:x+1,y},{x:x+1,y:y+1}],[{x:x+1,y:y+1},{x,y:y+1}],[{x,y:y+1},{x,y}]]){
  for(const w of wallRun(a,b))s.walls[w.id]=w;
 }
 for(const [x,y] of chunks)prepareRiverChunk(s,x,y);
 assert.equal(s.waterFeeds[cellKey(...reach)],undefined,'closed dam edges do not receive stocked mouth water');
 assert.equal(s.waterFeeds[protectedKey],undefined,'player-raised beds are not submerged by revising an old chart');
 assert.equal(balance(s),0);
}
{
 const s=fixture(),p=s.players[2];p.x=source[0]+.5;p.y=source[1]+.5;
 for(let i=0;i<6;i++){s.time+=.65;advanceOceanCycle(s,[2],quiet());}
 assert(connected(s),'normal realm background survey upgrades old saved charts without moving the player');
 assert.equal(balance(s),0);
}
console.log('PASS: old charts repair an actual dry river-to-ocean gap; shallow channel stays wet with finite stock, surplus moves, intentional drains and dams respected, 2× cadence retained');
