import assert from 'node:assert/strict';
import {createRealm,enableDirector} from './public/realms/sim.mjs';
import {enableOceanCycle} from './public/realms/hydrology.mjs';
import {cellKey,drawOceanWater,wallRun,groundHeight,setRealmOptions,waterSurfaceLevel} from './public/realms/world.mjs';
import {noticeVoxelSources,placeLooseWater,tickVoxelTerrain,writeVoxelSolid} from './public/realms/voxels.mjs';
import {waterDiamond,waterColor,waterOpacity} from './public/realms/terrain3d.mjs';

const s0=()=>{
 const s=createRealm(123,3);enableDirector(s);enableOceanCycle(s);
 setRealmOptions(s,{tideStrength:0,hazards:0,worldEvents:0,weatherIntensity:0});
 s.voxelWater={};s.waterFeeds={};s.sedimentBed={};
 // Isolate a 3 by 3 pan. Northwest is five hundredths lower.
 for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++){
  const id=cellKey(x,y);
  const h=Math.abs(x)>1||Math.abs(y)>1?2.4:x===-1&&y===-1?.66:x===0&&y===0?.70:.72;
  writeVoxelSolid(s,x,y,Math.round((h-groundHeight(s,x+.5,y+.5))*10));
  s.sedimentBed[id]=Math.round((h-groundHeight(s,x+.5,y+.5))*100);
 }
 return s;
};
const push=(s,n)=>{assert(drawOceanWater(s,n));assert(placeLooseWater(s,0,0,n,false));};
const step=s=>{s.time=s.voxelFlow.next;tickVoxelTerrain(s);};
const get=(s,x,y)=>s.voxelWater[cellKey(x,y)]??0;
const grid=s=>[-1,0,1].map(y=>[-1,0,1].map(x=>get(s,x,y)));
const total=s=>Object.values(s.voxelWater).reduce((n,v)=>n+v,0);
{
 const s=s0();push(s,10);step(s);
 assert.deepEqual(grid(s),[[1,1,1],[1,2,1],[1,1,1]],'one block distributes to all eight neighbors');
 assert.equal(total(s),10);
 const loaded=structuredClone(s);
 step(s);step(loaded);
 assert.deepEqual(grid(s),[[2,1,1],[1,1,1],[1,1,1]],'the next tenth favors the lower northwest bed');
 assert.deepEqual(s.voxelWater,loaded.voxelWater);
 for(let i=0;i<36;i++)step(s);
 assert.equal(total(s),10);assert.deepEqual(grid(s),grid(loaded),'near equilibrium does not oscillate');
 const surface=waterDiamond(s,0,0);
 assert.equal(surface.length,5,'four shared corners and diamond center remain');
 assert.equal(waterColor(.1),waterColor(1));assert.equal(waterOpacity(.1),.1);assert.equal(waterOpacity(1),1);
 assert.notEqual(waterColor(1),waterColor(1.4));assert.notEqual(waterColor(1.4),waterColor(2));
 assert(Math.abs(waterSurfaceLevel(s,-1,-1)-groundHeight(s,-.5,-.5)-.2)<1e-8);
}
{
 const s=s0();const [dam]=wallRun({x:0,y:0},{x:0,y:2});
 s.walls[dam.id]=dam;
 push(s,10);step(s);
 assert.equal(get(s,-1,1),0,'a diagonal may not leak around a blocked edge');
 assert.equal(total(s),10);
}
{
 const s=s0();push(s,1);
 // No cardinal surface can accept a whole tenth; only the diagonal can.
 delete s.voxelFlow;
 noticeVoxelSources(s,[]);
 assert(s.voxelFlow.front['0,0']>0,'saved water with a diagonal way out wakes offscreen');
 step(s);assert.equal(get(s,-1,-1),1);assert.equal(get(s,0,0),0);
 assert.equal(total(s),1);
}
console.log('PASS: 1.0 block shares eight .1 fills, lowest neighbor gets the next tenth, save reload, dam and stable conservation, diamond shape and separate opacity/tint.');
