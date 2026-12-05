import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=f=>import(pathToFileURL(resolve(process.argv[2],f)));
const {createRealm,enableDirector,enableSteadyWater,takeSurfaceWater}=await load('sim.mjs');
const {enableOceanCycle,prepareRiverChunk,advanceOceanCycle}=await load('hydrology.mjs');
const {advanceLiquidWindow,noticeVoxelSources,placeLooseWater,wakeVoxel}=await load('voxels.mjs');
const {groundHeight,cellKey,chunkAt,terrain,waterUnitHeight,waterSurfaceLevel,waterHarvestInfo,setRealmOptions,drawOceanWater,returnOceanWater,VOXEL_HEIGHT}=await load('world.mjs');
const sum=row=>Object.values(row??{}).reduce((a,b)=>a+b,0);
const balance=s=>sum(s.voxelWater)+sum(s.waterFeeds)+sum(s.snowWater)+s.waterCycle.returned-s.waterCycle.taken;
const bed=(s,[x,y])=>groundHeight(s,x+.5,y+.5),head=(s,p)=>waterSurfaceLevel(s,...p);
const depth=(s,p)=>head(s,p)-bed(s,p),mark=p=>cellKey(...p),eq=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} should equal ${b}`);
const center=[57,-128],coast=[57,-130],bank=[57,-131],mouth=[58,-127],narrow=[42,-137],chunks=[[3,-9],[3,-8],[4,-9],[4,-8]];
const calm={wind:0,temperature:8,rain:0,snow:0,hail:0};
const revised=p=>mark(chunkAt(p[0]+.5,p[1]+.5));
function fixture(version){
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);s.localDialogue=true;
 enableSteadyWater(s,true,version>=1,version>=2);
 assert(setRealmOptions(s,{voxelDynamics:1,tideStrength:0,hazards:0,weatherIntensity:0}).ok);
 return s;
}
function survey(s){for(const [x,y] of chunks)prepareRiverChunk(s,x,y);}
function liquid(s,count){for(let i=0;i<count;i++){const t=s.time;s.time+=.2;noticeVoxelSources(s,[]);advanceLiquidWindow(s,t,[],()=>calm);}}
const fresh=fixture(2),old=fixture(1);
const natural=bed(fresh,center);
survey(fresh);survey(old);
assert.equal(VOXEL_HEIGHT,.1,'solid digging still lowers the terrain a tenth');
assert.equal(waterUnitHeight(fresh),.05);assert.equal(waterUnitHeight(old),.1);
eq(depth(old,center),3.2);eq(depth(fresh,center),depth(old,center)*.5);
eq(depth(fresh,coast),.15);assert(terrain(fresh,...mouth)==='sand'&&depth(fresh,mouth)>.14);
assert(bed(fresh,center)<natural-1.45&&bed(fresh,center)>bed(old,center)+1.5,'real bed moved upward; the water cap did not');
assert(Math.abs(head(fresh,center)-head(fresh,coast))<.05,'one hydraulic surface across the shallows');
 assert(Math.abs(head(fresh,center)-head(fresh,mouth))<Math.abs(head(old,center)-head(old,mouth)),'tidal shoulder still connects without a higher lip');
assert(head(fresh,coast)<=bed(fresh,bank)-.025,'new shoreline sits visibly below adjacent dry land');
const profile=[center,[57,-129],coast,bank];
const steps=s=>profile.slice(1).map((p,i)=>Math.abs(bed(s,p)-bed(s,profile[i])));
assert(Math.max(...steps(fresh))<Math.max(...steps(old))*.60,'less-jagged cross-section rather than adjusted transparency');
prepareRiverChunk(fresh,...chunkAt(...narrow));eq(depth(fresh,narrow),1.6);
const hold=depth(fresh,center);
liquid(fresh,60);assert(fresh.waterWaves.tick>=132);assert(depth(fresh,center)>=hold-.05);
assert.equal(balance(fresh),0);
{
 const p=[0,0];assert(!head(fresh,p));
 assert(drawOceanWater(fresh,20));assert(placeLooseWater(fresh,...p,20,false));
 eq(depth(fresh,p),1);
 assert.deepEqual(waterHarvestInfo(fresh,...p),{type:'pool',draws:20,amount:2,drawSize:.1});
 assert(takeSurfaceWater(fresh,...p));eq(depth(fresh,p),.95);
 assert.equal(fresh.voxelWater[mark(p)],19,'same one real stored unit is harvested');
}
{
 const saved=fixture(1);survey(saved);
 const edited=[56,-128],drained=[55,-128],road=[54,-128],building=[58,-128],wall=[59,-128],partial=[57,-129];
 saved.tileEarth={[mark(edited)]:3};
 saved.roads={[mark(road)]:1};
 saved.roadLines={[mark(road)]:{legacy:false,lines:[[.2,0,.8,1]]}};
 saved.buildings.test={id:'test',type:'shed',hp:100,x:building[0]+.5,y:building[1]+.5,radius:.36};
 saved.movedWalls=true;saved.mapRevision++;
 saved.walls.test={id:'test',shifted:true,a:{x:wall[0],y:wall[1]+.5},b:{x:wall[0]+1,y:wall[1]+.5}};
 for(const p of [partial,drained]){const k=mark(p),n=p===partial?3:saved.waterFeeds[k];assert(returnOceanWater(saved,n));saved.waterFeeds[k]-=n;}
 const p=saved.players[2];p.x=center[0]+.5;p.y=center[1]+.5;
 const migrated=JSON.parse(JSON.stringify(saved)),ledger=migrated.waterCycle.taken;
 assert(enableSteadyWater(migrated,true,true,true));assert(!enableSteadyWater(migrated,true,true,true));assert(!enableSteadyWater(migrated,true,true));
 for(let i=0;i<12;i++){migrated.time+=.64;advanceOceanCycle(migrated,[2],calm);}
 assert.equal(migrated.deepRiverVersion,2);assert.equal(migrated.riverChart[revised(center)],4);
 eq(depth(migrated,center),1.6);
 assert(head(saved,center)-head(migrated,center)>=.049&&head(saved,center)-head(migrated,center)<=.076,'regraded surface sits lower as well as being shallower');
 for(const p of [edited,drained,road,building,wall])eq(bed(migrated,p),bed(saved,p));
 assert.equal(migrated.waterFeeds[mark(partial)],saved.waterFeeds[mark(partial)]);
 assert.equal(migrated.waterFeeds[mark(drained)],0);
 assert.equal(migrated.waterCycle.taken,ledger,'migrating 077 preserves all stock without new debit');
 assert.equal(balance(migrated),0);
 const reloaded=JSON.parse(JSON.stringify(migrated));survey(reloaded);
 assert.equal(reloaded.waterCycle.taken,ledger);eq(depth(reloaded,center),1.6);
}
for(const revision of [1,2]){
 const s=fixture(0);
 s.riverChart=Object.fromEntries(chunks.map(q=>[mark(q),revision]));
 assert(drawOceanWater(s,6));assert(placeLooseWater(s,...center,6,false));
 enableSteadyWater(s,true,true,true);survey(s);
 assert.equal(s.riverChart[revised(center)],4);eq(depth(s,center),1.6);
 assert.equal(balance(s),0);
}
for(const instant of [false,true])for(const dam of [false,true]){
 const s=fixture(2);survey(s);
 const pool=[57,-129],out=[57,-130],[x,y]=pool;
 for(let v=-131;v<=-126;v++)for(let u=55;u<=59;u++){
  const k=mark([u,v]);if(k===mark(center))continue;
  const stored=(s.waterFeeds[k]??0)+(s.voxelWater[k]??0);
  if(stored)assert(returnOceanWater(s,stored));
  if(s.waterFeeds[k]!==undefined)s.waterFeeds[k]=0;delete s.voxelWater[k];
  const h=k===mark(pool)?-.55:k===mark(out)?-.80:1.2;
  (s.tileEarth??={})[k]=Math.round((h-bed(s,[u,v]))*10);
 }
 if(dam){
  s.movedWalls=true;s.mapRevision++;
  for(const [i,[a,b]] of [[{x,y},{x:x+1,y}],[{x:x+1,y},{x:x+1,y:y+1}],[{x:x+1,y:y+1},{x,y:y+1}],[{x,y:y+1},{x,y}]].entries())s.walls['dam'+i]={id:'dam'+i,shifted:true,a,b};
 }
 assert(drawOceanWater(s,20));assert(placeLooseWater(s,...center,20,instant));
 if(!instant){wakeVoxel(s,...center);liquid(s,36);}
 assert.equal((s.voxelWater[mark(pool)]??0)>0,!dam,`${instant?'instant':'regular'} transfer shouldn't cross a closed dam`);
 assert.equal(balance(s),0);
}
console.log('PASS: actual 3.2→1.6 riverbed with graded 0.15 shoreline, narrow waters, twenty packets per block, unchanged harvest amount, migrated legacy surveys and save conservation, dam-safe regular and immediate flow, 2× cadence');
