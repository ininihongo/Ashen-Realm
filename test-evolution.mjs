import assert from 'node:assert/strict';
import {createRealm,enableDirector,advanceRealm,applyRealm,applyDirector} from './public/realms/sim.mjs';
import {nearSites,distance,roadTier} from './public/realms/world.mjs';
const site=(seed)=>nearSites(seed,0,0,175,3).find(q=>q.kind==='city');
const until=(s,done,seconds)=>{for(let i=0;i<seconds*2&&!done();i++)advanceRealm(s,.5,[2]);assert(done(),'condition did not resolve');};
function fixture(s,d,id,x,y,guards){
 const t=d.towns[id]={id,x,y,kind:'town',name:id,faction:id,flag:'flag:'+id,streetPlan:2,generated:true,
  stage:'growing',structures:[],roster:[],nextGrowth:1e8};
 for(const [type,cx,cy,r] of [['flag',x,y,.72],['store',x,y+3.5,1.2]]){
  const key=type+':'+id;
  s.buildings[key]={id:key,type,x:cx,y:cy,hp:100,radius:r,flag:t.flag,generated:true,stock:{food:45,water:30,wood:26,stone:12},qualities:{},queue:[]};
  t.structures.push(key);
 }
 for(let i=0;i<guards;i++){
  const key='ward:'+id+i;
  s.people[key]={id:key,name:key,flag:t.flag,town:id,settled:true,hp:100,x:x+2+(i%3)*.45,y:y+3.5+Math.floor(i/3)*.44,
   watch:{post:i,issued:'quarterstaff',kind:'melee'},pack:{},quality:{},mana:100,stamina:100,food:100,water:100,nextHit:0,buffs:{}};
  t.roster.push(key);
 }
 return t;
}
const s=createRealm(123,3),d=enableDirector(s),q=site(s.seed);
Object.assign(s.players[2],{x:q.x,y:q.y});d.nextEvent=d.nextCampSeed=1e8;
advanceRealm(s,.5,[2]);const t=d.towns[q.id],walls=Object.values(s.walls).filter(w=>w.flag===t.flag),outer=walls.filter(w=>w.layer==='outer');
assert(t.wallLayers.length>=2,'seeded city can have multiple distinct belts');
assert(outer.length>=30&&new Set(outer.map(w=>w.x)).size>12&&new Set(outer.map(w=>w.y)).size>12,'perimeter follows irregular neighborhood contours');
for(const w of walls){
 const h=w.a.y===w.b.y;
 for(const n of [-.45,.45])for(const v of [-.86,.86]){
  const tier=roadTier(s,Math.floor(w.x+(h?n:v)),Math.floor(w.y+(h?v:n)));
  assert(!['major','town','home'].includes(tier),'urban gates keep roads passable');
 }
}
// Restore older geometry and verify the loaded town is not reconstructed.
const chosen=walls[0];const snapshot=JSON.parse(JSON.stringify(s));enableDirector(snapshot);advanceRealm(snapshot,.3,[2]);
assert.deepEqual(snapshot.walls[chosen.id],chosen);
const oldCount=t.structures.length;t.nextGrowth=30;
until(s,()=>t.structures.length>oldCount&&Object.values(d.events).some(e=>e.plan.kind==='build'&&e.finished),95);
assert(Object.values(d.events).some(e=>e.plan.kind==='build'&&e.phaseHistory.includes('outbound')));
assert(d.journal.some(x=>x.type==='town.expanded'));
assert(t.army.size>=3);

const v=createRealm(123,3),z=enableDirector(v);z.nextEvent=z.nextCampSeed=1e8;v.time=33;
const a=fixture(v,z,'Aldermere',-12,-7,4),b=fixture(v,z,'Larkfield',-20,14,0);
Object.assign(v.players[2],{x:13,y:15});
const ask={action:'dmPlan',kind:'war',town:a.id,rival:b.id};
assert(applyDirector(v,ask).ok);assert(!applyDirector(v,ask).ok,'duplicate war is rejected');
const war=Object.values(z.wars)[0],plan=z.events[war.event],depot=v.buildings['store:'+a.id];
assert.equal(plan.stage,'assemble');assert.equal(b.faction,b.name);assert.equal(depot.stock.food,45);
until(v,()=>plan.finished,75);
assert.equal(war.state,'truce');assert.equal(b.faction,a.faction);
assert.equal(depot.stock.food,43,'campaign uses two rations and returns carried surplus');
assert(plan.phaseHistory.includes('outbound')&&plan.phaseHistory.includes('return'));
assert(z.journal.some(j=>j.type==='war.ended'));
assert(a.roster.every(id=>!v.people[id].event));

const w=createRealm(123,3),c=enableDirector(w);c.nextEvent=1e8;c.nextCampSeed=30;
until(w,()=>Object.values(c.towns).some(x=>x.faction==='Mossfang'),40);
const source=Object.values(c.towns)[0];
assert(source.structures.length>=2&&source.roster.length===4);
const original=source.roster.slice();
until(w,()=>Object.values(c.towns).some(x=>x.parent===source.id),235);
const outpost=Object.values(c.towns).find(x=>x.parent===source.id);
assert(distance(outpost,source)>30);
const founding=Object.values(c.events).find(e=>e.plan.kind==='colonize'&&e.finished);
assert(founding&&founding.phaseHistory.includes('outbound'));
assert(outpost.roster.every(id=>founding.plan.participants.includes(id)&&w.foes[id].camp===outpost.id));
assert(original.some(id=>source.roster.includes(id)));
assert(c.journal.some(j=>j.type==='goblin.camp_recruited'));
console.log('PASS: irregular layered walls with street gates, legacy geometry preserved, physical town expansion, war muster and truce, and self-recruiting goblin outposts.');
