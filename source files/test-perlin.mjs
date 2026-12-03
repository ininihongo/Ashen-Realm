import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CURRENT_REALM_GEN,SIDE,annexWorld,baseNode,elevation,groundHeight,nearSites,perlinField,plateField,sitesFor,terrain} from './public/realms/world.mjs';
import {advanceRealm,createRealm,enableDirector} from './public/realms/sim.mjs';

const params=[442,27,188],cos=.8944271909999159,sin=.4472135954999579;
const field=(u,v=.44)=>{
 const [seed,span,salt]=params;
 const a=(u-(salt*.413%1))*span,b=(v-(salt*.271%1))*span;
 return perlinField(seed,cos*a-sin*b,sin*a+cos*b,span,salt);
};
for(const seam of [-8,-1,0,1,17]){
 const h=1e-4,z=field(seam),l=field(seam-h),ll=field(seam-h*2),r=field(seam+h),rr=field(seam+h*2);
 assert(Math.abs(l-r)<.001,'value stays continuous across positive and negative lattice boundaries');
 assert(Math.abs((z-l)/h-(r-z)/h)<.002,'first derivative joins across lattice boundaries');
 assert(Math.abs((z-2*l+ll)/(h*h)-(rr-2*r+z)/(h*h))<.03,'second derivative joins across lattice boundaries');
}
assert(Math.abs(field(-3.45)-field(256-3.45))>.01,'the lattice does not reuse a 256-cell tile');
const markWorld=(seed,gen)=>{
 const s={seed,settlementGen:gen},points=[];
 for(let i=-12;i<=12;i++){
  const x=i*41+7,y=i*17-5;
  points.push([terrain(s,x,y),elevation(s,x,y),baseNode(s,x,y),plateField(s,x/16,y/16).plate]);
 }
 return {points,sites:nearSites(s,0,0,175).map(q=>[q.name,q.x,q.y])};
};
const parseHash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const openGroves=[
 '2bffefc5e4ffbe3c0f2477f62304858abc477919be67ce533030157de6cb538b',
 '6f863e8aaee17917a854e23694573fffc0aadec28efab7502c090fcf87a5b428',
 '73ebf9278b3dc26be76d103acdb513cd66787dbded517a95b420e95be77138b7',
 'c115a149053a41e2ddee4d1f71f7d3462d8c456279c53df15efd471adbffd855',
];
assert.equal(CURRENT_REALM_GEN,5);
for(const [i,value] of openGroves.entries())assert.equal(parseHash(markWorld(123,i+1)),value,'older generator is unchanged');
assert.notDeepEqual(markWorld(123,4),markWorld(123,3),'same seed has a new landscape only with new generation');
assert.notDeepEqual(markWorld(123,4),markWorld(456,4),'new generator still depends on the seed');

