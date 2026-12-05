import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sceneryAnchor,sceneryDetail,sceneryOuterEligible,sceneryRanges,SCENERY_LOD_MARGIN} from './public/realms/render3d.mjs';
import {classicRichArt} from './public/realms/render.mjs';
import {createRealm,enableDirector} from './public/realms/sim.mjs';
import {cellKey} from './public/realms/world.mjs';
import {distanceFog} from './public/realms/distance-fog.mjs';

const faint=.001;
for(const [low,software] of [[false,false],[true,false],[false,true],[true,true]]){
 const modest=low||software;
 const before=modest?{rich:8,detail:13,outer:19,extra:18,drop:14}:{rich:10,detail:16,outer:26,extra:36,drop:20};
 const bands=sceneryRanges(low,software,true);
 for(const type of ['rich','detail','outer','drop'])assert.equal(bands[type],before[type]*2);
 assert.equal(bands.extra,before.extra,'far-detail quota does not grow with its reach');
 assert.equal(sceneryRanges(low,software,false).rich,0,'maps still disable rich models far out');
 const {rich,detail,outer,drop}=bands;
 const level=(d,prior=0)=>sceneryDetail(d*d,prior,rich,detail);
 assert.equal(level(rich),2);
 assert.equal(level(rich+faint),1);
 assert.equal(level(rich+6,2),2);
 assert.equal(level(rich+6+faint,2),rich+6+faint<=detail+6?1:0);
 assert.equal(level(detail),1);
 assert.equal(level(detail+faint),0);
 assert.equal(level(detail+6,1),1);
 assert.equal(level(detail+6+faint,1),0);
 assert(sceneryOuterEligible(outer**2,0,outer));
 assert(!sceneryOuterEligible((outer+faint)**2,0,outer));
 assert(sceneryOuterEligible((outer+6)**2,3,outer));
 assert(!sceneryOuterEligible((outer+6+faint)**2,3,outer));
 assert.equal(sceneryDetail(drop*drop,0,0,drop),1);
 assert.equal(sceneryDetail((drop+faint)**2,0,0,drop),0);
 assert.equal(sceneryDetail((drop+6)**2,1,0,drop),1);
 assert.equal(sceneryDetail((drop+6+faint)**2,1,0,drop),0);
 // No anchor jumps across a nearby chunk seam.
 for(const seam of [-16,0,16]){
  const old=sceneryAnchor(seam-.2);
  assert.equal(sceneryAnchor(seam+.2,old),old);
 }
}
assert.equal(SCENERY_LOD_MARGIN,6);
assert(!classicRichArt(7-faint));assert(classicRichArt(7));
assert(!classicRichArt(11.5-faint,true));assert(classicRichArt(11.5,true));
assert(!classicRichArt(8-faint,false,true));assert(classicRichArt(8,false,true));

// Exercise the actual render path where scenery and drop meshes are requested
// with a test-only probe; production modules are not instrumented.
const uri=new URL('./public/realms/render3d.mjs',import.meta.url);
const source=readFileSync(uri,'utf8')
 .replace(/from ["'](\.\/[^"']+)["']/g,(_,ref)=>'from '+JSON.stringify(new URL(ref,uri).href))
 .replace("  if(n!=='sapling'||node.growth==null)addLandscapeModel","  globalThis.lodProbe({kind:n,x,y,detail});\n  if(n!=='sapling'||node.growth==null)addLandscapeModel")
 .replace("   addWorldProp(scene,'drop',o,realmVisualHeight(s,o),close?1:0);","   globalThis.lodProbe({kind:'drop',id,x:o.x,y:o.y,detail:close?1:0});\n   addWorldProp(scene,'drop',o,realmVisualHeight(s,o),close?1:0);");
const {createRealm3d}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const pings=[];globalThis.lodProbe=q=>pings.push(q);
const s=createRealm(123,3),p=s.players[2];enableDirector(s);
Object.assign(p,{x:4.5,y:4.5});
for(let y=0;y<16;y++)for(let x=-16;x<64;x++)s.nodes[cellKey(x,y)]={kind:'clear',ready:0};
for(let x=-1;x<4;x++)p.vision[cellKey(x,0)]=Array(16).fill(65535);
for(const [x,y] of [[16,4],[31,4],[48,4],[24,-2]])s.nodes[cellKey(x,y)]={kind:'stone',ready:0};
s.drops.near={id:'near',x:31.5,y:4.5,pack:{stone:2}};
s.drops.hidden={id:'hidden',x:31.5,y:-1.5,pack:{stone:2}};
s.drops.foggy={id:'foggy',x:48.5,y:4.5,pack:{stone:2}};
const gl=new Proxy({
 DYNAMIC_DRAW:1,STATIC_DRAW:2,STREAM_DRAW:3,
 getUniformLocation:(_,name)=>name,getAttribLocation:()=>0,
 createBuffer:()=>({}),getShaderParameter:()=>true,getProgramParameter:()=>true,isContextLost:()=>false
},{get:(o,k)=>o[k]??(()=>{})});
const canvas={width:1600,height:1000,dataset:{},ownerDocument:{createElement:()=>({
 getContext:()=>gl,addEventListener(){}
})}};
const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})});
for(const fp of [null,{yaw:0,pitch:0,fov:1.1}]){
 const cam={x:p.x,y:p.y,w:1600,h:1000,scale:25,fp};
 pings.length=0;
 const target={...canvas,dataset:{}};
 const view=createRealm3d(target);
 assert(view.draw(ctx,s,p,cam,null,new Map(),1,s.time));
 while(Number(target.dataset.reliefPending))assert(view.draw(ctx,s,p,cam,null,new Map(),1,s.time));
 const get=(x)=>pings.find(q=>q.kind==='stone'&&q.x===x&&q.y===4);
 assert.equal(get(16)?.detail,2,'rich scenery at a distance beyond the previous rich limit');
 assert.equal(get(31)?.detail,1,'normal scenery detail extends beyond the previous outer limit');
 assert.equal(pings.find(q=>q.id==='near')?.detail,1,'sculpted drop remains at a distance beyond its previous limit');
 assert(!pings.some(q=>q.id==='hidden'||q.x===24&&q.y===-2),'LOD never reveals uncharted tiles');
 pings.length=0;
 cam.mist=distanceFog('low',p.x,p.y,cam.scale,!!fp);
 assert(view.draw(ctx,s,p,cam,null,new Map(),1.1,s.time));
 assert(!get(48)&&!pings.some(q=>q.id==='foggy'),'the low-power fog and culling remain in force');
}
delete globalThis.lodProbe;
console.log('PASS: exact 2× LOD ranges and release hysteresis, unchanged far quotas, Classic sprite thresholds, real orthographic/first-person draw branches, and unchanged fog/explored checks.');
