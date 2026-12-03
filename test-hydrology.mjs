import assert from 'node:assert/strict';
import {createRealm,enableDirector,advanceRealm,applyRealm,reveal,explored} from './public/realms/sim.mjs';
import {enableOceanCycle,advanceOceanCycle} from './public/realms/hydrology.mjs';
import {terrain,groundHeight,marineWaterAt,nativeWaterAt,consumeNativeWater,setRealmOptions,oceanWaterAvailable,OCEAN_REFERENCE_UNITS,wallRun,waterAt,cellKey,chunkAt,SIDE,returnOceanWater as returnOceanWaterFixture,drawOceanWater as drawOceanWaterFixture,annexWorld as annexWorldFixture} from './public/realms/world.mjs';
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

// The local host is authoritative. In clear weather only recognized channels
// get their one-time stock; the public view does not expose survey metadata.
process.env.EMBER_SELFTEST='1';
const {handler,DB}=await import('./worker/preview.mjs');
let now=1_840_000_123_000;const restore=Date.now;Date.now=()=>now;
try{
 const send=body=>handler.fetch(new Request('https://hydro-fixture.example/api/realms',{method:'POST',headers:{
  'content-type':'application/json','oai-authenticated-user-id':'water-source-fixture'
 },body:JSON.stringify(body)}),{DB,ASHEN_SELF_HOSTED:true}).then(r=>r.json());
 const first=await send({action:'create',options:{weatherIntensity:0,rainfall:0,thirst:0,hazards:0,worldEvents:0}});
 assert(first.ok,first.error);
 assert.equal(first.world.oceanStock+sum(first.world.voxelWater),OCEAN_REFERENCE_UNITS);
 assert(!first.world.waterCycle);
 const hero=first.world.players[2],r=first.world.options?.fogRadius??22;
 for(let y=Math.floor(hero.y-r);y<=Math.ceil(hero.y+r);y++)for(let x=Math.floor(hero.x-r);x<=Math.ceil(hero.x+r);x++)
  if(explored(hero,x,y)&&terrain(first.world,x,y)==='river')assert(waterAt(first.world,x,y)>0,'the first host response includes explored channels');
 for(let i=0;i<5;i++){
  now+=2200;
  const state=await send({key:first.key,action:'status'});
  assert(state.ok,state.error);
  assert.deepEqual(state.world.waterFeeds,{});
  assert(OCEAN_REFERENCE_UNITS-state.world.oceanStock>=sum(state.world.voxelWater)+sum(state.world.snowWater),"the published liquid is ocean-funded");
  assert(!state.world.waterCycle&&!state.world.riverChart,'private ledger stays server-side');
 }
}finally{Date.now=restore;}
console.log('PASS: clear-weather host materializes documented river stock against the ocean reserve and keeps internal ledgers private.');

