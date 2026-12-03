import assert from 'node:assert/strict';
import {createRealm,enableDirector} from './public/realms/sim.mjs';
import {createRealm3d} from './public/realms/render3d.mjs';
import {drawRealm} from './public/realms/render.mjs';
import {waterBlend,waterBlendDuration,waterRenderHead} from './public/realms/terrain3d.mjs';

const s=createRealm(123,3),p=s.players[2];enableDirector(s);
p.vision={'0,0':Array(16).fill(65535)};Object.assign(p,{x:12,y:.5});
s.voxelWater={'11,0':5,'12,0':5,'13,0':3};
const traces=[],phases=[],shaders=[];
let serial=0;
const gl=new Proxy({STATIC_DRAW:35044,DYNAMIC_DRAW:35048,STREAM_DRAW:35040,
 createBuffer:()=>++serial,
 bufferData:(_,data,usage)=>traces.push({data,usage}),
 uniform1f:(name,value)=>{if(name==='phase')phases.push(value);},
 getUniformLocation:(_,name)=>name,getAttribLocation:()=>0,
 shaderSource:(_,src)=>shaders.push(src),
 createShader:()=>({}),createProgram:()=>({}),getShaderParameter:()=>true,getProgramParameter:()=>true,isContextLost:()=>false
},{get:(o,k)=>o[k]??(()=>{})});
const surface={getContext:()=>gl,addEventListener(){}},cam={x:12,y:.5,w:520,h:360,scale:26};
const stub2d=()=>new Proxy({},{
 get(o,k){if(k in o)return o[k];if(k==='createLinearGradient'||k==='createRadialGradient')return()=>({addColorStop(){}});return()=>{};}
});
const ctx=stub2d(),canvas={width:520,height:360,dataset:{},ownerDocument:{createElement:()=>surface}};
const renderer=createRealm3d(canvas),u=new Map();
const draw=t=>renderer.draw(ctx,s,p,cam,null,u,t,s.time);
assert(draw(1));assert.equal(canvas.dataset.backend,'webgl');
assert(shaders.some(v=>v.includes('if(depth<=0.)discard')),'water shader clips interpolating mesh against the fixed bank');
traces.length=0;
s.voxelWater={'10,0':1,'11,0':2,'12,0':8};
s.waterMotion={'11,0':{crest:.08,foam:.8,x:1,y:0}};s.waterRevision=(s.waterRevision??0)+1;s.waterMotionRevision=1;
draw(1.36);
const wet=traces.filter(v=>v.usage===gl.DYNAMIC_DRAW&&v.data.length%288===0);
assert(wet.length>=2,'both sides of the wet batch boundary receive endpoint geometry');
const row=(data,index)=>[...data.subarray(index,index+24)];
const endpoints=wet.map(({data})=>Array.from({length:data.length/24},(_,i)=>row(data,i*24)));
const seam=endpoints.map(e=>e.find(v=>v[0]===12&&v[1]===0)).filter(Boolean);
assert(seam.length===2&&seam[0][2]===seam[1][2]&&seam[0][3]===seam[1][3],'shared corner is welded for both endpoint meshes, across separate GPU batches');
const renderVerts=endpoints.flat();
const entering=renderVerts.find(v=>v[0]===10.5&&v[1]===.5);
const draining=renderVerts.find(v=>v[0]===13.5&&v[1]===.5);
assert(entering[2]<entering[4]&&entering[3]>entering[4],'a newly wetted cell rises through the ground mask instead of popping in');
assert(draining[2]>draining[4]&&draining[3]<draining[4],'a draining cell shrinks into its bed');
assert(entering[11]===0&&Math.abs(entering[15]-.1)<1e-6,'GPU blends a dry endpoint into a 10% opaque water block');
assert(Math.abs(draining[11]-.3)<1e-6&&draining[15]===0,'GPU opacity follows the disappearing water volume');
assert(shaders.some(v=>v.includes('gl_FragColor=vec4(color,fill)')),'fragment uses per-block opacity');
assert(phases.some(x=>x===0)&&phases.every(x=>x===0||x===1),'a packet begins at the previously visible surface');
traces.length=phases.length=0;
draw(1.50);assert(phases.some(x=>x>.4&&x<.6)&&phases.every(x=>x===1||x>.4&&x<.6));
assert(!traces.some(x=>x.usage===gl.DYNAMIC_DRAW||x.usage===gl.STATIC_DRAW),'display frames with new interpolation amounts upload no water or terrain');
draw(1.67);assert(phases.some(x=>x===1),'shader reaches the authoritative packet');
assert.equal(waterBlend(2,1,waterBlendDuration(2,1)),1);

