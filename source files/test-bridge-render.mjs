import assert from 'node:assert/strict';
import {drawRealm,drawClassicBridge} from './public/realms/render.mjs';
import {createRealm3d,realmVisualHeight} from './public/realms/render3d.mjs';
import {BRIDGE_TOP_BIAS,bridgeSurfaceFaces,bridgeRenderCell,reliefHeight,reliefProject,reliefUnproject,reliefCenter} from './public/realms/terrain3d.mjs';
import {createRealm,enableDirector} from './public/realms/sim.mjs';
import {cellKey,chunkAt,terrain,addRoadLink,realmClimate} from './public/realms/world.mjs';

const woodRoadColor=s=>{const t=Math.round(realmClimate(s).snowCover*14)/14*.39;return '#'+[151,101,78].map((v,i)=>Math.round(v+( [215,223,225][i]-v)*t).toString(16).padStart(2,'0')).join('');};
const flat={x:4.5,y:5.5,deck:true,height:3.4,width:.82,edges:[
 {x:4,y:5.5,width:.82,height:3.10},{x:5,y:5.5,width:.82,height:3.95}
]};
for(const kind of ["wood","stone"]){
 const b={...flat,kind},faces=bridgeSurfaceFaces(b);
 assert.equal(faces.length,4,"two top-only road ribbons, no model geometry");
 for(const [x,,h] of faces.flat()){
  const expected=x===b.x?b.height:b.edges.find(e=>e.x===x).height;
  assert.equal(h,expected+BRIDGE_TOP_BIAS,"every vertex is on the walking surface");
 }
 const corner={...b,edges:[b.edges[0],{x:5,y:6,width:.77,height:3.95}]};
 assert(bridgeSurfaceFaces(corner).some(f=>f[0][0]===b.x&&f[0][1]===b.y),"turns have a flush center join");
 const strokes=[],ctx=new Proxy({}, {get(o,k){if(k in o)return o[k];if(k==="stroke")return()=>strokes.push(o.strokeStyle);return()=>{};}});
 drawClassicBridge(ctx,{...b,hue:"#123456"},x=>40*x,y=>40*y,40);
 assert.deepEqual(strokes,["#123456","#123456"],"Classic uses only the road ink");
}
// Additional integration checks run against a genuine save/terrain fixture.
const scene=(s,p,cam)=>{
 let strokes=[],faces=0;
 const context=()=>new Proxy({},{
  get(o,k){
   if(k in o)return o[k];
   if(k==='createImageData'||k==='putImageData')return undefined;
   if(k==='createLinearGradient'||k==='createRadialGradient')return()=>({addColorStop(){}});
   if(k==='stroke')return()=>strokes.push(o.strokeStyle);
   if(k==='fill')return()=>faces++;
   return ()=>{};
  }
 });
 const canvas={width:cam.w,height:cam.h,dataset:{},ownerDocument:{createElement:()=>({getContext:key=>key==='2d'?context():null})}},ctx=context();
 drawRealm(canvas,ctx,s,p,cam,null,new Map(),1);
 const count2d=faces,relief=createRealm3d(canvas);
 assert(relief.draw(ctx,s,p,cam,null,new Map(),1));
 return {strokes,faces:faces-count2d};
};
{
 const s=createRealm(123,3);enableDirector(s);
 const p=s.players[2],x=10,y=8,key=cellKey(x,y),partner=cellKey(x+1,y);
 p.vision={'0,0':Array(16).fill(65535)};
 Object.assign(p,{x:x+.5,y:y+.5});
 // Broad recessed channel makes the entire sloped deck pickable. The
 // adjacent roads still touch the deck across shared cell boundaries.
 s.tileEarth={};for(let j=y-3;j<=y+4;j++)for(let i=x-4;i<=x+6;i++)s.tileEarth[cellKey(i,j)]=-21;
 s.roadBridges={[key]:1,[partner]:1};
 for(let i=x-1;i<=x+2;i++){
  s.roads[cellKey(i,y)]='wood';(s.roadTypes??={})[cellKey(i,y)]='major';
  if(i>x-1)addRoadLink(s,{x:i-1,y},{x:i,y});
 }
 s.voxelWater={[key]:1,[partner]:1};s.mapRevision++;
 const bridge=bridgeRenderCell(s,x,y),b=bridgeRenderCell(s,x+1,y);
 assert(bridge.deck&&b.deck);
 assert.equal(bridge.edges.find(e=>e.x===x+1).height,b.edges.find(e=>e.x===x+1).height,'joined boundary is welded at the same real height');
 const at=realmVisualHeight(s,p),cam={x:p.x,y:p.y,w:680,h:410,scale:31};
 assert(at>reliefHeight(s,p.x,p.y)+.52);
 cam.h3=reliefCenter(s,cam,p);assert.equal(cam.h3,at,'camera stays on the same deck as the character');
 const on={x:p.x+.18,y:p.y+.05},h=realmVisualHeight(s,on),point=reliefProject(cam,on.x,on.y,h),mapped=reliefUnproject(s,cam,point.x,point.y);
 assert(Math.hypot(mapped.x-on.x,mapped.y-on.y)<.003,'mouse ray hits the walkable deck rather than lower waterbed');
 const rel=scene(s,p,cam);
 assert(rel.strokes.includes(woodRoadColor(s)),'Classic draws the deck over the moving-water layer');
 const dry=JSON.parse(JSON.stringify(s));dry.roadBridges={};for(let i=x-1;i<=x+2;i++)dry.roads[cellKey(i,y)]='dirt';dry.mapRevision++;
 const dryVisuals=scene(dry,dry.players[2],cam);
 assert(rel.faces>0&&dryVisuals.faces>0,'software Relief draws both crossings and ordinary roads');
 assert(!dryVisuals.strokes.includes(woodRoadColor(s)),'deleting the crossing removes its raised presentation');
}
{
 const s=createRealm(123,4);enableDirector(s);
 const x=-45,y=79,p=s.players[2],[a,b]=chunkAt(x,y);
 Object.assign(p,{x:x+.5,y:y+.5,vision:{}});
 for(let j=b-1;j<=b+1;j++)for(let i=a-1;i<=a+1;i++)p.vision[cellKey(i,j)]=Array(16).fill(65535);
 assert.equal(terrain(s,x,y),'river');
 assert(!s.roadBridges?.[cellKey(x,y)],'ordinary world crossing has no explicit construction entry');
 const bridge=bridgeRenderCell(s,x,y);
 assert(bridge?.deck&&bridge.kind==='wood'&&bridge.edges.length>=2,'native road crossing has the same flat crossing surface');
 const cam={x:p.x,y:p.y,w:520,h:380,scale:26},visual=scene(s,p,cam);
 assert(visual.strokes.includes(woodRoadColor(s)),'native crossings stay visible over water');
}
console.log("PASS: flat road-only bridges in Relief and Classic, native crossings, and matching travel height and picking.");
