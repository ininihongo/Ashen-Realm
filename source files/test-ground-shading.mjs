import assert from 'node:assert/strict';
import {createRealm,enableDirector} from './public/realms/sim.mjs';
import {realmClimate,terrain} from './public/realms/world.mjs';
import {tileElevation,reliefHeight} from './public/realms/terrain3d.mjs';
import {makeGroundShading,drawRealm} from './public/realms/render.mjs';
import {createRealm3d} from './public/realms/render3d.mjs';

const s=createRealm(123,3),p=s.players[2];
enableDirector(s);
p.vision={'0,0':Array(16).fill(65535),'1,0':Array(16).fill(65535)};
Object.assign(p,{x:15.5,y:1.5});
const climate={...realmClimate(s),index:1,blendTo:1,blend:0,snowCover:0};
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const whole=makeGroundShading(s,climate);
const natural=whole(15.5,1.5,false),oldHeight=tileElevation(s,15,1),kind=terrain(s,15,1);
s.tileEarth={'15,1':19,'16,1':-9,'16,2':-6,'16,3':4};s.mapRevision=(s.mapRevision??0)+1;
const modified=makeGroundShading(s,climate);
const upland=modified(15.5,1.5,false);
assert.equal(terrain(s,15,1),kind,'the terrain class remains unchanged by the elevation edit');
assert(tileElevation(s,15,1)>oldHeight+1.8);
assert(distance(natural,upland)>.10&&upland[2]>natural[2],'raising one tile changes its soil to distinctly paler upland tones');
const across=[modified(15.5,1.5),modified(16,1),modified(16.5,1.5)];
assert(distance(across[0],across[1])<distance(across[0],across[2]));
assert(distance(across[2],across[1])<distance(across[0],across[2]));
assert.deepEqual(across[1],makeGroundShading(s,climate)(16,1),'a shared biome corner is deterministic');
const snow=makeGroundShading(s,{...climate,snowCover:1});
assert(snow(15.5,1.5).every((v,i)=>v>modified(15.5,1.5)[i]),'snow genuinely blends into the vertex color');

let serial=0,buffer=0,ground;
const gl=new Proxy({STATIC_DRAW:35044,DYNAMIC_DRAW:35048,STREAM_DRAW:35040,
 createBuffer:()=>++serial,bindBuffer:(_,id)=>{buffer=id;},
 bufferData:(_,data,usage)=>{if(usage===35044)ground={data,buffer};},
 createShader:()=>({}),createProgram:()=>({}),getShaderParameter:()=>true,getProgramParameter:()=>true,isContextLost:()=>false
},{get:(o,k)=>o[k]??(()=>{})});
const surface={width:0,height:0,getContext:()=>gl,addEventListener(){}};
let ramps=0,blends=0;
const contextFactory=()=>new Proxy({},{
 get(o,key){
  if(key in o)return o[key];
  if(key==='createLinearGradient')return()=>({addColorStop(){ramps++;}});
  if(key==='createRadialGradient')return()=>({addColorStop(){}});
  if(key==='createImageData')return(w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)});
  return()=>{};
 },
 set(o,key,value){if(key==='globalCompositeOperation'&&value==='lighter')blends++;o[key]=value;return true;}
});
const cam={x:15.5,y:1.5,scale:26,w:550,h:400},units=new Map(),ctx=contextFactory();
const canvas={width:550,height:400,dataset:{},ownerDocument:{createElement:()=>surface}};
const t0=performance.now(),renderer=createRealm3d(canvas);
assert(renderer.draw(ctx,s,p,cam,null,units,1,s.time));const gpuSetup=performance.now()-t0;
assert(ground?.data.length>3000);
const vertex=(x,y)=>{
 const picked=[];for(let i=0;i<ground.data.length;i+=6){
  const [a,b,z,r,g,v]=ground.data.subarray(i,i+6);
  if(a===x&&b===y&&Math.abs(z-reliefHeight(s,x,y))<1e-5)picked.push([r,g,v]);
 }
 return picked;
};
const seam=vertex(16,1);
assert(seam.length>=8&&seam.every(v=>distance(v,seam[0])<1e-7),'uploaded triangle vertices on both sides of a chunk seam carry exactly equal colors');
const distinct=[vertex(15.5,1.5)[0],seam[0],vertex(16.5,1.5)[0]];
assert(distinct.every(Boolean)&&distance(distinct[0],distinct[1])>.025&&distance(distinct[1],distinct[2])>.025,'actual WebGL shader inputs contain a real per-vertex blend, not one flat color');

const software={...canvas,dataset:{},ownerDocument:{createElement:()=>({getContext:()=>null})}};
assert(createRealm3d(software).draw(ctx,s,p,cam,null,units,1,s.time));
assert.equal(software.dataset.backend,'canvas');assert(blends>0&&ramps>=blends*6,'real software draw uses additive barycentric gradients and resets compositing');
assert.equal(ctx.globalCompositeOperation,'source-over');

let image,clipCount=0,classicSurfaces=0;
const classicCanvas={...canvas,ownerDocument:{createElement(){
 classicSurfaces++;
 const mock=contextFactory();
 mock.clip=()=>{clipCount++;};
 mock.putImageData=value=>{image=value;};
 return {getContext:()=>mock};
}}};
const begin=performance.now();
drawRealm(classicCanvas,ctx,s,p,cam,null,units,1,s.time);
const classicSetup=performance.now()-begin;
assert(image?.data.length>0&&clipCount>0&&classicSurfaces===2,'classic atlas uses a shaded raster clipped to exact explored tile boundaries');
assert(image.data.some((a,i)=>i%4===3&&a===0)&&image.data.some((a,i)=>i%4===3&&a===255),'fog stays unpainted in the raster');
const shades=new Set();
for(let i=0;i<image.data.length;i+=4)if(image.data[i+3])shades.add(image.data[i]*65536+image.data[i+1]*256+image.data[i+2]);
assert(shades.size>125,'classic terrain raster has real interpolated samples, not tile fills');
drawRealm(classicCanvas,ctx,s,p,cam,null,units,2,s.time);
assert.equal(classicSurfaces,2,'a still scene does not rebuild the shaded ground atlas');
console.log(`PASS: elevation-responsive material, shared vertex and chunk gradients, seasonal cover, actual GL buffers, software barycentric ramps, and fog-clipped cached Classic raster (512 seen tiles: mock GL ${gpuSetup.toFixed(0)}ms, Classic rebuild ${classicSetup.toFixed(0)}ms).`);
