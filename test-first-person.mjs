import assert from 'node:assert/strict';
import {perspectiveAxes,perspectiveRay,reliefProject,reliefUnproject,VIEW_NEAR} from './public/realms/terrain3d.mjs';
import {createRealm3d} from './public/realms/render3d.mjs';
import {createRealm,enableDirector} from './public/realms/sim.mjs';

const s=createRealm(123,3),p=s.players[2];enableDirector(s);
Object.assign(p,{x:.5,y:.5});p.vision={'0,0':Array(16).fill(65535),'-1,0':Array(16).fill(65535)};
const cam={x:p.x,y:p.y,h3:1.8,w:800,h:600,scale:26,fp:{yaw:.78,pitch:-.3,fov:Math.PI/3}};
const center=perspectiveRay(cam,400,300);
const q=reliefProject(cam,cam.x+center[0]*5,cam.y+center[1]*5,cam.h3+center[2]*5);
assert(Math.abs(q.x-400)<1e-7&&Math.abs(q.y-300)<1e-7&&Math.abs(q.forward-5)<1e-7);
const foot=reliefUnproject(s,cam,400,300,0);
assert(foot.hit&&Math.abs(foot.forward-cam.h3/-center[2])<.001);
assert(reliefProject(cam,cam.x-center[0],cam.y-center[1],cam.h3-center[2]).behind);
assert(reliefProject(cam,cam.x+center[0]*VIEW_NEAR/3,cam.y+center[1]*VIEW_NEAR/3,cam.h3+center[2]*VIEW_NEAR/3).behind);
const forward=perspectiveAxes(0,-1,cam.fp.yaw),right=perspectiveAxes(1,0,cam.fp.yaw);
assert(Math.abs(forward[0]*right[0]+forward[1]*right[1])<.001);
assert(Math.abs(Math.hypot(...perspectiveAxes(1,-1,cam.fp.yaw))-1)<.001);

const shaders=[],lenses=[],stream=[];
let serial=0;
const gl=new Proxy({STATIC_DRAW:1,DYNAMIC_DRAW:2,STREAM_DRAW:3,
 createBuffer:()=>++serial,bufferData:(_,data,usage)=>{if(usage===3)stream.push(data.length);},
 uniform2f:(name,x,y)=>{if(name==='perspective')lenses.push([x,y]);},
 getUniformLocation:(_,name)=>name,getAttribLocation:()=>0,shaderSource:(_,src)=>shaders.push(src),
 createShader:()=>({}),createProgram:()=>({}),getShaderParameter:()=>true,getProgramParameter:()=>true,isContextLost:()=>false
},{get:(o,k)=>o[k]??(()=>{})});
const surface={getContext:()=>gl,addEventListener(){}};
const ctx=new Proxy({}, {get(o,k){if(k in o)return o[k];if(k==='createLinearGradient')return ()=>({addColorStop(){}});return ()=>{};}});
const canvas={width:800,height:600,dataset:{},ownerDocument:{createElement:()=>surface}};
s.voxelWater={'2,0':7};
const renderer=createRealm3d(canvas);
assert(renderer.draw(ctx,s,p,cam,null,new Map(),1));
assert.equal(canvas.dataset.backend,'webgl');
assert(shaders.filter(src=>src.includes('projectRealm')).length===2,'solid and liquid passes use the same true perspective lens');
assert(lenses.length>=2&&lenses.every(x=>x[1]>0),'WebGL enables perspective for solids and water');
assert.equal(stream.at(-1),0,'first-person eye does not draw a mesh of its own hero');
delete cam.fp;lenses.length=0;
assert(renderer.draw(ctx,s,p,cam,null,new Map(),1.06));
assert(stream.at(-1)>0&&lenses.every(x=>x[1]===0),'returning to the overhead view restores the local hero and normal lens');
const fallback={...canvas,dataset:{},ownerDocument:{createElement:()=>({getContext:()=>null})}};
cam.fp={yaw:0,pitch:-.29,fov:Math.PI/3};
assert(createRealm3d(fallback).draw(ctx,s,p,cam,null,new Map(),3));
assert.equal(fallback.dataset.backend,'canvas','software Relief still has a perspective view');

process.env.EMBER_SELFTEST='1';
const {handler,DB}=await import('./worker/preview.mjs');
const env={DB,ASHEN_SELF_HOSTED:true};
const route=body=>handler.fetch(new Request('https://angle-fixture.example/api/realms',{method:'POST',
 headers:{'content-type':'application/json','oai-authenticated-user-id':'angle-fixture'},body:JSON.stringify(body)}),env).then(r=>r.json());
const nativeTime=Date.now;let clock=1_822_000_040_000;Date.now=()=>clock;
try{
 const first=await route({action:'create'});assert(first.ok,first.error);const previous=first.world.players[2];
 clock+=180;
 const aim=[Math.cos(.37),Math.sin(.37)],angle=await route({action:'status',key:first.key,aim,
  motion:{id:'perspective-vector-1',active:true,path:[[...perspectiveAxes(0,-1,.37),86]]}});
 assert(angle.ok,angle.error);assert.equal(angle.ack,'perspective-vector-1');
 const next=angle.world.players[2],dx=next.x-previous.x,dy=next.y-previous.y;
 assert(dx>0&&dy>0&&Math.abs(Math.atan2(dy,dx)-.37)<.015,'authoritative motion follows an arbitrary forward bearing');
 assert(Math.abs(next.aimX-aim[0])<.001);
 clock+=180;
 const impossible=await route({action:'status',key:first.key,motion:{id:'bad-vector',active:true,path:[[1.5,0,86]]}});
 assert.notEqual(impossible.ack,'bad-vector');
}finally{Date.now=nativeTime;}
console.log('PASS: perspective ray and clipping, true perspective solids/water, no own-hero mesh, software fallback, and authoritative fractional movement.');
