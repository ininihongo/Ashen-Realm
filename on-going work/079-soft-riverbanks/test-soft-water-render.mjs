import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const roots=process.argv.length>2?process.argv.slice(2):['docs/realms','host/public/realms'];
const noop=()=>{};
const ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]??noop});
for(const root of roots){
 const folder=resolve(root),uri=pathToFileURL(folder+'/');
 const mod=f=>import(new URL(f+'.mjs',uri));
 const {smoothWaterOpacity:alpha,smoothWaterFeather:fade,smoothWaterRGB:color,waterFacets,waterDiamond,reliefVertical,joinedWaterCorner}=await mod('terrain3d');
 const {createRealm3d}=await mod('render3d'),{createRealm}=await mod('sim');
 const {distanceFog}=await mod('distance-fog');
 assert.equal(alpha(0),0);
 assert.equal(fade(.001),0);assert(fade(.015)>0&&fade(.015)<.5);assert.equal(fade(.060),1);
 for(const [a,b] of [[.015,.03],[.03,.06],[.06,.18],[.18,1],[1,4]]){
  assert(alpha(b)>alpha(a)&&alpha(b)<1,'gradual wet-side transparency, even at depth');
  assert(color(b).every((n,i)=>n<=color(a)[i]),'deeper water does not lighten');
 }
 const s=createRealm(1234,5),p=s.players[2];
 const H=2.5,flat=waterDiamond(s,0,0,()=>H,()=>H*reliefVertical(s));
 assert(flat.every(q=>q[2]===H*reliefVertical(s)),'no fake per-voxel crown on a calm water plane');
 assert.equal(joinedWaterCorner(s,0,0,(_,y)=>y<0?H:null),H*reliefVertical(s),'uninterrupted shoreline has no downward per-corner penalty');
 const dry=[[0,0,.4],[1,0,.4],[1,1,-.3],[0,1,-.3],[.5,.5,-.1]],pool=dry.map(([x,y])=>[x,y,.15]);
 const collect=(water,bands)=>{
  const result=[],mesh={waterTri:(...q)=>result.push(q),tri(){throw Error('surface ribbons are no longer painted');}};
  return [waterFacets(mesh,0,0,water,dry,.7,bands,2,true,0,true),result];
 };
 const line={u:1,v:0,start:-.4,end:.4,lo:-.4,hi:.4,strength:1,current:true};
 const base=collect(pool,[]),withBands=collect(pool,[line,{...line,current:false}]);
 assert.deepEqual(base,withBands,'no former foam or current overlay is painted even on an explicitly marked world tile');
 assert(base[1].flat().some(p=>p[3]===0));assert(base[1].flat().every(p=>p[3]>=0));
 assert.equal(collect(pool.map(([x,y])=>[x,y,-3]),[])[0],0,'fully dry area is clipped');

 const X=-62,Y=-149,key=X+','+Y;
 Object.assign(p,{x:X+.5,y:Y+.5,vision:{},fogRevision:1});
 for(let y=-11;y<=-8;y++)for(let x=-6;x<=-3;x++)p.vision[x+','+y]=Array(16).fill(65535);
 Object.assign(s,{buildings:{},people:{},foes:{},drops:{},waterFeeds:{},voxelWater:{[key]:6},
  waterMotion:{[key]:{crest:0,foam:0,flow:0,x:0,y:0}},waterRevision:1,waterMotionRevision:1});
 let uploads=0,shader='',vertices=[];
 const gl=new Proxy({
  DYNAMIC_DRAW:1,STATIC_DRAW:2,STREAM_DRAW:3,
  getUniformLocation:(_,name)=>name,getAttribLocation:(_,name)=>name,
  createBuffer:()=>({}),getShaderParameter:()=>true,getProgramParameter:()=>true,isContextLost:()=>false,
  shaderSource:(_,s)=>{if(s.includes('softBloom'))shader=s;},
  vertexAttribPointer:(name,size,type,normalized,stride,off)=>{if(name==='surface'){assert.equal(stride,36);assert.equal(size,4);}},
  bufferData:(_,data,usage)=>{if(usage===1){assert.equal(data.length%9,0);vertices.push(data);uploads++;}},
 },{get:(o,k)=>o[k]??noop});
 const canvas={width:500,height:300,dataset:{},ownerDocument:{createElement:()=>({getContext:()=>gl,addEventListener:noop})}};
 for(const fp of [null,{yaw:0,pitch:-.10,fov:1.1}]){
  const cam={x:p.x,y:p.y,w:500,h:300,scale:27,fp,mist:distanceFog('low',p.x,p.y,27,!!fp)};
  const view=createRealm3d(canvas),draw=(t)=>assert(view.draw(ctx,s,p,cam,null,new Map(),t,s.time));
  draw(1);
  assert.equal(canvas.dataset.backend,'webgl');
  assert(shader.includes('softBloom(waterPos/8.)')&&shader.includes('smoothstep(0.003,0.053,column)'));
  assert(!shader.includes('foam')&&!shader.includes('riverSpeed')&&!shader.includes('thread'),'no legacy line primitives in WebGL');
  assert(vertices.at(-1)?.length,'the actual renderer uploaded fluid in this camera');
  const before=uploads;
  Object.assign(s.waterMotion[key],{foam:1,flow:.9,x:1,y:1});s.waterMotionRevision++;
  draw(1.1);assert.equal(uploads,before,'foam and flow direction metadata cannot draw or rebuild a rendered line');
  s.waterMotion[key].crest+=.12;s.waterMotionRevision++;
  draw(1.2);assert(uploads>before,'real fluid surface elevation still moves');
 }
 // Exercise the same Classic raster pass, with a context that refuses strokes.
 const path=new URL('render.mjs',uri);
 const code=readFileSync(path,'utf8')
  .replace(/from ["'](\.\/[^"']+)["']/g,(_,f)=>'from '+JSON.stringify(new URL(f,path).href))
  .replace('function drawMovingWater(','export function drawMovingWater(');
 const {drawMovingWater}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 const paints=[];
 const classic=new Proxy({stroke(){throw Error('Classic water painted a line');},
  fillRect(){paints.push(this.globalAlpha);},createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]??noop});
 const atlas={parts:new Set(),copied:new Set()};
 for(let patch=1;patch<=32;patch++)atlas.parts.add(Math.floor(X/patch)*patch+','+Math.floor(Y/patch)*patch);
 const cam={x:p.x,y:p.y,w:500,h:300,scale:27};
 drawMovingWater({},classic,s,p,cam,2,atlas);
 assert(paints.length>0&&paints.every(a=>a>0&&a<=1),'Classic still renders a wet patch with no directional strokes');
 console.log('PASS',root,': smooth and transparent optical depth, wet-side feather, calm joins, no foam/flow strokes, live crests (Orthographic, first person, Classic).');
}
