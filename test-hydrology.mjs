import assert from 'node:assert/strict';
import {createRealm,enableDirector,advanceRealm,applyRealm} from './public/realms/sim.mjs';
import {enableOceanCycle,advanceOceanCycle} from './public/realms/hydrology.mjs';
import {terrain,groundHeight,marineWaterAt,nativeWaterAt,consumeNativeWater,setRealmOptions,oceanWaterAvailable,OCEAN_REFERENCE_UNITS,wallRun} from './public/realms/world.mjs';
import {tickVoxelTerrain,placeLooseWater,writeVoxelSolid} from './public/realms/voxels.mjs';

const dry={rain:0,snow:0,temperature:10},cold={rain:0,snow:1,temperature:-4},rain={rain:1,snow:0,temperature:8};
const sum=o=>Object.values(o??{}).reduce((a,b)=>a+b,0);
const mass=s=>sum(s.waterFeeds)+sum(s.voxelWater)+sum(s.snowWater)+Object.values(s.waterCycle.regions).reduce((n,r)=>n+r.cloud+(r.vapor??[]).reduce((v,p)=>v+p.units,0),0);
const balance=s=>assert.equal(mass(s),s.waterCycle.taken-s.waterCycle.returned,'ocean debit balances cloud, snow, groundwater and surface water');
const make=()=>{const s=createRealm(123,3);enableDirector(s);setRealmOptions(s,{hazards:0,worldEvents:0,weatherIntensity:0,hunger:0,thirst:0});return s;};
const pulse=(s,c,active=[2])=>{s.time=s.waterCycle.next;advanceOceanCycle(s,active,c);};
const settle=s=>{s.time=s.voxelFlow.next;return tickVoxelTerrain(s);};

