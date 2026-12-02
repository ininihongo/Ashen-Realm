import assert from 'node:assert/strict';
import {annexWorld,baseNode,cellKey,chunkAt,existingRoads,groundHeight,nearSites,nodeAt,plateField,roadAt,roadTier,sitesFor,surfaceAt,terrain,wallBlocks,wallRun} from './public/realms/world.mjs';
import {advanceRealm,createRealm,enableDirector,reveal} from './public/realms/sim.mjs';

const host=createRealm(100,3);enableDirector(host,{combat:true});
const guest=createRealm(9583,3),director=enableDirector(guest,{combat:true});
const site=nearSites(guest,0,0,40)[0];
assert(site);
Object.assign(guest.players[2],{x:site.x,y:site.y});reveal(guest,guest.players[2]);
advanceRealm(guest,3,[2]); // materialize a real town and its streets
assert(director.towns[site.id]?.generated);
const town=director.towns[site.id],sourceFlag=guest.buildings[town.flag],well={x:Math.floor(site.x)+9,y:Math.floor(site.y)-5};
guest.nodes[cellKey(well.x,well.y)]={kind:'clear'};
guest.earth[cellKey(...chunkAt(well.x,well.y))]=3;
guest.waters[cellKey(well.x,well.y)]={used:5};
const west=[{x:-12,y:0},{x:-8,y:0}];
for(const w of wallRun(...west))guest.walls[w.id]={...w,kind:'wood',flag:sourceFlag.id};
const step={x:6,y:4},r={id:'rExample',flag:sourceFlag.id,route:[step],tiles:[step],worker:null};
guest.roadJobs[r.id]=r;
guest.players[2].pack.gold+=989;
guest.director.reports.push({id:'private',text:'Private conversation never imported'});
const frozen=JSON.stringify(guest);
const deepHost=JSON.stringify(host);
const hAt=(x,y)=>[terrain(host,x,y),groundHeight(host,x,y),baseNode(host,x,y),roadAt(host,x,y)];
const xy=[[-7,20],[8,11],[25,25],[29,-17]].map(p=>[p,hAt(...p)]);
const ans=annexWorld(host,guest);assert(ans.ok,ans.message);
assert.equal(JSON.stringify(guest),frozen);
assert.equal(host.atlas.length,1);
assert.equal(host.players[2].pack.gold,10);
assert(!JSON.stringify(host).includes('Private conversation'));
for(const [p,val] of xy)assert.deepEqual(hAt(...p),val);
assert.equal(JSON.parse(deepHost).players[2].x,host.players[2].x);
assert.equal(ans.arrival.x,guest.players[2].x+ans.offset.x);
assert.equal(ans.arrival.y,guest.players[2].y+ans.offset.y);
const {x:dX,y:dY}=ans.offset;
const newSite=sitesFor(host,...chunkAt(site.x+dX,site.y+dY));
assert.equal(newSite.name,site.name);
assert(nearSites(host,newSite.x,newSite.y,4).some(s=>s.id===newSite.id));
assert.equal(host.director.towns[newSite.id].flag,ans.id+':'+town.flag);
assert.deepEqual(host.buildings[ans.id+':'+town.flag].stock,sourceFlag.stock);
for(const n of town.roster){
 const src=guest.people[n],dst=host.people[ans.id+':'+n];
 assert.equal(dst.name,src.name);
 assert.equal(dst.flag,ans.id+':'+src.flag);
 assert.equal(dst.x,src.x+dX);
 assert.equal(dst.job,src.job?ans.id+':'+src.job:null);
}
assert.equal(nodeAt(host,well.x+dX,well.y+dY),'clear');
assert.equal(host.earth[cellKey(...chunkAt(well.x+dX,well.y+dY))],3);
assert.equal(host.waters[cellKey(well.x+dX,well.y+dY)].used,5);
assert.equal(groundHeight(host,well.x+dX,well.y+dY),groundHeight(guest,well.x,well.y));
assert(wallBlocks(host,dX-10,dY));
assert.equal(host.roadJobs[ans.id+':'+r.id].tiles[0].x,dX+step.x);
assert.equal(host.roadJobs[ans.id+':'+r.id].route[0].x,dX+step.x);
for(let y=ans.bounds.minY;y<ans.bounds.maxY;y+=4){
 for(const x of [ans.bounds.minX-ans.seaWidth+1,ans.bounds.minX-16,ans.bounds.minX,ans.bounds.minX+5,ans.bounds.maxX-1,ans.bounds.maxX+ans.seaWidth-1]){
  assert.equal(terrain(host,x,y),'ocean');assert.equal(surfaceAt(host,x,y),'ocean');assert.equal(roadAt(host,x,y),null);
 }
}
for(let x=-20;x<=20;x++)for(let y=-20;y<=20;y++){
 const tx=x+dX,ty=y+dY;
 assert.equal(terrain(host,tx,ty),terrain(guest,x,y));
 assert.equal(baseNode(host,tx,ty),baseNode(guest,x,y));
 assert.equal(roadTier(host,tx,ty),roadTier(guest,x,y));
}
const a=plateField(guest,...chunkAt(guest.players[2].x,guest.players[2].y));
const b=plateField(host,...chunkAt(ans.arrival.x,ans.arrival.y));
assert.equal(a.stress,b.stress);assert.equal(a.border,b.border);
assert.equal(annexWorld(host,guest).ok,false);
const other=createRealm(1245,3);enableDirector(other);
const two=annexWorld(host,other);assert(two.ok,two.message);assert(two.bounds.minX-ans.bounds.maxX>=32);
assert.equal(annexWorld(other,host).ok,false); // nested atlas would silently lose area if accepted
const big=createRealm(3334,3);big.players[2].vision['400,0']=[1];const before=JSON.stringify(host);
assert.equal(annexWorld(host,big).ok,false);assert.equal(JSON.stringify(host),before);
const busy=createRealm(711,3);busy.markets.b={phase:'outbound'};
assert.equal(annexWorld(host,busy).ok,false);assert.equal(JSON.stringify(host),before);
advanceRealm(host,1,[2]); // imported residents share the same live simulation
const hydrated=JSON.parse(JSON.stringify(host));
assert.equal(terrain(hydrated,ans.arrival.x,ans.arrival.y),terrain(host,ans.arrival.x,ans.arrival.y));
console.log('PASS: finite chart import, preserved host/source, physical records and ID translation, ocean seams, repeated annexes, rejection without partial writes.');
