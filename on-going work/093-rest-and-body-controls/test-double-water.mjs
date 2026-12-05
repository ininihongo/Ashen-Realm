import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=f=>import(pathToFileURL(resolve(process.argv[2],f)));
const {createRealm,enableDirector,enableSteadyWater,takeSurfaceWater}=await load('sim.mjs');
const {enableOceanCycle,enableFullerWater,enableDoubledWater,prepareRiverChunk}=await load('hydrology.mjs');
const {placeLooseWater}=await load('voxels.mjs');
const {groundHeight,terrain,waterUnitHeight,waterSurfaceLevel,waterHarvestInfo,waterAt,setRealmOptions,drawOceanWater,oceanWaterAvailable,returnOceanWater}=await load('world.mjs');
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const area=[[3,-9],[3,-8],[4,-9],[4,-8]],survey=s=>{for(const at of area)prepareRiverChunk(s,...at);};
const bed=(s,[x,y])=>groundHeight(s,x+.5,y+.5),surface=(s,p)=>waterSurfaceLevel(s,...p),depth=(s,p)=>surface(s,p)-bed(s,p);
const sum=s=>Object.values(s??{}).reduce((a,b)=>a+b,0);
const mass=s=>sum(s.voxelWater)+sum(s.waterFeeds)+sum(s.snowWater)+s.waterCycle.returned-s.waterCycle.taken;
function make(){
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);s.localDialogue=true;
 enableSteadyWater(s,true,true,true,true,true);
 assert(setRealmOptions(s,{voxelDynamics:1,tideStrength:0,hazards:0,weatherIntensity:0}).ok);
 return s;
}

const old=make(),fresh=make();assert(enableFullerWater(old));assert(enableFullerWater(fresh));assert(enableDoubledWater(fresh));
survey(old);survey(fresh);
assert.deepEqual(Object.keys(old.waterFeeds).sort(),Object.keys(fresh.waterFeeds).sort());
assert(sum(old.waterFeeds)>100);
assert.equal(sum(fresh.waterFeeds),2*sum(old.waterFeeds));
assert.equal(mass(fresh),mass(old));
assert.equal(waterUnitHeight(old),waterUnitHeight(fresh));
for(const k of Object.keys(old.waterFeeds)){
 const p=k.split(',').map(Number);
 assert.equal(fresh.waterFeeds[k],2*old.waterFeeds[k]);
 assert.equal(waterAt(fresh,...p),2*waterAt(old,...p));
 if(terrain(old,...p)!=="sand")close(depth(fresh,p),2*depth(old,p));
 close(surface(fresh,p),surface(old,p));
}
const ocean=[-1594,-2000],shore=[-1986,-2000];
assert.equal(terrain(fresh,...ocean),'ocean');
close(depth(fresh,ocean),depth(old,ocean)*2);
close(bed(fresh,shore),bed(old,shore));close(surface(fresh,shore),surface(old,shore));
const grown=structuredClone(old),cart=[0,0],still=[1,0],debit=grown.waterCycle.taken;
assert(drawOceanWater(grown,141));assert(placeLooseWater(grown,...cart,100,false));assert(placeLooseWater(grown,...still,41,false));
const altered='56,-128',dried='58,-127',key='57,-128';
grown.tileEarth={[altered]:2};
const priorBed=grown.riverBeds[altered];
assert(returnOceanWater(grown,grown.waterFeeds[dried]));grown.waterFeeds[dried]=0;
const stock=structuredClone(grown.waterFeeds),balance=mass(grown),priorDepth=depth(grown,key.split(',').map(Number));
assert(enableDoubledWater(grown));assert.equal(grown.voxelWater[cart.join(',')],200);
assert.equal(grown.voxelWater[still.join(',')],82);assert.equal(grown.waterFeeds[dried],0);
assert.equal(grown.riverBeds[altered],priorBed);
close(depth(grown,key.split(',').map(Number)),priorDepth*2);
assert.equal(mass(grown),balance);
for(const [k,n] of Object.entries(stock))assert.equal(grown.waterFeeds[k],2*n,k);
assert(!placeLooseWater(grown,...cart,1,false));assert(placeLooseWater(grown,...cart,-1,false));assert(placeLooseWater(grown,...cart,1,false));
const loaded=JSON.parse(JSON.stringify(grown));assert(!enableDoubledWater(loaded));survey(loaded);
assert.equal(loaded.waterCycle.taken,grown.waterCycle.taken);
assert.deepEqual(loaded.waterFeeds,grown.waterFeeds);
assert.deepEqual(loaded.voxelWater,grown.voxelWater);
const m=mass(loaded);assert(takeSurfaceWater(loaded,...key.split(',').map(Number)));assert.equal(mass(loaded),m-1);
console.log('PASS: 2× fresh river, ocean and ponds; 2× saved finite stock once; natural banks, engineered terrain, dried tiles and bucket draw preserved; conservative reservoir debit.');
