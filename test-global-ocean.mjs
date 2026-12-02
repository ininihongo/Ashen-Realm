import assert from 'node:assert/strict';
import {createRealm,enableDirector} from './public/realms/sim.mjs';
import {enableOceanCycle} from './public/realms/hydrology.mjs';
import {oceanWaveAt,makeOceanClock} from './public/realms/ocean-swell.mjs';
import {marineWaterAt,cellKey,drawOceanWater,groundHeight,setRealmOptions,chunkAt} from './public/realms/world.mjs';
import {advanceVoxelWaves,placeLooseWater,writeVoxelSolid,tickVoxelTerrain} from './public/realms/voxels.mjs';
import {splashWave,carryWaterFlow} from './public/realms/waves.mjs';
import {createRealm3d} from './public/realms/render3d.mjs';

const s=createRealm(123,3),p=s.players[2];enableDirector(s);enableOceanCycle(s);
setRealmOptions(s,{tideStrength:0,weatherIntensity:0});
{
 assert.notEqual(oceanWaveAt(s.seed,50000,30000,s.time,2).height,oceanWaveAt(s.seed,50000,30000,s.time+1,2).height,'an unvisited ocean point keeps its own global motion');
 const left=oceanWaveAt(s.seed,15.999999,66,s.time,1),right=oceanWaveAt(s.seed,16.000001,66,s.time,1);
 assert(Math.abs(left.height-right.height)<1e-5,'the global wave is continuous across a chunk seam');
 assert.equal(oceanWaveAt(s.seed,16,66,s.time,0).height,0,'global swell cannot raise a dry tile');
 const full=oceanWaveAt(s.seed,29,9,s.time,1),shallow=oceanWaveAt(s.seed,29,9,s.time,.04);
 assert(Math.abs(shallow.height)<Math.abs(full.height));
 const tick=makeOceanClock();tick(1,30);
 assert(tick(1.25,30)>30,'visible ocean advances even between host packets');
 assert(tick(1.5,30.4)>30.3);
}

{
 // Both raw elevations and water-head differences must favor the
 // outgoing edge. No momentum or surface crest may clear an uphill ridge.
 const x=3,y=1,k=(u,v)=>cellKey(u,v);
 const level=(u,v,height)=>writeVoxelSolid(s,u,v,Math.round((height-groundHeight(s,u+.5,v+.5))*10));
 level(x,y,.70);level(x+1,y,.81);
 for(const [a,b] of [[x-1,y],[x,y+1],[x,y-1]])level(a,b,1.30);
 assert(drawOceanWater(s,1));assert(placeLooseWater(s,x,y,1,false));
 carryWaterFlow(s,x-1,y,x,y,1,false);
 s.time=s.voxelFlow.next;tickVoxelTerrain(s);
 assert.equal(s.voxelWater[k(x,y)],1);assert(!s.voxelWater[k(x+1,y)]);
 level(x+1,y,.36);
 assert(drawOceanWater(s,2));assert(placeLooseWater(s,x,y,2,false));
 s.time=s.voxelFlow.next;tickVoxelTerrain(s);
 assert(s.voxelWater[k(x+1,y)]>0);
 assert.equal(Object.values(s.voxelWater).reduce((a,b)=>a+b,0),3);
}

{
 const cold=createRealm(123,3),hero=cold.players[2];enableDirector(cold);enableOceanCycle(cold);setRealmOptions(cold,{tideStrength:0});
 let sea;
 for(let y=-96;y<96&&!sea;y++)for(let x=-128;x<128&&!sea;x++){
  if([0,1,2,3,4].every(dx=>marineWaterAt(cold,x+dx,y)))sea={x,y};
 }
 assert(sea);
 const [cx,cy]=chunkAt(sea.x,sea.y);
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)hero.vision[cellKey(cx+i,cy+j)]=Array(16).fill(65535);
 // Camera is far from the only hero and no water motion packet exists.
 const cam={x:sea.x+2,y:sea.y+.5,w:450,h:320,scale:25};
 const log=[],buffers=[],sources=[];let num=0;
 const gl=new Proxy({DYNAMIC_DRAW:1,STATIC_DRAW:2,STREAM_DRAW:3,
  uniform4f:(name,...args)=>{if(name==='seaTime')log.push(args);},
  bufferData:(slot,data,usage)=>buffers.push(usage),
  shaderSource:(o,src)=>sources.push(src),getUniformLocation:(_,name)=>name,getAttribLocation:()=>0,
  createBuffer:()=>++num,getShaderParameter:()=>true,getProgramParameter:()=>true,isContextLost:()=>false
 },{get:(o,k)=>o[k]??(()=>{})});
 const gfx={getContext:()=>gl,addEventListener(){}};
 const canvas={width:450,height:320,dataset:{},ownerDocument:{createElement:()=>gfx}};
 const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})});
 const view=createRealm3d(canvas);
 assert(view.draw(ctx,cold,hero,cam,null,new Map(),1,cold.time));
 assert(view.draw(ctx,cold,hero,cam,null,new Map(),1.25,cold.time));
 assert(log.length===2&&log[1][0]>log[0][0],'all visible sea has advancing shader time even on a cold map with no active wave cells');
 assert(sources.some(k=>k.includes('oceanWave(surface.xy')));
 assert(!cold.waterMotion,'global sea does not fabricate local wave packets');
 assert(buffers.filter(k=>k===gl.DYNAMIC_DRAW).length>0);
}
console.log('PASS: world-coordinate ocean animation without a nearby hero or water packet, smooth chart seams and host clock, wet terrain clipping and downhill-only conserved runoff.');
