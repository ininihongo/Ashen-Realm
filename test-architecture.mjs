import assert from 'node:assert/strict';
import {BUILD} from './public/realms/rules.mjs';
import {architectureBounds,architectureOutline,architectureContains,architectureWallAt,architectureStyle,entranceSign} from './public/realms/architecture.mjs';
import {addBuildingModel,architectureFurnishings} from './public/realms/assets3d.mjs';
import {createRealm,enableDirector,blocked,inRoom,doorPoint} from './public/realms/sim.mjs';
import {drawRealm} from './public/realms/render.mjs';
import {createRealm3d,RealmMesh} from './public/realms/render3d.mjs';

const types=Object.keys(BUILD).filter(k=>k!=='flag'),housing=new Set(['tent','hovel','house','home']);
const s=createRealm(123,3);enableDirector(s);
const fixtures=Object.fromEntries(types.map(type=>[type,{id:type,type,x:6.5,y:6.5,radius:BUILD[type][2],hp:100,angle:.69,door:{open:true,hp:45}}]));
const polyInset=new Set(),roofs=new Set(),furnishings=new Set(),silhouettes=new Set(),furnished=new Set();
for(const b of Object.values(fixtures)){
 const {w,h,cut}=architectureBounds(b),out=architectureOutline(b),sign=entranceSign(b);
 assert.equal(sign.label,BUILD[b.type][0],b.type+' uses the construction name, not a generic marker');
 assert(sign.u>w&&Math.abs(sign.v)<h&&sign.z>0,'sign hangs outside entrance, beside face');
 assert(!architectureContains({w,h,cut},sign.u,sign.v));
 assert.equal(entranceSign({...b,hp:0}),null);
 assert.equal(entranceSign({...b,buried:true}),null);
 assert(!architectureWallAt({w,h,cut},w,0,true),'door threshold open at centre');
 assert(architectureWallAt({w,h,cut},w,0,false),'closed door blocks centre');
 assert(architectureContains({w,h,cut},0,0));
 assert(!architectureContains({w,h,cut},w+.01,0));
 polyInset.add(out.length);
 const local=(u,v)=>({x:b.x+u*Math.cos(b.angle)-v*Math.sin(b.angle),y:b.y+u*Math.sin(b.angle)+v*Math.cos(b.angle)});
 for(let i=1;i<out.length;i++){
  const [u,v]=out[i],[x,y]=out[(i+1)%out.length];
  const side=local((u+x)/2,(v+y)/2);
  s.buildings={[b.id]:b};assert(blocked(s,side.x,side.y),b.type+' has collision along its drawn wall');
 }
 const door=doorPoint(b);
 assert(!blocked(s,door.x,door.y),b.type+' entrance is traversable');
 const justIn=doorPoint(b,-.17);assert(inRoom(b,justIn.x,justIn.y),b.type+' has a walk-in room');
 if(cut){
  const corner=local(w-.007,h-.007);assert(!inRoom(b,corner.x,corner.y),b.type+' outside corner is not treated as part of the room');
 }
 const plan=housing.has(b.type)?{stories:b.type==='home'?3:b.type==='house'?2:1,variant:0,ramps:[]}:null;
 roofs.add(architectureStyle(b,plan).roof);
 const rows=architectureFurnishings(b,0,plan);
 assert(rows.length>=3,b.type+' should not have an empty or generic room');
 furnishings.add(rows.map(row=>row.kind).join('/'));
 const outside=new RealmMesh(),inside=new RealmMesh();
 addBuildingModel(outside,b,10,null,plan,.17);addBuildingModel(inside,b,10,0,plan,0);
 for(const m of [outside,inside]){
  assert(m.values.length>90,b.type+' has a valid mesh');
  assert(m.values.every(Number.isFinite),b.type+' has finite mesh geometry');
 }
 silhouettes.add(outside.values.filter((_,i)=>i%6<3).join(' '));furnished.add(inside.values.join(' '));
}
assert(polyInset.has(4)&&polyInset.has(8),'profile shapes actually include nonrectangular walls');
assert(roofs.size>=10,'a broad set of roof forms is used');
assert(furnishings.size>=23&&silhouettes.size===types.length&&furnished.size===types.length);
assert.equal(entranceSign({type:'flag',hp:1}),null,'a flag has no door, and needs no entrance sign');
for(const kind of ['hovel','house','home']){
 const b=fixtures[kind],models=new Set();
 for(let variant=0;variant<4;variant++){
  const m=new RealmMesh();addBuildingModel(m,b,0,null,{variant,stories:2,ramps:[]});
  models.add(m.values.join(' '));
 }
 assert.equal(models.size,4,b.type+' seeded plans give four different exteriors');
}
{
 const p=s.players[2],b=fixtures.smith;Object.assign(p,doorPoint(b,1.4));p.vision={'0,0':Array(16).fill(65535)};
 s.buildings={smith:b};
 let writes=[];
 const context=()=>new Proxy({},{
  get(o,k){
   if(k in o)return o[k];
   if(k==='createImageData'||k==='putImageData')return undefined;
   if(k==='createLinearGradient'||k==='createRadialGradient')return()=>({addColorStop(){}});
   if(k==='measureText')return a=>({width:String(a).length*7});
   if(k==='fillText')return (a,x,y)=>writes.push({a,x,y});
   return ()=>{};
  }
 });
 const canvas={width:520,height:380,dataset:{},ownerDocument:{createElement:()=>({getContext:()=>context()})}};
 const cam={x:6.5,y:6.5,w:520,h:380,scale:30},ctx=context(),units=new Map(),sign=entranceSign(b);
 drawRealm(canvas,ctx,s,p,cam,null,units,1);
 assert(writes.some(w=>w.a==='Blacksmith'&&Math.abs(w.x-(260+(sign.x-cam.x)*30))<.001),'Classic paints full label at projected entrance');
 writes=[];const relief=createRealm3d(canvas);
 assert(relief.draw(ctx,s,p,cam,null,units,1));
 assert(writes.some(w=>w.a==='Blacksmith'&&w.x>0&&w.y>0),'Relief paints readable text at the real projected sign');
 b.hp=0;for(const draw of [()=>drawRealm(canvas,ctx,s,p,cam,null,units,1),()=>relief.draw(ctx,s,p,cam,null,units,1)]){
  writes=[];draw();assert(!writes.some(w=>w.a==='Blacksmith'),'ruins do not hang a floating sign');
 }
}
console.log('PASS: all current workshops have named door plaques, distinctive meshes and furnished cutaways; rotated room walls align with polygon collision; Classic and Relief draw the real labels.');
