import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=f=>import(pathToFileURL(resolve(process.argv[2],f)));
const {createRealm,enableDirector,enableRetribution,enableSteadyWater,applyRealm,advanceRealm,takeSurfaceWater}=await load('sim.mjs');
const {enableOceanCycle,prepareRiverChunk}=await load('hydrology.mjs');
const {cellKey,chunkAt,terrain,groundHeight,waterAt,waterUnitHeight,waterSurfaceLevel,setRealmOptions}=await load('world.mjs');
const sum=o=>Object.values(o??{}).reduce((a,b)=>a+b,0);
const stock=s=>sum(s.waterFeeds)+sum(s.voxelWater);
const k='57,-128',x=57,y=-128;
function realm(){
 const s=createRealm(123,3);enableDirector(s,{combat:true});enableOceanCycle(s);s.localDialogue=true;
 enableRetribution(s);enableSteadyWater(s,true,true,true,true,true);
 for(const name of ['nextCampSeed','nextPioneers','nextEvent','nextWildSurvey','nextEvolution','lastSurvey'])s.director[name]=1e6;
 s.time=60;s.nodes={};s.voxelWater={};s.foes={};
 assert(setRealmOptions(s,{voxelDynamics:1,tideStrength:0,hunger:0,thirst:0,hazards:0,worldEvents:0,weatherIntensity:0,townGrowth:0}).ok);
 for(const at of [[3,-9],[3,-8],[4,-9],[4,-8]])prepareRiverChunk(s,...at);
 assert(s.riverBeds[k]&&waterAt(s,x,y)>3);
 // Hold the ordinary front so this test measures the draw response,
 // rather than getting lucky with a scheduled river update.
 s.voxelFlow.next=1e6;
 return s;
}
function bucket(s){
 const p=s.players[2];
 Object.assign(p,{x:x+.5,y:y+1.5,aimX:0,aimY:-1,pack:{}});
 const result=applyRealm(s,2,{action:'gather',target:k,mode:'scoop',aim:[0,-1]});
 assert(result.ok,result.message);
 assert.equal(p.pack.water,1);
}
{
 const s=realm(),before=stock(s),ocean={...s.waterCycle},head=waterSurfaceLevel(s,x,y),n=waterAt(s,x,y);
 bucket(s);
 assert(waterAt(s,x,y)>=n,'standing water fills the draw in the same update');
 assert(waterSurfaceLevel(s,x,y)>=head-1e-8);
 assert.equal(stock(s),before-1,'one real packet reaches the player');
 assert.equal(s.waterCycle.taken,ocean.taken,'local redistribution does not request new water');
 const restored=structuredClone(s);
 bucket(restored);
 assert.equal(stock(restored),before-2);
}
{
 const s=realm(),before=stock(s),unit=waterUnitHeight(s);
 // Simulate an already-depleted intake on a loaded older world.
 const original=waterSurfaceLevel(s,x,y);
 s.waterFeeds[k]-=12;
 const head=waterSurfaceLevel(s,x,y);
 assert(original-head>=10*unit);
 bucket(s);
 assert(waterSurfaceLevel(s,x,y)>head+unit,'existing dips recover by more than the new draw');
 assert.equal(stock(s),before-13);
}
{
 const s=realm();s.waterFeeds={};s.voxelWater={[k]:2};
 assert(takeSurfaceWater(s,x,y));assert.equal(waterAt(s,x,y),1);
 assert(takeSurfaceWater(s,x,y));assert.equal(waterAt(s,x,y),0);
 assert(!takeSurfaceWater(s,x,y),'a disconnected reach never refills itself');
}
{
 const s=realm();s.waterFeeds={};s.voxelWater={[k]:5};
 const near=Object.keys(s.riverBeds).find(id=>{const [a,b]=id.split(',').map(Number);return Math.abs(a-x)+Math.abs(b-y)===1&&terrain(s,a,b)==='river';});
 assert(near);const [a,b]=near.split(',').map(Number);
 // A full stock on very low ground still cannot climb up to the intake.
 (s.tileEarth??={})[near]=-22;s.voxelWater[near]=30;
 assert(groundHeight(s,a+.5,b+.5)+32*waterUnitHeight(s)<groundHeight(s,x+.5,y+.5));
 assert(takeSurfaceWater(s,x,y));assert.equal(s.voxelWater[k],4);assert.equal(s.voxelWater[near],30);
}
{
 // Adjacent freshwater can cross an open chunk seam, not a wall on it.
 for(const blocked of [false,true]){
  const s=realm(),near='57,-129';
  assert.notDeepEqual(chunkAt(x,y),chunkAt(x,y-1));assert(s.riverBeds[near]);
  s.waterFeeds={};s.voxelWater={[k]:4,[near]:20};
  if(blocked)s.walls['h:56,-128']={hp:100};
  assert(takeSurfaceWater(s,x,y));
  assert.equal(waterAt(s,x,y),blocked?3:7);
  assert.equal(stock(s),23);
 }
}
{
 const s=realm(),before=stock(s),n=waterAt(s,x,y);
 const b={type:'gatherer',id:'workers',x:x+.5,y:y+1.8,radius:.6,hp:100,flag:'village',stock:{},queue:[],qualities:{}};
 s.buildings[b.id]=b;s.buildings.village={type:'flag',id:'village',x:x-5,y:y+2,radius:.4,hp:100,owner:2,flag:'village',stock:{},queue:[],qualities:{},nextVisitor:1e6};
 s.claims[cellKey(...chunkAt(x,y))]='village';
 const worker={id:'fetcher',name:'Fetcher',x:x+.5,y:y+1.45,hp:100,settled:true,mode:'resident',flag:'village',job:b.id,
 lastSighting:0,pack:{},quality:{},stats:{},mealUntil:1e6,workAt:0,socialAt:1e6,task:{kind:'water',goal:{x:x+.5,y:y+.5}}};
 s.people[worker.id]=worker;
 for(let i=0;i<8&&!worker.pack.water;i++)advanceRealm(s,.2,[]);
 assert.equal(worker.pack.water,1,'real gatherer collects one water');
 assert.equal(stock(s),before-1);
 assert(waterAt(s,x,y)>=n,'draw response runs for workers too');
}
console.log('PASS: actual river and working Gatherer refill immediately, existing depression narrows, saved water is conserved, downhill and dry exhaustion remain.');
