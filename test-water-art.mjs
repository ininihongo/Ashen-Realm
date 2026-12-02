import assert from 'node:assert/strict';
import {createRealm,enableDirector} from './public/realms/sim.mjs';
import {tileElevation,reliefHeight,RELIEF_VERTICAL,waterColor,waterOpacity,waterDiamond,reliefWater,waterFoamBands,waterRenderHead} from './public/realms/terrain3d.mjs';
import {createRealm3d} from './public/realms/render3d.mjs';
import {drawRealm} from './public/realms/render.mjs';

const s=createRealm(123,3),p=s.players[2];
enableDirector(s);
s.voxelWater={'0,0':4,'1,0':3,'30,0':2};
p.vision={'0,0':Array(16).fill(65535),'1,0':Array(16).fill(65535)};
Object.assign(p,{x:.5,y:.5});
const readFaces=(x,y,foam=true)=>{
 const tris=[];reliefWater({tri:(...f)=>tris.push(f)},s,x,y,undefined,null,null,foam);return tris;
};
const luma=hex=>{const n=parseInt(hex.slice(1),16);return .21*(n>>16)+.72*(n>>8&255)+.07*(n&255);};
assert.equal(waterColor(.1),waterColor(1),'fractional fill never changes the first block hue');
assert.equal(waterOpacity(.1),.1);assert.equal(waterOpacity(1),1);assert.equal(waterOpacity(5),1);
assert(luma(waterColor(1))>luma(waterColor(2))&&luma(waterColor(2))>luma(waterColor(5))+26);
const shallow=readFaces(0,0);
s.voxelWater['0,0']=20;
const deep=readFaces(0,0);
const light=tris=>tris.reduce((a,t)=>a+luma(t[3]),0)/tris.length;
assert(shallow.every(f=>Math.abs(f[4]-.4)<1e-8)&&deep.every(f=>f[4]===1),'Canvas faces carry fill opacity and full stacks stay opaque');
assert(light(shallow)>light(deep)+18,'the actual relief triangles shade deeper water darker');
s.voxelWater['0,0']=4;
const still=readFaces(0,0);
assert.deepEqual(still,readFaces(0,0,false),'still water has no foam');
const original=waterDiamond(s,0,0),other=waterDiamond(s,1,0);
s.waterMotion={'0,0':{crest:.15,foam:.9,x:1,y:0},'2,0':{crest:.2,foam:1,x:1,y:0}};
s.waterMotionRevision=1;
assert(waterRenderHead(s,0,0)>tileElevation(s,0,0)+.5);
assert.equal(waterRenderHead(s,2,0),null,'motion alone cannot wet a dry tile');
assert.deepEqual(readFaces(2,0),[]);
const rising=waterDiamond(s,0,0),adjacent=waterDiamond(s,1,0);
assert(Math.abs(rising[4][2]-original[4][2]-.15*RELIEF_VERTICAL)<1e-8,'crest raises the current diamond');
assert.deepEqual(rising[1],adjacent[0]);
assert.notDeepEqual(rising[1],other[0],'the moving crest also moves the shared corner');
const wild=readFaces(0,0),bare=readFaces(0,0,false),tints=new Set(bare.map(f=>f[3]));
const foam=wild.filter(f=>!tints.has(f[3]));
assert(foam.length>0&&foam.every(t=>luma(t[3])>light(bare)));
assert(foam.every(t=>t.slice(0,3).every(([x,y,z])=>z>reliefHeight(s,x,y)-1e-7&&x>=0&&x<=1&&y>=0&&y<=1)),'foam is thin geometry clipped to the wet surface');
assert(waterFoamBands(s,0,0).every(b=>b.u===1&&b.v===0&&b.hi>b.lo),'foam lies transverse to current');
s.waterMotion['0,0']={crest:-4,foam:0,x:-1,y:0};
assert(waterRenderHead(s,0,0)>tileElevation(s,0,0),'a trough does not erase stored water');
assert.equal(waterFoamBands(s,0,0).length,0,'foam disappears when physical state does');

let fills=0,foamStrokes=0;
const ctx=new Proxy({}, {get(o,key){
 if(key in o)return o[key];
 if(key==='fill')return()=>fills++;
 if(key==='stroke')return()=>{if(o.strokeStyle?.startsWith('rgba(228,248,239,'))foamStrokes++;};
 if(key==='createLinearGradient'||key==='createRadialGradient')return()=>({addColorStop(){}});
 return()=>{};
}});
const traces=[],surface={width:0,height:0,addEventListener(){}};
let serial=0,current=0;
const gl=new Proxy({STATIC_DRAW:35044,DYNAMIC_DRAW:35048,STREAM_DRAW:35040,
  createBuffer:()=>++serial,bindBuffer:(_,id)=>{current=id;},
  bufferData:(_,data,usage)=>traces.push({buffer:current,count:data.length,usage}),
  createShader:()=>({}),createProgram:()=>({}),getShaderParameter:()=>true,getProgramParameter:()=>true,isContextLost:()=>false
},{get:(o,k)=>o[k]??(()=>{})});
surface.getContext=()=>gl;
const rendererCanvas={width:550,height:400,dataset:{},ownerDocument:{createElement:()=>surface}};
const cam={x:.5,y:.5,scale:12,w:550,h:400};
const renderer=createRealm3d(rendererCanvas);
const draw=()=>renderer.draw(ctx,s,p,cam,null,new Map(),1,s.time);
assert(draw());assert.equal(rendererCanvas.dataset.backend,'webgl');
const first=traces.filter(x=>x.usage===gl.DYNAMIC_DRAW);
assert(first.length>=2,'distant wet areas have independent GPU batches');
traces.length=0;
s.waterMotion={'0,0':{crest:.1,foam:.9,x:1,y:0}};s.waterMotionRevision++;
assert(draw());
const waves=traces.filter(x=>x.usage===gl.DYNAMIC_DRAW);
assert(waves.length>0&&waves.length<first.length,'moving water only uploads neighboring wet batches');
assert(!traces.some(x=>x.usage===gl.STATIC_DRAW),'water revision never reuploads static terrain');
traces.length=0;assert(draw());
assert(!traces.some(x=>x.usage===gl.DYNAMIC_DRAW),'unchanged wave state does not reupload water');
const fallback=createRealm3d({...rendererCanvas,dataset:{},ownerDocument:{createElement:()=>({getContext:()=>null})}});
assert(fallback.draw(ctx,s,p,cam,null,new Map(),1,s.time));
assert(fills>50,'software backend also receives wet mesh');
let maps=0;
const flatCanvas={...rendererCanvas,ownerDocument:{createElement:()=>({getContext:()=>{maps++;return ctx;}})}};
drawRealm(flatCanvas,ctx,s,p,cam,null,new Map(),1,s.time);
assert(foamStrokes>0,'classic view paints physical foam bands');
foamStrokes=0;s.waterMotion={};s.waterMotionRevision++;
drawRealm(flatCanvas,ctx,s,p,cam,null,new Map(),1,s.time);
assert.equal(foamStrokes,0);
assert.equal(maps,1,'changing foam does not rebuild the classic ground atlas');
console.log('PASS: depth-shaded water triangles, shared moving diamond corners, physically gated foam, local GPU water updates, no underwater land coverage, software fallback and cached classic display.');
