import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=f=>import(pathToFileURL(resolve(process.argv[2],f)));
const {createRealm,enableDirector,enableSteadyWater,takeSurfaceWater}=await load('sim.mjs');
const {enableOceanCycle,prepareRiverChunk,advanceOceanCycle}=await load('hydrology.mjs');
const {advanceLiquidWindow,noticeVoxelSources,placeLooseWater,wakeVoxel}=await load('voxels.mjs');
const {groundHeight,cellKey,chunkAt,terrain,waterSurfaceLevel,setRealmOptions,drawOceanWater,returnOceanWater,wallRun,marineWaterAt,riverCrossSection}=await load('world.mjs');
const sum=row=>Object.values(row??{}).reduce((a,b)=>a+b,0);
const conservation=s=>sum(s.voxelWater)+sum(s.waterFeeds)+sum(s.snowWater)+s.waterCycle.returned-s.waterCycle.taken;
const bed=(s,[x,y])=>groundHeight(s,x+.5,y+.5),head=(s,p)=>waterSurfaceLevel(s,...p);
const depth=(s,p)=>head(s,p)-bed(s,p);
const core=[57,-128],shore=[57,-130],mouth=[58,-127],chunks=[[3,-9],[3,-8],[4,-9],[4,-8]];
const calm=()=>({wind:0,temperature:4,rain:0,snow:0,hail:0});
const id=cellKey(...core),mark=p=>cellKey(...p);
function fixture(fastDepth=false){
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);s.localDialogue=true;enableSteadyWater(s,true,fastDepth);
 assert(setRealmOptions(s,{voxelDynamics:1,tideStrength:0,hazards:0,weatherIntensity:0}).ok);
 return s;
}
function build(s){
 for(const [x,y] of chunks)prepareRiverChunk(s,x,y);
}
function step(s,n){
 for(let i=0;i<n;i++){const start=s.time;s.time+=.2;noticeVoxelSources(s,[]);advanceLiquidWindow(s,start,[],calm);}
}
{
 const s=fixture(true),original=bed(s,core);
 assert.equal(terrain(s,...core),'river');assert(terrain(s,...mouth)==='sand');
 assert(riverCrossSection(s,...core).centre);
 build(s);
 assert(depth(s,core)>=3,'natural river center begins at least three actual units deep');
 assert(bed(s,core)<original-2.7,'the terrain was excavated rather than the surface being raised');
 assert(depth(s,shore)>=.29&&depth(s,shore)<=.4,'the actual river edge starts with a three-tenth film');
 assert(Math.abs(head(s,core)-head(s,shore))<=.1,'the shallow and deep columns have one graded surface');
 assert(depth(s,mouth)>=.29&&depth(s,mouth)<=.45,'the sand reach remains shallow at the sea');
 assert.equal(s.riverChart[cellKey(...chunkAt(...core))],3);
 assert.equal(conservation(s),0);
 assert.equal(s.waterFlowPace,2);
 const oldTime=s.time;step(s,60);
 assert(s.waterWaves.tick>=132&&s.time>=oldTime+11.999,'faster wave cadence continues');
 assert(depth(s,core)>=2.9,'without a genuinely lower outlet the deep bed does not bleed away sideways');
 assert(Math.abs(head(s,core)-head(s,shore))<=.13);
 assert.equal(conservation(s),0);
}
for(const revision of [1,2]){
 const s=fixture();s.riverChart=Object.fromEntries(chunks.map(([x,y])=>[cellKey(x,y),revision]));
 assert(drawOceanWater(s,4));assert(placeLooseWater(s,...core,4,false));const oldHeight=bed(s,core);
 const edited=[55,-128],drained=[56,-128],road=[54,-128],building=[58,-128],wall=[61,-129];
 s.tileEarth={[mark(edited)]:3};
 s.waterFeeds[mark(drained)]=0;
 s.roads={[mark(road)]:1};
 s.buildings.test={id:'test',type:'shed',hp:100,x:building[0]+.5,y:building[1]+.5,radius:.36};
 for(const w of wallRun({x:wall[0],y:wall[1]},{x:wall[0]+1,y:wall[1]}))s.walls[w.id]=w;
 const p=s.players[2];p.x=core[0]+.5;p.y=core[1]+.5;
 const upgraded=JSON.parse(JSON.stringify(s));
 assert(enableSteadyWater(upgraded,true,true));assert(!enableSteadyWater(upgraded,true,true));
 for(let i=0;i<8;i++){upgraded.time+=.64;advanceOceanCycle(upgraded,[2],calm());}
 assert.equal(upgraded.riverChart[cellKey(...chunkAt(...core))],3);
 assert(bed(upgraded,core)<oldHeight-2.7);
 assert(depth(upgraded,core)>=3);
 for(const target of [edited,drained,road,building,wall])assert.equal(bed(upgraded,target),bed(s,target),'override or construction height was preserved at '+mark(target));
 assert.equal(upgraded.waterFeeds[mark(drained)],0);
 assert.equal(conservation(upgraded),0);
 const oceanBefore=upgraded.waterCycle.taken,save=JSON.parse(JSON.stringify(upgraded));
 build(save);assert.equal(save.waterCycle.taken,oceanBefore,'reloading the upgraded chunk never debits it twice');
 assert(takeSurfaceWater(save,...core));
 assert.equal(conservation(save),-1,'one packet leaves the watershed even if other tiles level the intake');
 const afterDraw=depth(save,core);
 build(save);
 assert.equal(conservation(save),-1,'survey never creates replacement stock');
 assert.equal(depth(save,core),afterDraw,'a repeat survey does not change the intake surface');
}
for(const blocked of [false,true]){
 const s=fixture(true);build(s);
 const sink=[57,-129], [x,y]=sink;
 s.tileEarth??={};
 // Create a genuinely lower local free surface, not just a deeper bed
 // already full to the same height.
 s.tileEarth[mark(sink)]=-13;
 if(blocked){
  s.movedWalls=true;s.mapRevision++;
  for(const [i,[a,b]] of [[{x,y},{x:x+1,y}],[{x:x+1,y},{x:x+1,y:y+1}],[{x:x+1,y:y+1},{x,y:y+1}],[{x,y:y+1},{x,y}]].entries())s.walls['dam'+i]={id:'dam'+i,shifted:true,a,b};
 }
 for(const row of [core,sink])wakeVoxel(s,...row);
 const from=s.waterFeeds[id],target=s.voxelWater[mark(sink)]??0;
 step(s,36);
 if(blocked)assert.equal(s.voxelWater[mark(sink)]??0,target,'a closed barrier prevents transfer into the lower pool');
 else{
  assert((s.voxelWater[mark(sink)]??0)>target,'surplus enters a lower reachable free surface');
  assert(s.waterFeeds[id]<from,'the lower pool receives an actual debit from upstream');
 }
 assert.equal(conservation(s),0);
}
{
 const s=fixture(true),narrow=[42,-137];
 assert.equal(terrain(s,...narrow),'river');
 assert.notEqual(terrain(s,41,-137),'river');assert.notEqual(terrain(s,43,-137),'river');
 assert.equal(terrain(s,42,-136),'river');
 prepareRiverChunk(s,...chunkAt(...narrow));
 assert(depth(s,narrow)>=3,'the nearest cell is deep even in a one-tile-wide channel');
}
for(const blocked of [false,true]){
 const s=fixture(true);build(s);
 const sink=[57,-129],tail=[57,-130],[x,y]=sink;
 for(let v=-131;v<=-126;v++)for(let u=55;u<=59;u++){
  const k=cellKey(u,v);if(k===id)continue;
  const units=(s.waterFeeds[k]??0)+(s.voxelWater[k]??0);
  if(units)assert(returnOceanWater(s,units));
  if(s.waterFeeds[k]!==undefined)s.waterFeeds[k]=0;
  if(s.voxelWater[k]!==undefined)delete s.voxelWater[k];
  const h=(k===mark(sink)?-.85:k===mark(tail)?-1.10:1.85);
  (s.tileEarth??={})[k]=Math.round((h-bed(s,[u,v]))*10);
 }
 if(blocked){
  s.movedWalls=true;s.mapRevision++;
  s.walls.dam={id:'dam',shifted:true,a:{x:x-1,y:y+1},b:{x:x+2,y:y+1}};
 }
 const before=s.time,old=s.waterSpillRevision??0;
 assert(drawOceanWater(s,12));assert(placeLooseWater(s,...core,12,true));
 assert.equal(s.time,before,'the immediate spill did not need a solver tick');
 if(blocked){
  assert.equal(s.voxelWater[mark(sink)]??0,0,'the fast overflow path respects the actual dam');
  assert.equal(s.waterSpillRevision??0,old);
 }else{
  assert((s.voxelWater[mark(sink)]??0)>0,'an open spill edge fills instantly from the deep column');
  assert((s.waterSpillRevision??0)>old);
 }
 assert.equal(conservation(s),0);
}
console.log('PASS: actual generated 3+ river depth and .3 shore, level tops, old charts 1/2 migration, finite ledger, 2× wave cadence, narrow reach, ordinary and fast overflow respect dams, construction and intentional draining preserved');
