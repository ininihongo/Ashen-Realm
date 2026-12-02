import assert from 'node:assert/strict';
import {createRealm,enableDirector} from './public/realms/sim.mjs';
import {enableOceanCycle} from './public/realms/hydrology.mjs';
import {advanceVoxelWaves,placeLooseWater,writeVoxelSolid} from './public/realms/voxels.mjs';
import {splashWave,waveBackwashReady} from './public/realms/waves.mjs';
import {cellKey,groundHeight,marineWaterAt,setRealmOptions,terrain,wallRun} from './public/realms/world.mjs';
import {oceanWaveAt} from './public/realms/ocean-swell.mjs';

const height=(s,x,y)=>groundHeight(s,x+.5,y+.5);
const loose=(s,x,y)=>s.voxelWater?.[cellKey(x,y)]??0;
const all=s=>Object.values(s.voxelWater??{}).reduce((a,b)=>a+b,0);
const balanced=(s,inPack=0)=>assert.equal(s.waterCycle.taken-s.waterCycle.returned,all(s)+inPack,'water budget includes loose and collected units');
const step=(s,active=[],wind=0)=>{
 s.time=Math.max(s.time+.18,s.waterWaves?.next??0);
 return advanceVoxelWaves(s,active,{wind});
};
function fixture(){
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);
 assert(setRealmOptions(s,{tideStrength:0,hazards:0,weatherIntensity:0}).ok);
 let shore;
 for(let y=-96;y<=96&&!shore;y++)for(let x=-127;x<=127&&!shore;x+=2){
  if(terrain(s,x,y)!=='ocean'||!marineWaterAt(s,x,y)||terrain(s,x+1,y)!=='sand')continue;
  const a=height(s,x+1,y),b=height(s,x+2,y);
  if(a>=.025&&a<.09&&b>=a-.017&&b<.12&&[[x+2,y],[x+3,y],[x+1,y-1],[x+1,y+1],[x+2,y-1],[x+2,y+1]].every(([u,v])=>terrain(s,u,v)!=='ocean'))shore={x,y};
 }
 assert(shore,'generated 2-cell rising beach with room for a standard wall');
 const {x,y}=shore;
 writeVoxelSolid(s,x,y,-3);
 for(const [u,v] of [[x-1,y],[x,y-1],[x,y+1]])if(!marineWaterAt(s,u,v))writeVoxelSolid(s,u,v,7);
 for(const [u,v] of [[x+1,y-1],[x+1,y+1],[x+2,y-1],[x+2,y+1]])writeVoxelSolid(s,u,v,1);
 writeVoxelSolid(s,x+3,y,7);
 return {s,x,y};
}
const pulse=(s,x,y)=>{for(let i=0;i<14;i++)splashWave(s,x,y,4);};
function stopAndEbb(s){
 s.waterWaves.cells={};s.waterWaves.shoreProbes={};
 for(let i=0;i<20;i++)step(s);
}

