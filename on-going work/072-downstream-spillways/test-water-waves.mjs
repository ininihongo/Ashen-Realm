import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const folder=resolve(process.argv[2]),load=f=>import(pathToFileURL(resolve(folder,f)));
const {createRealm,enableDirector}=await load('sim.mjs');
const {enableOceanCycle}=await load('hydrology.mjs');
const {advanceVoxelWaves,writeVoxelSolid,placeLooseWater,tickVoxelTerrain}=await load('voxels.mjs');
const {carryWaterFlow,splashWave}=await load('waves.mjs');
const {terrain,groundHeight,groundCornerHeight,cellKey,marineWaterAt,setRealmOptions,wallRun}=await load('world.mjs');
const quiet={wind:0};
const make=()=>{
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);setRealmOptions(s,{tideStrength:0,hazards:0,weatherIntensity:0});return s;
};
const count=s=>Object.values(s.voxelWater??{}).reduce((a,b)=>a+b,0);
const waves=s=>{s.time=Math.max(s.time+.18,s.waterWaves?.next??0);return advanceVoxelWaves(s,[],quiet);};
const flux=s=>{s.time=Math.max(s.time,s.voxelFlow.next);return tickVoxelTerrain(s);};
const pond=()=>{
 const s=make();s.voxelWater={};
 for(let x=0;x<6;x++){writeVoxelSolid(s,x,0,-7);s.voxelWater[cellKey(x,0)]=6;}
 return s;
};
{
 const still=pond();for(let i=0;i<10;i++)waves(still);
 assert(!Object.keys(still.waterMotion??{}).length,'water with no forcing can remain flat');
 const s=pond(),start=count(s),rev=s.waterRevision;
 // A local pressure dipole passes through entirely existing water.
 carryWaterFlow(s,0,0,1,0,.32,false);
 let propagated=false,reversed=false,foam=false;
 for(let i=0;i<43;i++){
  waves(s);
  if(Math.abs(s.waterWaves.cells['5,0']?.h??0)>.009)propagated=true;
  if(propagated&&s.waterWaves.cells['5,0']?.v<-.01)reversed=true;
  if(Object.values(s.waterMotion??{}).some(x=>x.foam>.15))foam=true;
 }
 assert(propagated,'a pressure impulse crosses a connected water body');
 assert(reversed,'pressure reverses at the far bank instead of freezing');
 assert(foam,'fast flow raises foam');
 assert.equal(count(s),start);assert.equal(s.waterRevision,rev,'waves do not change stored water volume or terrain');
 const copy=structuredClone(s);waves(s);waves(copy);assert.deepEqual(copy.waterWaves,s.waterWaves);
}
{
 const s=pond(),block=wallRun({x:2,y:0},{x:2,y:2})[0];s.walls[block.id]=block;
 carryWaterFlow(s,0,0,1,0,.3,false);
 for(let i=0;i<26;i++)waves(s);
 assert(!s.waterWaves.cells['2,0'],'a real wall blocks pressure propagation');
}
{
 const s=make(),start=cellKey(0,0);
 for(const [x,y] of [[0,-1],[-1,0],[0,1]])writeVoxelSolid(s,x,y,2);
 writeVoxelSolid(s,1,0,1);
 assert(groundHeight(s,1.5,.5)>groundHeight(s,.5,.5));
 placeLooseWater(s,0,0,1,false);
 const control=structuredClone(s);flux(control);
 assert.equal(control.voxelWater[start],1,'no momentum cannot climb the small bank');
 carryWaterFlow(s,-1,0,0,0,.6,false);flux(s);
 assert.equal(s.voxelWater['1,0'],undefined,'carried momentum cannot put water onto an uphill bed');
 assert.equal(count(s),1);
}

{
 const s=make();let coast=null;
 for(let y=-96;y<=96&&!coast;y++)for(let x=-128;x<=128&&!coast;x++){
  if(terrain(s,x,y)!=='ocean'||groundHeight(s,x+.5,y+.5)>=0||terrain(s,x+1,y)!=='sand')continue;
  // Isolate the adjacent sand ridge from any other open sea boundary.
  if([[x+2,y],[x+1,y-1],[x+1,y+1]].some(([u,v])=>terrain(s,u,v)==='ocean'))continue;
  const h=groundHeight(s,x+1.5,y+.5),n=Math.ceil(-h*10+1e-7);
  if(h+n/10>.099)continue;
  const sill=Math.min(groundCornerHeight(s,x+1,y),groundCornerHeight(s,x+1,y+1));
  if(sill>.10)continue;
  coast={x,y,n};
 }
 assert(coast,'generated shore fixture');
 const {x,y,n}=coast;
 writeVoxelSolid(s,x,y,-4);writeVoxelSolid(s,x+1,y,n);
 for(const [u,v] of [[x-1,y],[x,y-1],[x,y+1]])if(!marineWaterAt(s,u,v))writeVoxelSolid(s,u,v,8);
 for(const [u,v] of [[x+2,y],[x+1,y-1],[x+1,y+1]])writeVoxelSolid(s,u,v,8);
 assert(marineWaterAt(s,x,y)&&!marineWaterAt(s,x+1,y));
 for(let i=0;i<14;i++)splashWave(s,x,y,4);
 let covered=false;for(let i=0;i<18;i++){
  waves(s);covered ||= (s.voxelWater?.[cellKey(x+1,y)]??0)>0;
  assert.equal(s.waterCycle.taken-s.waterCycle.returned,count(s),'breakers move reservoir water, not newly created water');
 }
 assert(!covered,'a crest cannot flood a dry shore whose bed is above the ocean donor');
 assert(!s.voxelWater?.[cellKey(x+2,y)],'connected coastal breaker stops at a high dune');
 assert(!s.waterMotion?.[cellKey(x+1,y)],'dry high ground cannot show a crest');
}
console.log('PASS: conserved pond pressure propagation and reflection, no idle movement, physical wall and momentum, wave animation without spawning inland water and save/reload.');
