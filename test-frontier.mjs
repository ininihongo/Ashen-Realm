import assert from 'node:assert/strict';
import {createRealm,enableDirector,enableLivingFrontier,advanceRealm,applyDirector} from './public/realms/sim.mjs';
import {nearSites,sitesFor,chunkAt,roadAt,roadLinked,roadTier,distance,terrain,cellKey} from './public/realms/world.mjs';
for(const seed of [0,1,38,123,456,789,65536,4211928273,19701222]){
 const s=createRealm(seed,3),original=nearSites(seed,0,0,160,3);enableDirector(s);assert(enableLivingFrontier(s));
 const starter=Object.values(s.frontier.sites);
 assert.equal(starter.length,3,'three starter settlements around seed '+seed);
 assert(nearSites(s,0,0,160,3).length===original.length+3);
 assert(original.every(q=>sitesFor(s,...chunkAt(q.x,q.y))?.id===q.id),'original world survives');
 assert(starter.every(q=>distance(q,{x:0,y:0})<=69));
 const from=starter[0],queue=[[Math.floor(from.x),Math.floor(from.y)]],seen=new Set();
 for(let i=0;i<queue.length;i++){
  const [x,y]=queue[i],id=cellKey(x,y);if(seen.has(id)||!Object.hasOwn(s.roads,id))continue;
  seen.add(id);assert.notEqual(terrain(s,x,y),'ocean');
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
   const a=x+dx,b=y+dy;if(!seen.has(cellKey(a,b))&&roadAt(s,a,b)&&roadLinked(s,x,y,a,b))queue.push([a,b]);
  }
 }
 assert(starter.every(t=>seen.has(cellKey(Math.floor(t.x),Math.floor(t.y)))),'one connected road network');
 assert([...seen].some(id=>{const [x,y]=id.split(',').map(Number);return distance({x,y},{x:0,y:0})<21&&roadTier(s,x,y);}));
 const snap=JSON.parse(JSON.stringify(s));assert.equal(enableLivingFrontier(snap),false);
 assert.deepEqual(snap.roads,s.roads);
}
const legacy=createRealm(123,3);enableDirector(legacy);
legacy.players[2].pack.gold=73;legacy.earth={'0,0':2};
legacy.buildings.preexisting={id:'preexisting',type:'flag',x:.5,y:.5,radius:1,hp:99,stock:{}};
legacy.claims['0,0']='preexisting';
const original=structuredClone(legacy.buildings.preexisting);
assert(enableLivingFrontier(legacy));
assert.deepEqual(legacy.buildings.preexisting,original);
assert.equal(legacy.claims['0,0'],'preexisting');
assert.equal(legacy.players[2].pack.gold,73);
assert.equal(legacy.earth['0,0'],2);
assert(!legacy.roads['0,0']);
const s=createRealm(123,3),d=enableDirector(s,{combat:true});s.localDialogue=true;enableLivingFrontier(s);
d.nextCampSeed=1e8;
const completed=()=>['survey.completed','alliance.formed','war.declared','town.expanded'].every(type=>d.journal.some(v=>v.type===type));
for(let i=0;i<790&&!completed();i++)advanceRealm(s,.5,[2]);
console.log('Observed by simulation time',s.time,d.journal.filter(j=>['survey.completed','alliance.formed','war.declared','town.expanded'].includes(j.type)).map(j=>j.type));
assert(completed(),'surveys, treaties, war and building happen without player or DM commands');
for(const type of ['survey.completed','alliance.formed','war.declared','town.expanded']){
 const j=d.journal.find(e=>e.type===type),event=d.events[j.event]??Object.values(d.events).find(e=>e.plan.kind==='build'&&e.plan.origin===j.town);
 assert(event?.plan.participants.length, type+' has actual roster');
 if(type!=='war.declared')assert(event.phaseHistory.includes('outbound'));
 if(type==='alliance.formed')assert(event.phaseHistory.includes('return')&&event.phaseHistory.includes('unload'));
}
const pact=Object.values(d.alliances)[0];
assert(!applyDirector(s,{action:'dmPlan',kind:'war',town:pact.a,rival:pact.b}).ok,'allied towns cannot declare war');
const grown=Object.values(d.towns).find(t=>t.structures.length>t.initialCount);assert(grown,'construction adds an actual mapped building');
console.log('PASS: deterministic populated frontier, linked dry roads, untouched continental atlas, independent faction growth, physical scouting, alliances and wars.');
