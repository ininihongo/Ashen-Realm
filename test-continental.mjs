import assert from 'node:assert/strict';
import {nearSites,sitesFor,existingRoads,roadAt,roadLinked,chunkAt,curvingTrail,nodeAt,resourceAt,resourceSetback,cellKey} from './public/realms/world.mjs';
import {createRealm,enableDirector,advanceRealm,applyRealm,buildingAngle,doorPoint,inRoom,blocked} from './public/realms/sim.mjs';
const spread=new Set;
for(const seed of [123,456,789,321]){
 const sites=nearSites(seed,0,0,175,3);
 assert(sites.length>=18);
 assert.deepEqual(sites,nearSites(seed,0,0,175,3));
 assert(sites[0].x**2+sites[0].y**2>=60**2);
 for(const q of sites){
  assert.equal(sitesFor(seed,q.cx,q.cy,3)?.id,q.id);
  const nearest=Math.min(...sites.filter(a=>a.id!==q.id).map(a=>Math.hypot(a.x-q.x,a.y-q.y)));
  assert(nearest>=70,'settlements do not cluster tightly');
  spread.add(Math.floor(nearest/100));
 }
}
assert(spread.size>=8,'mixed geography yields a wide distribution rather than a single multiplier');
assert.equal(sitesFor(123,1,0,1).name,'Willowcross','legacy geography remains stable');
const spline=curvingTrail([{x:.5,y:.5},{x:17.5,y:4.5},{x:36.5,y:3.5},{x:51.5,y:-.5}]);
assert.deepEqual(spline[0],{x:0,y:0});
assert.deepEqual(spline.at(-1),{x:51,y:-1});
for(let i=1;i<spline.length;i++)assert(Math.max(Math.abs(spline[i].x-spline[i-1].x),Math.abs(spline[i].y-spline[i-1].y))===1);
const setup=seed=>{const s=createRealm(seed,3);enableDirector(s);return s;};
const city=nearSites(123,0,0,175,3).find(q=>q.kind==='city');
const w=setup(123),p=w.players[2];Object.assign(p,{x:city.x,y:city.y});advanceRealm(w,.3,[2]);
const lots=Object.values(w.buildings).filter(b=>b.generated&&b.type!=='flag');
assert(lots.length>=28);
assert(lots.filter(b=>Math.abs(Math.sin(buildingAngle(b)*2))>.12).length>=12);
for(const b of lots){
 const d=doorPoint(b),outer=doorPoint(b,.44),inner=doorPoint(b,-.42);
 assert(inRoom(b,inner.x,inner.y));
 assert(!inRoom(b,outer.x,outer.y));
 assert(blocked(w,d.x,d.y));
 assert(b.access.length);
 for(let y=Math.floor(b.y-b.radius);y<=b.y+b.radius;y++)for(let x=Math.floor(b.x-b.radius);x<=b.x+b.radius;x++){
  if(resourceSetback(w,x,y))assert(['clear',null].includes(nodeAt(w,x,y)));
 }
}
const angled=lots.find(b=>Math.abs(Math.sin(buildingAngle(b)*2))>.35);const door=doorPoint(angled);
Object.assign(p,doorPoint(angled,.44));assert(applyRealm(w,2,{action:'door',id:angled.id}).ok);
assert(!blocked(w,door.x,door.y));
const regional=existingRoads(w.seed,...chunkAt(city.x,city.y),3);
assert(regional.size);
const line=[...regional.keys()].map(k=>k.split(',').map(Number));
assert(line.some(([x,y])=>line.some(([i,j])=>(x!==i||y!==j)&&roadLinked(w,x,y,i,j))));
for(const [x,y] of line)assert(['clear',null].includes(nodeAt(w,x,y)));
const s=setup(123),hero=s.players[2];Object.assign(hero,{x:.5,y:.5});
s.nodes['0,0']={kind:'bush',ready:0,amount:2,cap:2};s.nodes['1,0']={kind:'stone',ready:0,amount:2,cap:2};
const build={action:'build',type:'flag',x:.5,y:.5};
assert.match(applyRealm(s,2,build).message,/bush/i);
assert(applyRealm(s,2,{action:'gather',target:'0,0',mode:'cut'}).ok);
assert.match(applyRealm(s,2,build).message,/bush/i);
assert(applyRealm(s,2,{action:'gather',target:'0,0',mode:'cut'}).ok);
assert.match(applyRealm(s,2,build).message,/stones/i);
assert(applyRealm(s,2,{action:'gather',target:'1,0',mode:'haul'}).ok);
assert.match(applyRealm(s,2,build).message,/stones/i);
assert(applyRealm(s,2,{action:'gather',target:'1,0',mode:'haul'}).ok);
assert(applyRealm(s,2,build).ok);
assert.equal(resourceAt(s,0,0),'clear');assert.equal(resourceAt(s,1,0),'clear');
assert.equal(applyRealm(s,2,{action:'move',x:2500,y:0}).ok,true);
console.log('PASS: continental spacing, legacy saves, connected splines, larger cities, free-angle door geometry and construction clearance.');