for(const seed of [123,456,789,4711]){
 const gen=4,s={seed,settlementGen:gen},counts={},resources={};
 const coords=[];for(let y=-1900;y<=1900;y+=40)for(let x=-1900;x<=1900;x+=40)coords.push([x,y]);
 for(const [x,y] of coords){
  const kind=terrain(s,x,y),h=elevation(s,x,y);
  counts[kind]=(counts[kind]??0)+1;
  if(kind==='ocean')assert(h<0);else assert(h>=0);
  assert(Math.abs(h-elevation(s,x+1,y))<.31,'ground does not jump at a tile seam');
 }
 assert(counts.ocean>400&&counts.forest>250&&counts.peak>15&&counts.sand>70,'large tracts of sea, woodland, and mountain with coasts');
 let bushNear=0;
 for(let y=8;y<120;y++)for(let x=8;x<120;x++){
  const v=baseNode(s,x,y);if(!v)continue;
  resources[v]=(resources[v]??0)+1;
  if(v==='bush')neighbors:for(let b=-5;b<=5;b++)for(let a=-5;a<=5;a++){
   if(a*a+b*b<=25&&baseNode(s,x+a,y+b)==='tree'){bushNear++;break neighbors;}
  }
 }
 assert(resources.tree>50&&resources.bush>50&&resources.stone>30);
 assert(resources.tree+resources.bush+resources.stone<3400,'most cells are left open');
 assert(bushNear>=resources.bush*.80,'most bush pockets sit near a stand');
 const regional=nearSites(s,0,0,175);
 assert(regional.length>=18);
 for(const q of regional){
  assert.equal(sitesFor(s,q.cx,q.cy)?.id,q.id);
  assert(['grass','forest','sand','hill'].includes(terrain(s,q.x,q.y)));
 }
 const a=plateField(s,3.5,3.5),b=plateField(s,3.54,3.52);
 assert.notDeepEqual(a,plateField(seed,3.5,3.5,3));
 assert.equal(a.plate,b.plate);
 assert.equal(a.vx,b.vx);assert.equal(a.vy,b.vy);
}
for(const [hostGen,sourceGen] of [[3,4],[4,3],[4,5],[5,4]]){
 const source=createRealm(123,sourceGen),host=createRealm(456,hostGen);
 enableDirector(source);enableDirector(host);
 const points=[[-3,1],[3,1],[6,7],[11,-1],[-9,-13]],snap=(s,x,y)=>{
  const p=plateField(s,x/SIDE,y/SIDE);
  return [terrain(s,x,y),baseNode(s,x,y),groundHeight(s,x+.5,y+.5),p.vx,p.vy,p.stress];
 };
 const before=points.map(([x,y])=>snap(source,x,y)),r=annexWorld(host,source);
 assert(r.ok,r.message);
 const {x:dx,y:dy}=r.offset;
 const loaded=JSON.parse(JSON.stringify(host));
 assert.equal(loaded.atlas[0].gen,sourceGen);
 assert.deepEqual(points.map(([x,y])=>snap(loaded,x+dx,y+dy)),before,'an annex still uses its own generation after save reload');
}
{
 const s=createRealm(123,CURRENT_REALM_GEN);enableDirector(s);
 const q=nearSites(s,0,0,175).find(t=>t.kind==='town'||t.kind==='city');
 Object.assign(s.players[2],{x:q.x,y:q.y});
 advanceRealm(s,.3,[2]);
 assert(Object.values(s.buildings).some(b=>b.generated&&b.type!=='flag'),'the simulation can actually lay out a new-generator town');
 const restored=JSON.parse(JSON.stringify(s));
 assert.equal(restored.settlementGen,CURRENT_REALM_GEN);
 assert.deepEqual(nearSites(s,0,0,175),nearSites(restored,0,0,175));
}
// Check actual map spans (not just the wavelength settings). Scan both axes
// so the same seed cannot pass merely by having a long, narrow strip.
function spans(seed,gen){
 const best={};
 for(let cross=-18000;cross<=18000;cross+=960)for(const vertical of [false,true]){
  let last='',streak=0,land=0;
  for(let t=-24000;t<=24000;t+=32){
   const kind=terrain(seed,vertical?cross:t,vertical?t:cross,gen);
   land=kind==='ocean'?0:land+32;best.land=Math.max(best.land??0,land);
   streak=kind===last?streak+32:32;last=kind;
   best[kind]=Math.max(best[kind]??0,streak);
  }
 }
 return best;
}
for(const seed of [123,456,789,4711]){
 const old=spans(seed,4),vast=spans(seed,5);
 for(const [kind,factor] of [['land',3],['ocean',6],['forest',5],['grass',5],['hill',4],['peak',5]]){
  assert(vast[kind]>=old[kind]*factor,`${kind} geography grows in seed ${seed}`);
 }
 for(const [x,y] of [[0,0],[220,0],[-220,0],[0,220],[0,-220]]){
  assert.notEqual(terrain(seed,x,y,5),'ocean','starting frontier sits on inland terrain, not one forced starter island');
 }
 const sites=nearSites({seed,settlementGen:5},0,0,175);
 assert(Math.hypot(sites[0].x,sites[0].y)<=175,'the first settlement remains in ordinary travelling range');
 for(let x=-550;x<=550;x+=7){
  const y=x/2,z=elevation(seed,x,y,5);
  assert(Math.abs(z-elevation(seed,x+1,y,5))<.31,'fine terrain still joins at tile seams');
 }
}
console.log('PASS: continent-scale land and ocean crossings, large forest and grassland belts, continuous gradient terrain, seeded continents, sparse woodland nodes, settlement materialization, curved tectonic fields, stable legacy geography and mixed-generation atlas reload.');
