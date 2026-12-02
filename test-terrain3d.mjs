import assert from 'node:assert/strict';
import {createRealm,enableDirector,applyRealm} from './public/realms/sim.mjs';
import {groundHeight} from './public/realms/world.mjs';
import {CUBE_HEIGHT,ROOM_HEIGHT,tileElevation,reliefDiamond,joinedCorner,reliefHeight,reliefProject,reliefUnproject,emitReliefTile,screenShift3d,stitchedRelief} from './public/realms/terrain3d.mjs';
const close=(a,b,e=1e-6)=>assert(Math.abs(a-b)<e,`${a} != ${b}`);
const s=createRealm(123,3),p=s.players[2];enableDirector(s);
assert.equal(CUBE_HEIGHT,1);assert.equal(ROOM_HEIGHT,2);
const alone=reliefDiamond(s,0,0,false);assert.equal(new Set(alone.map(v=>v[2])).size,1);
const a=reliefDiamond(s,0,0),b=reliefDiamond(s,1,0);
assert.deepEqual(a[1],b[0]);assert.deepEqual(a[2],b[3]);
assert.equal(a.length,5);
const stitched=stitchedRelief(s,[{x:0,y:0},{x:1,y:0}]);
assert.equal(stitched.vertices.length,8,'two tile centers plus six welded corners');
assert.equal(stitched.faces.length,8);
assert.equal(stitched.faces[0].b,stitched.faces[4].a);
close(a[0][2],joinedCorner(s,0,0));
close(reliefHeight(s,1,.4),reliefHeight(s,1-1e-8,.4));
const tris=[];const mesh={tri(...f){tris.push(f)}};
emitReliefTile(mesh,s,0,0,'#728864');assert.equal(tris.length,4);
const cam={x:0,y:0,h3:1,w:830,h:610,scale:37};
const corners=alone.slice(0,4).map(v=>reliefProject(cam,...v));
assert.equal(corners[0].x,corners[2].x);
assert.equal(corners[1].y,corners[3].y);
for(const [x,y] of [[.51,.46],[-2.44,1.7],[5.38,-4.21]]){
 const h=reliefHeight(s,x,y),v=reliefProject(cam,x,y,h);
 const exact=reliefUnproject(s,cam,v.x,v.y,h),ray=reliefUnproject(s,cam,v.x,v.y);
 close(exact.x,x);close(exact.y,y);close(ray.x,x,.002);close(ray.y,y,.002);
}
const shift=screenShift3d(cam,30,-22);
const q0=reliefProject(cam,0,0,1),q1=reliefProject(cam,shift.x,shift.y,1);
close(q1.x-q0.x,30);close(q1.y-q0.y,-22);
Object.assign(p,{x:.5,y:.5});
const before=tileElevation(s,0,0);
assert(applyRealm(s,2,{action:'earth',mode:'dig',x:0,y:0}).ok);
const after=tileElevation(s,0,0);close(before-after,.1);close(after,groundHeight(s,.5,.5));
assert.deepEqual(reliefDiamond(s,0,0)[1],reliefDiamond(s,1,0)[0]);
for(const cell of [[.51,.50],[.5,.65],[.95,.89]]){
 const [x,y]=cell,v=reliefProject(cam,x,y,reliefHeight(s,x,y)),pt=reliefUnproject(s,cam,v.x,v.y);
 close(pt.x,x,.002);close(pt.y,y,.002);
}
console.log('PASS: 1:2 scale, single diamond and shared terrain edges, orthographic rays, pan axes, live shovel deformation, and exact terrain selection.');
const {createRealm3d}=await import('./public/realms/render3d.mjs');
let fills=0,labels=[];
const canvas={width:830,height:610,dataset:{},ownerDocument:{createElement:()=>({getContext:()=>null})}};
const ctx=new Proxy({},{
 get(o,key){if(key in o)return o[key];
  if(key==='fill')return()=>fills++;
  if(key==='fillText')return label=>labels.push(label);
  if(key==='createLinearGradient'||key==='createRadialGradient')return()=>({addColorStop(){}});
  return()=>{};
 }
});
const r=createRealm3d(canvas);
assert(r.draw(ctx,s,p,cam,{x:.5,y:.5},new Map(),5,s.time));
assert.equal(canvas.dataset.backend,'canvas');
assert(fills>50&&labels.includes('YOU'),'software mode still draws real mesh faces and a hero, not the flat map');
console.log('PASS: no-WebGL backend draws the same relief mesh and characters.');
