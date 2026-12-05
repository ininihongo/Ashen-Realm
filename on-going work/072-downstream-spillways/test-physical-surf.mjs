import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const folder=resolve(process.argv[2]),load=f=>import(pathToFileURL(resolve(folder,f)));
const {createRealm,enableDirector}=await load('sim.mjs');
const {enableOceanCycle}=await load('hydrology.mjs');
const {advanceVoxelWaves,placeLooseWater,tickVoxelTerrain,writeVoxelSolid}=await load('voxels.mjs');
const {splashWave}=await load('waves.mjs');
const {waterRenderHead,waterBlend,waterMix}=await load('terrain3d.mjs');
const {cellKey,groundHeight,marineWaterAt,setRealmOptions,waterSurfaceLevel,drawOceanWater}=await load('world.mjs');

const height=(s,x,y)=>groundHeight(s,x+.5,y+.5);
const ledger=s=>Object.values(s.voxelWater??{}).reduce((a,b)=>a+b,0);
const close=(a,b,n=1e-7)=>assert(Math.abs(a-b)<n,a+' != '+b);
const residual=s=>Object.values(s.waterWaves.cells).reduce((n,q)=>n+q.h,s.waterWaves.retired);
const step=(s,active=[],wind=0)=>{
 s.time=Math.max(s.time+.18,s.waterWaves?.next??0);
 return advanceVoxelWaves(s,active,{wind});
};
function fixture(){
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);
 assert(setRealmOptions(s,{tideStrength:0,hazards:0,weatherIntensity:0}).ok);
 return s;
}
function flat(s,x,y,h){
 writeVoxelSolid(s,x,y,0);
 writeVoxelSolid(s,x,y,Math.round((h-height(s,x,y))*10));
 (s.sedimentBed??={})[cellKey(x,y)]=Math.round((h-height(s,x,y))*100);
}
{
 // Wet shore and open ocean are real water columns. A splash transfers
 // sub-block volume into some cells and out of others.
 const s=fixture(),x=-122,y=-25;
 assert(marineWaterAt(s,x,y)&&!marineWaterAt(s,x,y-1));
 Object.assign(s.players[2],{x:x+.5,y:y+.5});
 const cold=structuredClone(s);
 for(let i=0;i<14;i++)step(cold,[2],0);
 assert.equal(Object.keys(cold.waterMotion??{}).length,0,'conditions with no flow do not create an offshore wave');
 for(let i=0;i<9;i++)splashWave(s,x,y+2,4);
 let bank=false,seen=0,both=false,movingFaces=0;
 for(let i=0;i<45;i++){
  step(s);close(residual(s),0);
  const cells=Object.values(s.waterWaves.cells);
  both||=cells.some(q=>q.h>.01)&&cells.some(q=>q.h<-.01);
  movingFaces=Math.max(movingFaces,Object.keys(s.waterWaves.faces).length);
  const id=cellKey(x,y);
  bank||=Math.abs(s.waterWaves.cells[id]?.h??0)>.003;
  for(const [key,m] of Object.entries(s.waterMotion??{})){
   const [u,v]=key.split(',').map(Number),base=waterSurfaceLevel(s,u,v);
   assert(base!==null);
   if(m.crest&&base+m.crest>height(s,u,v)+.003){
    seen++;
    close(waterRenderHead(s,u,v)-base,m.crest);
   }
  }
  assert(!s.voxelWater?.[cellKey(x,y-1)],'no new water on ground higher than the source');
 }
 assert(bank&&both&&seen>0&&movingFaces>6,'funded crest and trough reach the shore without a shader or camera');
 assert.equal(ledger(s),0);
 const replay=structuredClone(s);step(s);step(replay);
 assert.deepEqual(replay.waterWaves,s.waterWaves);
}
{
 const s=fixture(),x=-122,y=-25;
 Object.assign(s.players[2],{x:x+.5,y:y+.5});
 let seen=0;
 for(let i=0;i<44;i++){step(s,[2],.72);close(residual(s),0);seen=Math.max(seen,Object.values(s.waterWaves.cells).filter(q=>Math.abs(q.h)>.014).length);}
 assert(seen>=5,'wind pushes a band of real wet faces rather than painting a repeating effect');
}
{
 // The same flow can push real ocean units through an excavated lower
 // river channel; unlike the old swell, that change survives a reload.
 const s=fixture(),x=-119,y=-113;
 for(const [u,v,h] of [[x,y,-.28],[x,y-1,-.6],[x,y+1,-.35],[x-1,y,.38],[x+1,y,.38],[x-1,y-1,.38],[x+1,y-1,.38]])flat(s,u,v,h);
 assert(marineWaterAt(s,x,y)&&!marineWaterAt(s,x,y-1));
 let transferred=0;
 for(let i=0;i<40;i++){
  if(i%4===0)for(let j=0;j<6;j++)splashWave(s,x,y,4);
  transferred+=step(s);
  close(residual(s),0);
  assert.equal(ledger(s),s.waterCycle.taken-s.waterCycle.returned);
 }
 assert(transferred>0&&s.voxelWater[cellKey(x,y-1)]>0,'a displaced crest funds actual water in a lower river channel');
 assert.deepEqual(JSON.parse(JSON.stringify(s)).voxelWater,s.voxelWater);
}
{
 const s=fixture(),x=0,y=0;
 flat(s,x,y,.5);flat(s,x+1,y,.65);
 for(const [u,v] of [[x-1,y],[x,y-1],[x,y+1],[x-1,y-1],[x-1,y+1],[x+1,y-1],[x+1,y+1]])flat(s,u,v,2.9);
 assert(drawOceanWater(s,15));assert(placeLooseWater(s,x,y,15,true));
 for(let i=0;i<8;i++){s.time=s.voxelFlow.next;tickVoxelTerrain(s);}
 assert.equal(ledger(s),15);assert(s.voxelWater['1,0']>0,'high surface can reach a raised bank that is below the water');
 flat(s,x+1,y,.31);s.mapRevision++;
 assert(drawOceanWater(s,1));assert(placeLooseWater(s,x,y,1,true));
 s.time=s.voxelFlow.next;tickVoxelTerrain(s);
 assert(s.voxelWater['1,0']>0);
 assert.equal(ledger(s),s.waterCycle.taken-s.waterCycle.returned);
 assert(Math.abs(waterMix(.14,.3,waterBlend(.19,0,.38))-.22)<1e-6,'the display blends consecutive measured water heights smoothly');
}
{
 // Loading the old solver must not carry mathematical crests into the
 // mass ledger, and must not discard stored swash or land water.
 const s=fixture();assert(drawOceanWater(s,3));assert(placeLooseWater(s,0,0,3,false));
 s.waterWaves={cells:{'0,0':{x:0,y:0,h:.4,v:.23}},momentum:{},next:s.time};
 s.waterMotion={'0,0':{crest:.4,lift:.1,foam:.8}};
 step(s);assert.equal(ledger(s),3);assert.equal(s.waterCycle.taken,3);
 assert.equal(s.waterWaves.volumeModel,1);assert(!Object.keys(s.waterMotion).length);
}
console.log('PASS: conservative offshore flux and shore arrival, no fake crests or uphill spill, wind acts on wet faces, smooth packets and save upgrade.');