const fills=[];
const flat=stub2d();
flat.fillRect=function(x,y,w,h){if(w===cam.scale&&typeof this.fillStyle==='string'&&this.fillStyle[0]==='#')fills.push([x,y,this.globalAlpha]);};
const classic={...canvas,ownerDocument:{createElement:()=>({getContext:()=>stub2d()})}};
const paint=t=>drawRealm(classic,flat,s,p,cam,null,u,t,s.time);
paint(2);
s.voxelWater={'10,0':1,'11,0':2,'12,0':8,'13,0':2};s.waterRevision++;
fills.length=0;paint(2.36);
const x=(13-cam.x)*cam.scale+cam.w/2;
assert(!fills.some(r=>r[0]===x&&r[2]>0),'new classic water is initially invisible');
fills.length=0;paint(2.5);
assert(fills.some(r=>r[0]===x&&r[2]>.08&&r[2]<.12),'Classic fades through the intermediate wet volume');
fills.length=0;paint(2.72);
assert(fills.some(r=>r[0]===x&&Math.abs(r[2]-.2)<1e-6),'Classic reaches the actual 20% fill');
assert.equal(flat.globalAlpha,1,'water fade does not leak to UI or objects');

const software={...canvas,dataset:{},ownerDocument:{createElement:()=>({getContext:()=>null})}};
const fallback=createRealm3d(software);
assert(fallback.draw(ctx,s,p,cam,null,u,3,s.time));s.voxelWater['11,0']=9;s.waterRevision++;
for(const t of [3.36,3.39,3.46,3.69])assert(fallback.draw(ctx,s,p,cam,null,u,t,s.time));
assert.equal(software.dataset.backend,'canvas');
let terrainPaints=0,cachedCopies=0,clipped=0,foreground=0;
const cachedCtx=stub2d(),layerCtx=stub2d();
cachedCtx.drawImage=()=>cachedCopies++;
cachedCtx.clip=()=>clipped++;
cachedCtx.fill=()=>foreground++;
layerCtx.fill=()=>terrainPaints++;
const cachedCanvas={...canvas,dataset:{},ownerDocument:{createElement:()=>({getContext:kind=>kind==='2d'?layerCtx:null})}};
const fast=createRealm3d(cachedCanvas),frame=t=>fast.draw(cachedCtx,s,p,cam,null,u,t,s.time);
assert(frame(4));assert(terrainPaints>50&&cachedCopies===1&&clipped===1&&foreground>0,'fallback caches static mesh and clips depth recovery over the changing scene');
const bakes=terrainPaints;
s.voxelWater['11,0']=5;s.waterRevision++;
assert(frame(4.36));assert(frame(4.45));cam.x+=.4;assert(frame(4.55));
assert.equal(terrainPaints,bakes,'waves and small camera moves reuse the same ground raster');
assert.equal(cachedCopies,4);
assert.equal(clipped,4);
// A one-layer sheet may take on a crest without visually turning into a spike.
const abrupt=createRealm(123,3);enableDirector(abrupt);
abrupt.voxelWater={'0,0':1};abrupt.waterMotion={'0,0':{crest:.06,lift:.3}};
const base=waterRenderHead({...abrupt,waterMotion:{}},0,0),tip=waterRenderHead(abrupt,0,0);
assert(Math.abs(tip-base-.06)<1e-8,'only conserved volume, not the old detail lift, raises the water surface');
console.log('PASS: GPU packet interpolation and welded cross-batch edges without frame uploads, wetting/draining masks, Classic fades, and bounded Canvas fallback.');

// Pose crosses an eight-tile Relief cache boundary while the same water
// stays on screen. It must retain its buffers and .8 fill, not turn opaque.
draw(4.3);draw(4.95);
traces.length=phases.length=0;
cam.x=16.2;draw(5);
assert(!traces.some(x=>x.usage===gl.DYNAMIC_DRAW),'unchanged wet tiles are kept on a camera bucket change');
assert(phases.length&&phases.every(x=>x===1),'settled water still uses the transparent fluid shader');
// Land and water enter fog together; an already-wet river is never faded
// up from dry as if it had just flooded.
s.voxelWater['16,0']=3;s.waterRevision++;
traces.length=0;draw(5.34);
assert(!traces.some(x=>x.data.includes(16.5)&&x.usage===gl.DYNAMIC_DRAW),'unexplored water has no mesh');
p.vision['1,0']=Array(16).fill(0);p.vision['1,0'][0]=1;p.fogRevision=1;
traces.length=0;draw(5.36);
const patch=traces.filter(x=>x.usage===gl.DYNAMIC_DRAW&&x.data.length%288===0);
const firstWet=patch.flatMap(({data})=>Array.from({length:data.length/24},(_,i)=>row(data,i*24))).find(v=>v[0]===16.5&&v[1]===.5);
assert(firstWet&&firstWet[2]>firstWet[4]&&Math.abs(firstWet[11]-.3)<1e-6,'newly revealed relief tile draws 30% fill immediately');
delete p.vision['1,0'];p.fogRevision++;paint(6);
p.vision['1,0']=Array(16).fill(0);p.vision['1,0'][0]=1;p.fogRevision++;
fills.length=0;paint(6.03);
const newX=(16-cam.x)*cam.scale+cam.w/2;
assert(fills.some(r=>r[0]===newX&&Math.abs(r[2]-.3)<1e-6),'Classic draws the same newly revealed water with terrain');
console.log('PASS: a moving Relief camera retains settled fluid, and newly revealed water is visible in both views on the first frame.');