{
 const s=make();s.waters['2,4']={used:9};
 assert(enableOceanCycle(s));assert(!enableOceanCycle(s));
 for(let i=0;i<8;i++)pulse(s,dry);
 const region=Object.values(s.waterCycle.regions)[0];
 assert(region.ocean&&marineWaterAt(s,region.ocean.x,region.ocean.y));
 assert.equal(nativeWaterAt(s,2,4),0,'discovery cannot create water at a previously mapped spring');
 assert.equal(nativeWaterAt(s,2,5),0);
 assert.equal(s.waterCycle.taken,0);assert.equal(sum(s.voxelWater),0);balance(s);
 pulse(s,rain);
 assert(region.vapor.length&&region.vapor[0].arrives>s.time&&marineWaterAt(s,region.vapor[0].from.x,region.vapor[0].from.y));
 assert.equal(s.waterCycle.precipitated,0,'same-tick evaporation cannot create a puddle');
 assert.equal(sum(s.voxelWater),0);
 const reload=JSON.parse(JSON.stringify(s));
 for(let i=0;i<22;i++)for(const x of [s,reload])pulse(x,rain);
 assert.deepEqual(s.waterCycle,reload.waterCycle);assert.deepEqual(s.voxelWater,reload.voxelWater);
 assert(s.waterCycle.precipitated>10&&sum(s.voxelWater)>0,'arrived vapor precipitates onto actual upland cells');
 assert.equal(sum(s.waterFeeds),0,'rain does not instantly refill a hidden groundwater stock');
 balance(s);
 const oldRain=s.waterCycle.precipitated;
 for(let i=0;i<18;i++)pulse(s,dry);
 assert.equal(s.waterCycle.precipitated,oldRain);balance(s);
}
{
 const s=make();enableOceanCycle(s);s.waterCycle.version=1;
 s.waterFeeds={'2,4':5};s.voxelWater={'0,0':3};s.snowWater={'0,1':2};s.waterCycle.taken=10;
 assert(enableOceanCycle(s));assert.equal(s.waterCycle.version,2);
 for(let i=0;i<8;i++)pulse(s,{...dry,temperature:-3});
 assert.deepEqual(s.voxelWater,{'0,0':3});assert.deepEqual(s.snowWater,{'0,1':2});
 assert.equal(nativeWaterAt(s,2,4),5);assert.equal(nativeWaterAt(s,2,5),0);
 balance(s);
}
{
 const s=make();enableOceanCycle(s);
 for(let i=0;i<20;i++)pulse(s,cold);
 const snow=sum(s.snowWater),wet=sum(s.voxelWater);
 assert(snow>8);assert.equal(wet,0,'subfreezing precipitation accumulates as snow, not liquid');
 balance(s);
 const copy=structuredClone(s);
 for(let i=0;i<25;i++)pulse(copy,dry,[]); // An active catchment can melt beyond the hero's view.
 assert(sum(copy.snowWater)<snow);
 assert(sum(copy.voxelWater)>wet);balance(copy);
}
{
 const s=make();enableOceanCycle(s);
 for(let i=0;i<8;i++)pulse(s,dry);
 s.nodes['2,4']={kind:'clear'};s.nodes['2,5']={kind:'clear'};
 const water=s.waterCycle;
 for(const [x,y,n] of [[0,0,0],[1,0,-2],[2,0,-5],[2,1,-3],[1,1,-1],[0,-1,2],[0,1,2],[-1,0,2]])writeVoxelSolid(s,x,y,n);
 assert(groundHeight(s,2.5,.5)<groundHeight(s,.5,.5));
 assert(placeLooseWater(s,0,0,3));water.taken+=3;
 for(let i=0;i<10;i++)settle(s);
 assert((s.voxelWater['2,0']??0)>=2,'runoff converges in the downhill basin');
 assert.equal(s.voxelWater['0,0'],undefined);balance(s);
}
{
 const s=make();enableOceanCycle(s);
 let c=null;
 for(let y=-140;y<=140&&!c;y++)for(let x=-140;x<=140&&!c;x++)
  if(!marineWaterAt(s,x,y)&&marineWaterAt(s,x+1,y))c={x,y};
 assert(c);const {x,y}=c;
 for(const [u,v] of [[x-1,y],[x,y+1],[x,y-1]])writeVoxelSolid(s,u,v,8);
 writeVoxelSolid(s,x,y,4);
 const old=s.waterCycle.returned;
 const marine=nativeWaterAt(s,x+1,y),debit=s.waterCycle.taken;
 assert(marine>=1&&consumeNativeWater(s,x+1,y,1));
 assert.equal(nativeWaterAt(s,x+1,y),marine,'a coastal scoop draws from the ocean without drying one isolated sea tile');
 assert.equal(s.waterCycle.taken,debit+1);
 s.waterCycle.taken--;// Treat this unit as returned before testing surface runoff.

 assert(placeLooseWater(s,x,y,3));s.waterCycle.taken+=3;
 for(let i=0;i<12;i++)settle(s);
 assert.equal(s.waterCycle.returned-old,3,'runoff entering the sea credits the ocean reservoir');
 assert(!s.voxelWater[(x+1)+','+y]);balance(s);
}
{
 const s=make();enableOceanCycle(s);assert(setRealmOptions(s,{rainfall:0}).ok);
 advanceRealm(s,.6,[2]);assert(Object.keys(s.waterCycle.regions).length&&s.waterCycle.taken===0);
 const same=structuredClone(s);advanceRealm(same,.2,[2]);assert.equal(same.waterCycle.tick,s.waterCycle.tick);
 s.waterCycle.taken=OCEAN_REFERENCE_UNITS;
 for(let i=0;i<6;i++)pulse(s,rain);
 assert.equal(s.waterCycle.precipitated,0,'weather cannot spend a depleted source');
 assert.equal(oceanWaterAvailable(s),0);
}
{
 const s=make();enableOceanCycle(s);
 let bank=null;
 for(let y=-90;y<=90&&!bank;y++)for(let x=-130;x<=130&&!bank;x+=1){
  if(x%2===0||terrain(s,x,y)!=='sand'||terrain(s,x+1,y)!=='ocean'||!marineWaterAt(s,x+1,y))continue;
  if([[x-1,y],[x,y-1],[x,y+1]].some(([u,v])=>terrain(s,u,v)==='ocean'))continue;
  bank={x,y};
 }
 assert(bank);
 const {x,y}=bank;writeVoxelSolid(s,x,y,-10);assert(marineWaterAt(s,x,y));
 const v=Math.floor(y/2)*2,wall=wallRun({x:x+1,y:v},{x:x+1,y:v+2})[0];s.walls[wall.id]=wall;
 assert(!marineWaterAt(s,x,y),'coastal tide cannot redraw water behind a dike');
}
console.log('PASS: dry discovery, finite ocean withdrawal and saved transit, only fallen rain or snow creates new inland water, dikes and gravity, ocean return, old pools survive migration.');

// The local host is authoritative. A new clear-weather save must not leak
// source locations or start adding water when browsers connect or poll.
process.env.EMBER_SELFTEST='1';
const {handler,DB}=await import('./worker/preview.mjs');
let now=1_840_000_123_000;const restore=Date.now;Date.now=()=>now;
try{
 const send=body=>handler.fetch(new Request('https://hydro-fixture.example/api/realms',{method:'POST',headers:{
  'content-type':'application/json','oai-authenticated-user-id':'water-source-fixture'
 },body:JSON.stringify(body)}),{DB,ASHEN_SELF_HOSTED:true}).then(r=>r.json());
 const first=await send({action:'create',options:{weatherIntensity:0,hazards:0,worldEvents:0}});
 assert(first.ok,first.error);
 assert.equal(first.world.oceanStock,OCEAN_REFERENCE_UNITS);assert(!first.world.waterCycle);
 for(let i=0;i<5;i++){
  now+=2200;
  const state=await send({key:first.key,action:'status'});
  assert(state.ok,state.error);
  assert.deepEqual(state.world.waterFeeds,{});assert.equal(sum(state.world.voxelWater),0);
  assert.equal(state.world.oceanStock,OCEAN_REFERENCE_UNITS);assert(!state.world.waterCycle);
 }
}finally{Date.now=restore;}
console.log('PASS: clear-weather discovery on the local host does not create water.');
