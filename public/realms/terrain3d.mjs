import {groundHeight,cellKey,surfaceAt,waterTile,tideLevel,hash,mobileWaterDepth} from './world.mjs';

export const CUBE_HEIGHT=1,ROOM_HEIGHT=2,QUAD_TILT=.72;
const COS=Math.SQRT1_2,SIN=Math.SQRT1_2,RISE=Math.sqrt(1-QUAD_TILT**2);
export const projectedAxes=[COS,-SIN,SIN*QUAD_TILT,COS*QUAD_TILT,-RISE];
const centers=new WeakMap(),edges=new WeakMap();
function sampleCache(bank,s){
 const signature=[s.seed,s.mapRevision??0,s.atlas?.length??0,s.tileEarth,s.footpaths,s.earth];
 let value=bank.get(s);
 if(!value||signature.some((v,i)=>v!==value.signature[i])){
  value={signature,map:new Map()};bank.set(s,value);
 }
 if(value.map.size>24000)value.map.clear();
 return value.map;
}
export function tileElevation(s,x,y){
 const map=sampleCache(centers,s),key=cellKey(x,y);
 let h=map.get(key);
 if(h===undefined){h=groundHeight(s,x+.5,y+.5);map.set(key,h);}
 return h;
}
export function joinedCorner(s,x,y){
 const map=sampleCache(edges,s),key=cellKey(x,y);
 let h=map.get(key);
 if(h===undefined){
  const a=tileElevation(s,x-1,y-1),b=tileElevation(s,x,y-1),c=tileElevation(s,x,y),d=tileElevation(s,x-1,y);
  h=(a+b+c+d)*.25;map.set(key,h);
 }
 return h;
}
const mix=(a,b,t)=>a+(b-a)*t;
export function reliefHeight(s,x,y){
 const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;
 const h=tileElevation(s,a,b),dx=u-.5,dy=v-.5;
 if(Math.abs(dx)+Math.abs(dy)<1e-12)return h;
 if(Math.abs(dx)>=Math.abs(dy)){
  const q=a+(dx>0?1:0),t=.5+dy/(2*Math.abs(dx));
  return mix(h,mix(joinedCorner(s,q,b),joinedCorner(s,q,b+1),t),2*Math.abs(dx));
 }
 const q=b+(dy>0?1:0),t=.5+dx/(2*Math.abs(dy));
 return mix(h,mix(joinedCorner(s,a,q),joinedCorner(s,a+1,q),t),2*Math.abs(dy));
}
export function reliefDiamond(s,x,y,joined=true){
 const h=tileElevation(s,x,y),corner=(a,b)=>[a,b,joined?joinedCorner(s,a,b):h];
 return [corner(x,y),corner(x+1,y),corner(x+1,y+1),corner(x,y+1),[x+.5,y+.5,h]];
}
export function reliefProject(cam,x,y,height){
 const a=x-cam.x,b=y-cam.y,h=height-(cam.h3??0),z=cam.scale;
 return {x:cam.w*.5+(a*COS-b*SIN)*z,y:cam.h*.5+((a*SIN+b*COS)*QUAD_TILT-h*RISE)*z,depth:(a*SIN+b*COS)*RISE+h*QUAD_TILT};
}
// Inverse of the fixed 45-degree yaw, reduced to the integer vectors
// already accepted by the local prediction and multiplayer motion protocol.
export function keyboardWorldAxes(x,y,relief){
 if(!relief)return [x,y];
 return [Math.sign(x+y),Math.sign(y-x)];
}
export function screenShift3d(cam,x,y){
 const u=x/cam.scale,v=y/(cam.scale*QUAD_TILT);
 return {x:u*COS+v*SIN,y:-u*SIN+v*COS};
}
// Use the hero's plane, not a ray into distant hills. The orthographic
// projection of the heading then points to the cursor at any zoom.
export function pointerWorldAim(cam,hero,height,px,py,relief){
 const origin=relief?reliefProject(cam,hero.x,hero.y,height):{
  x:cam.w*.5+(hero.x-cam.x)*cam.scale,y:cam.h*.5+(hero.y-cam.y)*cam.scale
 };
 const dx=px-origin.x,dy=py-origin.y;
 if(Math.hypot(dx,dy)<Math.min(8,Math.max(2,cam.scale*.16)))return null;
 const delta=relief?screenShift3d(cam,dx,dy):{x:dx,y:dy};
 const l=Math.hypot(delta.x,delta.y);
 return [delta.x/l,delta.y/l];
}
export function reliefCenter(s,cam,eye){
 return reliefHeight(s,cam.x,cam.y)+(eye?.inside?(eye.houseHeight??0)*ROOM_HEIGHT:0);
}
export function reliefUnproject(s,cam,screenX,screenY,height=null){
 const u=(screenX-cam.w*.5)/cam.scale, v=(screenY-cam.h*.5)/cam.scale;
 const at=q=>{
  const rise=q-(cam.h3??0),a=(v+rise*RISE)/QUAD_TILT;
  return {x:cam.x+u*COS+a*SIN,y:cam.y-u*SIN+a*COS};
 };
 if(height!==null)return at(height);
 // A downward orthographic ray, nearest surface first. Bound the search by
 // simulation height limits; refined binary intersection keeps Shift-click precise.
 const top=(cam.h3??0)+11,bottom=(cam.h3??0)-11;
 let previous=top;
 for(let z=top;z>=bottom;z-=.40){
  const p=at(z);
  if(reliefHeight(s,p.x,p.y)>=z){
   let lo=z,hi=previous;
   for(let i=0;i<10;i++){const m=(lo+hi)*.5,o=at(m);if(reliefHeight(s,o.x,o.y)>=m)lo=m;else hi=m;}
   return at((lo+hi)*.5);
  }
  previous=z;
 }
 return at(cam.h3??0);
}
export function emitReliefTile(mesh,s,x,y,color,joined=true){
 const p=reliefDiamond(s,x,y,joined);
 for(let i=0;i<4;i++)mesh.tri(p[i],p[(i+1)%4],p[4],color);
 return p;
}
export function reliefWater(mesh,s,x,y,kind=surfaceAt(s,x,y)){
 const loose=mobileWaterDepth(s,x,y);
 if(!loose&&!waterTile(kind))return;
 const h=kind==='ocean'?tideLevel(s):tileElevation(s,x,y)+Math.max(kind==='river'?.1:0,loose);
 const z=h+.015,n=hash(s.seed,x,y,45),color=kind==='ocean'?(n>.58?'#245a71':'#24556d'):(n>.52?'#40838c':'#3a7a85');
 mesh.quad([x,y,z],[x+1,y,z],[x+1,y+1,z],[x,y+1,z],color);
}

// A connected region is one indexed topology. Shared corner IDs keep shoulders
// welded together, while each tile center remains independently diggable.
export function stitchedRelief(s,cells){
 const ids=new Map(),vertices=[],faces=[];
 const vertex=(key,pos)=>{
  let i=ids.get(key);
  if(i===undefined){i=vertices.length;ids.set(key,i);vertices.push(pos);}
  return i;
 };
 for(const {x,y,color} of cells){
  const q=reliefDiamond(s,x,y);
  const i=q.map((p,j)=>vertex((j===4?'mid:':'corner:')+cellKey(p[0],p[1]),p));
  for(let j=0;j<4;j++)faces.push({a:i[j],b:i[(j+1)%4],c:i[4],color});
 }
 return {vertices,faces};
}
