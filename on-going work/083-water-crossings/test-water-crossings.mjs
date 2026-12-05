import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const dir=process.argv[2];
const load=(filename)=>import(pathToFileURL(resolve(dir,filename)));
const {createRealm,enableDirector,enableRetribution,enableSteadyWater,walk}=await load('sim.mjs');
const {groundHeight,roadSurfaceHeight,npcBridgeStep,addRoadLink,cellKey,setRealmOptions,drawOceanWater}=await load('world.mjs');
const {enableOceanCycle,prepareRiverChunk}=await load('hydrology.mjs');
const {tickVoxelTerrain,placeLooseWater,wakeVoxel}=await load('voxels.mjs');
const {smoothWaterRGB,smoothWaterOpacity,reliefHeight}=await load('terrain3d.mjs');
const {realmVisualHeight}=await load('render3d.mjs');
function make(){
 const s=createRealm(123,3);enableDirector(s);s.localDialogue=true;enableRetribution(s);enableOceanCycle(s);
 enableSteadyWater(s,true,true,true,true,true);
 setRealmOptions(s,{voxelDynamics:1,tideStrength:0,hazards:0,weatherIntensity:0});
 return s;
}
function grade(s,x,y,z){
 const k=cellKey(x,y);
 (s.tileEarth??={})[k]=10*(z-groundHeight(s,x+.5,y+.5));
 s.nodes[k]={kind:'clear'};
}
function bridge(s,x,y,clearance){
 const k=cellKey(x,y);s.roads[k]='wood';s.roadTypes[k]='home';(s.roadBridges??={})[k]=clearance;s.mapRevision++;
}
{
 const s=make();
 for(let y=-3;y<=3;y++)for(let x=-4;x<=4;x++)grade(s,x,y,-.5);
 bridge(s,0,0,2);
 const p={x:.5,y:-1.5},to={x:.5,y:2.2};
 let under=false;
 for(let i=0;i<80;i++){
  const before={...p};walk(s,p,to,.06,3);s.time+=.06;
  assert(Math.hypot(p.x-before.x,p.y-before.y)<.3,'NPC moves, not teleports');
  if(p.bridgeUnder){
   under=true;
   assert(roadSurfaceHeight(s,p.x,p.y)>groundHeight(s,p.x,p.y)+1);
   assert.equal(realmVisualHeight(s,p),reliefHeight(s,p.x,p.y));
  }
 }
 assert(under,'NPC entered the lower passage');
 assert(p.y>2&&!p.bridgeUnder,'NPC exited on the same lower route');
 assert.equal(npcBridgeStep(s,.5,.5,.5,.98,false),-1,'actor on deck cannot switch to ground from the edge');
}
{
 const s=make();
 // A downhill channel runs along y. Banks block sideways outlets.
 for(let y=-4;y<=4;y++)for(let x=-3;x<=3;x++)grade(s,x,y,x===0?-.1*y:.4);
 bridge(s,0,0,2.5);
 const units=64,deck=roadSurfaceHeight(s,.5,.5);
 assert(drawOceanWater(s,units));assert(placeLooseWater(s,0,-1,units,false));
 wakeVoxel(s,0,-1);
 const ms=()=>Object.values(s.voxelWater).reduce((a,b)=>a+b,0);
 for(let i=0;i<95;i++){s.time=s.voxelFlow.next;tickVoxelTerrain(s);}
 assert((s.voxelWater['0,0']??0)+(s.voxelWater['0,1']??0)>0,'water crossed the bridge without changing the elevation of the deck');
 assert((s.voxelWater['0,1']??0)+(s.voxelWater['0,2']??0)>0,'water continued downstream beyond the deck');
 assert.equal(roadSurfaceHeight(s,.5,.5),deck);
 assert.equal(ms()+s.waterCycle.returned,units,'spreading conserves finite volume');
}
{
 const s=make();bridge(s,57,-128,1.4);
 const deck=roadSurfaceHeight(s,57.5,-127.5);
 prepareRiverChunk(s,3,-8);
 assert(s.waterFeeds['57,-128']>=25,'first survey continues a natural river under an existing bridge');
 assert(Math.abs(roadSurfaceHeight(s,57.5,-127.5)-deck)<1e-8,'survey does not move the deck');
}
{
 const s=make();
 for(let x=-4;x<=4;x++)for(let y=-4;y<=4;y++)grade(s,x,y,.5);
 assert(drawOceanWater(s,64));assert(placeLooseWater(s,0,0,64,false));wakeVoxel(s,0,0);
 for(let i=0;i<3;i++){s.time=s.voxelFlow.next;tickVoxelTerrain(s);}
 assert.equal(s.voxelWater['0,0'],48,'first wet slice shares 16 packets, up from 8 in 082');
}
assert(smoothWaterOpacity(.1)>.1&&smoothWaterOpacity(.1)<.2,'shallow water is mostly transparent');
assert(smoothWaterRGB(2.21)[1]<33,'a 2.2-unit column is visibly darker');
for(const depth of [5,5.1,10]){
 assert.deepEqual(smoothWaterRGB(depth),[3,15,49]);assert.equal(smoothWaterOpacity(depth),1);
}
console.log('PASS faster conservative spreading, separate foot/deck routes, river survey and depth-based water color.');