{
 const {s,x,y}=fixture();
 pulse(s,x,y);
 const early=step(s);
 assert(early>0&&loose(s,x+1,y)>0,'breaker puts actual stored water on first tile');
 assert(!loose(s,x+2,y),'front has not reached second tile on its first step');
 assert(!waveBackwashReady(s,x+1,y),'gravity cannot remove the advancing front before ebb');
 balanced(s);
 let advanced=false;
 for(let i=0;i<8;i++){step(s);balanced(s);advanced||=loose(s,x+2,y)>0;}
 assert(advanced,'advancing water front crosses at least two adjoining shore tiles');
 assert(!loose(s,x+3,y),'surf will not flood random land behind the high bank');
 stopAndEbb(s);balanced(s);
 assert(!loose(s,x+2,y)&&!loose(s,x+1,y),'the entire connected swash lane drains back to the ocean');
 assert(s.waterCycle.returned>=2,'the ocean actually gets back the ebb volume');
}
{
 const {s,x,y}=fixture();
 pulse(s,x,y);step(s);
 assert(loose(s,x+1,y));
 assert(placeLooseWater(s,x+1,y,-1,false),'a player can draw the swash water');
 stopAndEbb(s);balanced(s,1);
 assert(!loose(s,x+1,y),'collecting swash must not trigger automatic replacement');
}
{
 const {s,x,y}=fixture();
 const y0=Math.floor(y/2)*2;
 const [wall]=wallRun({x:x+1,y:y0},{x:x+1,y:y0+2});
 s.walls[wall.id]=wall;
 pulse(s,x,y);
 for(let i=0;i<8;i++){step(s);balanced(s);}
 assert(!loose(s,x+1,y)&&!loose(s,x+2,y),'a wall prevents both visible and physical breach');
}
{
 const {s,x,y}=fixture();
 pulse(s,x,y);step(s);
 assert(loose(s,x+1,y));
 const y0=Math.floor(y/2)*2;
 const [wall]=wallRun({x:x+1,y:y0},{x:x+1,y:y0+2});
 s.walls[wall.id]=wall;
 stopAndEbb(s);balanced(s);
 assert(loose(s,x+1,y),'a blocked ebb cannot teleport water into the sea');
 assert(waveBackwashReady(s,x+1,y),'the blocked water is released to ordinary gravity');
}
{
 const {s,x,y}=fixture();s.players[2].x=x+.5;s.players[2].y=y+.5;
 let landed=false;
 for(let i=0;i<120&&!landed;i++){step(s,[2]);balanced(s);landed=all(s)>0;}
 assert(landed,'normal active coast discovery drives an unforced natural breaker');
 assert(Object.keys(s.waterWaves.shoreProbes).length<=24);
}
{
 const {s,x,y}=fixture();
 // A real natural swell, no splash and no synthetic wind impulse, still
 // wets the same shoreline. Advance one persisted probe across many cycles.
 s.waterWaves={next:s.time+.18,publishAt:0,windAt:0,tick:0,cells:{},momentum:{},runup:{},
  shoreProbes:{[cellKey(x,y)]:{x,y,until:s.time+36}}};
 const replay=structuredClone(s);
 let landed=false;
 for(let i=0;i<160&&!landed;i++){
  step(s);step(replay);balanced(s);
  assert.deepEqual(s.voxelWater,replay.voxelWater,'replayed natural swells keep physical phase after loading');
  if(loose(s,x+1,y)){
   const phase=oceanWaveAt(s.seed,x+.5,y+.5,s.time,Math.max(.28,-height(s,x,y)),0).height;
   assert(phase>0,'the rendered offshore sea is at a positive crest on real swash arrival');
   landed=true;
  }
 }
 assert(landed,'calm open sea still sends a real breaker without a scripted splash');
}
console.log('PASS: a physical connected two-tile swash front, natural crest phase, conservative ebb and scooping, seawall and replay.');

function sheetFixture(){
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);
 assert(setRealmOptions(s,{tideStrength:0,hazards:0,weatherIntensity:0}).ok);
 return {s,x:-122,y:-25};
}
{
 const {s,x,y}=sheetFixture();
 pulse(s,x,y);
 step(s);
 const widths=(row)=>Array.from({length:5},(_,j)=>loose(s,x+j-2,y-row));
 assert.deepEqual(widths(1),[1,1,1,1,1],'one crest funds five contiguous shoreline tiles in the same step');
 assert.deepEqual(widths(2),[0,0,0,0,0],'it does not jump ahead of the front');
 const reloaded=structuredClone(s);
 let wide=false;
 for(let i=0;i<6;i++){
  step(s);step(reloaded);balanced(s);assert.deepEqual(s.voxelWater,reloaded.voxelWater);
  wide||=widths(1).every(Boolean)&&widths(2).slice(1,4).every(Boolean);
 }
 assert(wide,'water reaches inland across the width, not as isolated fingers');
 stopAndEbb(s);balanced(s);
 assert.equal(all(s),0,'each shoulder drains to the finite ocean');
}
{
 const {s,x,y}=sheetFixture();
 // Raise a dune one tile left of the landing on an otherwise continuous beach.
 writeVoxelSolid(s,x-1,y-1,6);
 pulse(s,x,y);step(s);balanced(s);
 assert(!loose(s,x-1,y-1)&&!loose(s,x-2,y-1),'one crest cannot skip past a raised or blocked shoulder');
 assert(loose(s,x,y-1)&&loose(s,x+1,y-1)&&loose(s,x+2,y-1),'clear flank stays contiguous and can still advance');
}
{
 const {s,x,y}=sheetFixture();
 s.waterWaves={next:s.time+.18,publishAt:0,windAt:0,tick:0,cells:{},momentum:{},runup:{},
  shoreProbes:{[cellKey(x,y)]:{x,y,until:s.time+36}}};
 let broad=false;
 for(let i=0;i<170&&!broad;i++){
  step(s);balanced(s);
  broad=[-1,0,1].every(dx=>loose(s,x+dx,y-1)>0);
 }
 assert(broad,'an ordinary swell wets a continuous beach even without a splash or nearby player');
}
console.log('PASS: same-tick five-wide breaker, inland sheet, no jump across dunes, conserved ebb and replay.');