{
 const s=createRealm(123,5);enableDirector(s);s.localDialogue=true;
 setRealmOptions(s,{hazards:0,worldEvents:0,weatherIntensity:0,hunger:0,thirst:0,voxelDynamics:0});
 enableOceanCycle(s);let river=null,bank=null;
 search:for(let y=-320;y<=320;y++)for(let x=-320;x<=320;x++)if(terrain(s,x,y)==='river'){
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
   if(terrain(s,x+dx,y+dy)==='grass'){
    river=[x,y];bank=[x+dx,y+dy];break search;
   }
  }
 }
 assert(river&&bank,'seeded fixture has a real mapped river bank');
 assert(!explored(s.players[2],...river));
 const oldTime=s.time;
 const [x,y]=river,[u,v]=bank,p=s.players[2];
 Object.assign(p,{x:x+.5,y:y+.5});
 reveal(s,p);
 assert.equal(s.time,oldTime);
 assert(explored(p,x,y));
 assert(waterAt(s,x,y)>=2,'first river survey places actual finite liquid');
 assert.equal(waterAt(s,u,v),0,'one-time stock never fills ordinary land');
 const chart=cellKey(...chunkAt(x,y)),before=s.waterCycle.taken,stock=waterAt(s,x,y);
 assert.equal(s.riverChart[chart],1);balance(s);
 for(let j=0;j<stock;j++)assert(placeLooseWater(s,x,y,-1,false));
 returnOceanWaterFixture(s,stock);
 const copy=structuredClone(s);
 for(let i=0;i<6;i++)pulse(copy,dry);
 assert.equal(waterAt(copy,x,y),0,'depletion stays dry after surveying again and after reload');
 assert(copy.waterCycle.taken>=before);balance(copy);
 const host=make();enableOceanCycle(host);host.localDialogue=true;
 const merged=annexWorldFixture(host,copy);assert(merged.ok,merged.message);
 const [a,b]=chunkAt(x+merged.offset.x,y+merged.offset.y);
 assert.equal(host.riverChart[cellKey(a,b)],1,'atlas transfers preserve the one-time clock');
 assert.equal(waterAt(host,x+merged.offset.x,y+merged.offset.y),0);
 // Isolate a real river column, then dig a new lower channel through its bank.
 s.voxelWater={};
 for(let j=y-3;j<=y+3;j++)for(let i=x-3;i<=x+3;i++){
  delete s.voxelWater[cellKey(i,j)];
  writeVoxelSolid(s,i,j,i===x&&j===y?0:i===u&&j===v?6:7);
 }
 // Give the fixture its isolated volume from the same reserve.
 s.waterCycle.returned=s.waterCycle.taken;
 assert(drawOceanWaterFixture(s,4));assert(placeLooseWater(s,x,y,4,false));
 setRealmOptions(s,{voxelDynamics:1});balance(s);
 for(let i=0;i<5;i++)settle(s);
 assert.equal(waterAt(s,u,v),0,'raised bank blocks this river');
 // Fill the ordinary frontier with unrelated work; a bank edit must still
 // be processed in the very next hydraulic slice.
 s.voxelFlow.front=Object.fromEntries(Array.from({length:480},(_,i)=>[cellKey(i+9000,9000),s.voxelFlow.tick+100]));
 p.pack.dirt=30;
 for(let i=0;i<16;i++){
  const r=applyRealm(s,2,{action:'earth',mode:'dig',x:u,y:v});assert(r.ok,r.message);
 }
 settle(s);assert(waterAt(s,u,v)>0,'a terrain cut jumps ahead of a full distant flow queue');
 for(let i=1;i<16;i++)settle(s);
 assert(waterAt(s,u,v)>=2,JSON.stringify({label:"excavating a lower bank draws existing water into the cut",r:river,b:bank,pools:s.voxelWater,bed:[groundHeight(s,x+.5,y+.5),groundHeight(s,u+.5,v+.5)],edit:s.tileEarth[cellKey(u,v)]}));balance(s);
}
console.log('PASS: finite initial river water, saved depletion, annexed survey state, and rerouting after a player digs through a bank.');

{
 const s=make();s.localDialogue=true;enableOceanCycle(s);
 setRealmOptions(s,{fogRadius:64});
 const p=s.players[2];Object.assign(p,{x:7.5,y:6.5});
 // A single enlarged reveal deliberately crosses more than the old
 // three-chunk budget. Every mapped tile now shares terrain's load.
 const old=s.time;reveal(s,p);
 let n=0;const charts=new Set();
 for(let y=-58;y<72;y++)for(let x=-57;x<72;x++){
  if(!explored(p,x,y)||terrain(s,x,y)!=='river')continue;
  assert(waterAt(s,x,y)>0);n++;charts.add(cellKey(...chunkAt(x,y)));
 }
 assert(n>120&&charts.size>3);assert.equal(s.time,old);balance(s);
 // An older save may already have the exact same fog pose before the
 // new river preparation runs. Do not skip its first migration.
 const prior=structuredClone(s);
 delete prior.riverChart;delete prior.players[2].riverSight;
 prior.voxelWater={};prior.waterCycle.taken=0;
 reveal(prior,prior.players[2]);
 assert.deepEqual(prior.voxelWater,s.voxelWater);balance(prior);
 console.log('PASS: same-frame water across a wide reveal, including first open of an existing explored save.');
}
