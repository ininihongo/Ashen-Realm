import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=f=>import(pathToFileURL(resolve(process.argv[2],f)));
const {createRealm,enableDirector,enableSteadyWater,takeSurfaceWater}=await load('sim.mjs');
const {enableOceanCycle,prepareRiverChunk}=await load('hydrology.mjs');
const {advanceLiquidWindow,noticeVoxelSources,placeLooseWater,wakeVoxel}=await load('voxels.mjs');
const {groundHeight,cellKey,terrain,riverShoulderWidth,waterUnitHeight,waterSurfaceLevel,waterHarvestInfo,setRealmOptions,drawOceanWater,VOXEL_HEIGHT}=await load('world.mjs');
const {waterRenderHead,smoothWaterOpacity}=await load('terrain3d.mjs');
const sum=o=>Object.values(o??{}).reduce((a,b)=>a+b,0);
const balance=s=>sum(s.voxelWater)+sum(s.waterFeeds)+sum(s.snowWater)+s.waterCycle.returned-s.waterCycle.taken;
const center=[57,-128],coast=[57,-130],shelf=[57,-131],pool=[0,0],low=[1,0],chunks=[[3,-9],[3,-8],[4,-9],[4,-8]];
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} !== ${b}`);
const bed=(s,[x,y])=>groundHeight(s,x+.5,y+.5),depth=(s,p)=>waterSurfaceLevel(s,...p)-bed(s,p);
const calm={wind:0,temperature:8,rain:0,snow:0,hail:0};
function fixture(fine){
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);s.localDialogue=true;
 enableSteadyWater(s,true,true,true,fine);
 assert(setRealmOptions(s,{voxelDynamics:1,tideStrength:0,hazards:0,weatherIntensity:0}).ok);
 for(const at of chunks)prepareRiverChunk(s,...at);
 return s;
}
const old=fixture(false),fresh=fixture(true),s=JSON.parse(JSON.stringify(old));
const ocean=(()=>{for(let y=-140;y<-112;y++)for(let x=40;x<78;x++)if(terrain(old,x,y)==='ocean')return [x,y]})();
assert(ocean);
assert(drawOceanWater(s,40));assert(placeLooseWater(s,...pool,40,false));close(depth(s,pool),2);
(s.tileEarth??={})[cellKey(...pool)]=2;
const ledger=structuredClone(s.waterCycle),stock=structuredClone(s.waterFeeds),cuts=structuredClone(s.riverBeds),ground=structuredClone(s.tileEarth),chart=structuredClone(s.riverChart);
const map=s.mapRevision,water=s.waterRevision;
assert(enableSteadyWater(s,true,true,true,true));assert(!enableSteadyWater(s,true,true,true,true));
assert.equal(s.mapRevision,map);assert.equal(s.waterRevision,water+1);
// Applying the new water density alone doesn't spend, refill, or alter terrain.
assert.deepEqual(s.riverChart,chart);assert.deepEqual(s.waterCycle,ledger);
assert.deepEqual(s.riverBeds,cuts);assert.deepEqual(s.tileEarth,ground);assert.deepEqual(s.waterFeeds,stock);
for(const pt of [center,coast]){assert.equal(bed(s,pt),bed(old,pt));close(depth(s,pt),depth(old,pt)/2);}
const opening=Object.keys(fresh.riverBeds).filter(key=>!old.riverBeds[key]&&terrain(fresh,...key.split(',').map(Number))==='river');
assert(opening.length>=15,'naturally widened reaches add real wet cells');
assert(opening.includes(cellKey(...shelf)));assert.equal(waterSurfaceLevel(old,...shelf),null);
const [edit,road,lock,dry]=opening.filter(k=>k!==cellKey(...shelf));
s.tileEarth[edit]=3;s.roads[road]=1;s.nodes[lock]={kind:'clear'};s.waterFeeds[dry]=0;
const protectedBeds=new Map([edit,road,lock,dry].map(k=>[k,bed(s,k.split(',').map(Number))]));
for(const at of chunks)prepareRiverChunk(s,...at);
for(const at of chunks)assert(!prepareRiverChunk(s,...at),'survey is idempotent');
assert.equal(s.riverChart['3,-8'],5);
for(const [id,h] of protectedBeds){assert(!s.riverBeds[id]);close(bed(s,id.split(',').map(Number)),h);}
for(const pt of [center,coast]){
 const key=cellKey(...pt);
 assert.equal(s.waterFeeds[key],old.waterFeeds[key],'existing channel stock is not refilled');
 close(depth(s,pt),depth(old,pt)/2);close(depth(fresh,pt),depth(old,pt)/2);
 close(waterRenderHead(s,...pt)-bed(s,pt),depth(s,pt));
 assert(smoothWaterOpacity(depth(s,pt))>0,'shallow water still visible');
}
assert(s.waterCycle.taken>ledger.taken,'new banks draw only from the finite reservoir');
assert.equal(balance(s),0);
assert(Math.abs(waterSurfaceLevel(s,...shelf)-waterSurfaceLevel(s,...coast))<.08,'new shelf and channel share a graded top');
assert(waterSurfaceLevel(s,...center)<waterSurfaceLevel(old,...center),'the re-graded channel also sits lower in terrain');
close(depth(s,center),.8);close(depth(s,coast),.075);
assert.equal(waterSurfaceLevel(s,...ocean),waterSurfaceLevel(old,...ocean),'tidal sea level is unchanged');
assert.equal(VOXEL_HEIGHT,.1);assert.equal(waterUnitHeight(s),.025);
assert.deepEqual(waterHarvestInfo(s,...pool),{type:'pool',draws:40,amount:4,drawSize:.1});
close(depth(s,pool),1);assert(takeSurfaceWater(s,...pool));close(depth(s,pool),.975);
const saved=JSON.parse(JSON.stringify(s));assert(!enableSteadyWater(saved,true,true,true,true));close(depth(saved,pool),.975);
(saved.tileEarth??={})[cellKey(...low)]=-4;
wakeVoxel(saved,...pool);
const before=balance(saved);
for(let i=0;i<55;i++){const now=saved.time;saved.time+=.2;noticeVoxelSources(saved,[]);advanceLiquidWindow(saved,now,[],()=>calm);}
assert(saved.voxelWater[cellKey(...low)]>0,'finite stock still moves into a lower nearby basin');
assert(balance(saved)===before);assert(saved.waterWaves.tick>=120);
console.log('PASS 080: half-height river and pool columns, wider natural channels, protected edits and roads, finite water and consistent tides, persisted migration and moving water.');
