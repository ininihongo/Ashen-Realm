import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const get=n=>import(pathToFileURL(resolve(process.argv[2]??'host/realms',n+'.mjs')));
const w=await get('world'), sim=await get('sim');
const {CURRENT_REALM_GEN,realmSettlementSpacing,terrain,existingRoads,nearSites,roadAt,roadLinked,surveySettlementConnector}=w;
assert.equal(CURRENT_REALM_GEN,6);
assert.equal(realmSettlementSpacing(5),1);assert.equal(realmSettlementSpacing(6),3);
const spacing=[];
for(const gen of [5,6]){
 const samples=[];
 for(let seed=1;seed<=5;seed++){
  const websites=nearSites(seed,0,0,gen===5?132:396,gen);
  assert(websites.length>8);
  for(const a of websites){
   const distances=websites.filter(b=>b!==a).map(b=>Math.hypot(a.x-b.x,a.y-b.y));
   samples.push(Math.min(...distances));
   assert.notEqual(terrain(seed,Math.floor(a.x),Math.floor(a.y),gen),'ocean');
  }
 }
 samples.sort((a,b)=>a-b);spacing.push(samples[Math.floor(samples.length/2)]);
}
assert(spacing[1]>spacing[0]*2.45 &&spacing[1]<spacing[0]*3.55,`median spacing ${spacing}`);
const [localPrior,localWider]=[5,6].map(gen=>{
 const s=sim.createRealm(13,gen);sim.enableDirector(s);sim.enableLivingFrontier(s);
 return {s,list:Object.values(s.frontier.sites)};
});
assert(localPrior.list.length>=2&&localWider.list.length>=2);
assert(Math.min(...localWider.list.map(v=>Math.hypot(v.x,v.y)))>Math.min(...localPrior.list.map(v=>Math.hypot(v.x,v.y)))*2.45);
for(const {s,list} of [localPrior,localWider]){
 const seen=new Set(),queue=[list[0].id];
 for(let i=0;i<queue.length;i++){
  const id=queue[i];if(seen.has(id))continue;
  seen.add(id);for(const [a,b] of s.frontier.links)if(a===id)queue.push(b);else if(b===id)queue.push(a);
 }
 assert(list.every(t=>seen.has(t.id)),'starter towns retain a continuous town-road network');
 const before=JSON.stringify(s.frontier);
 sim.enableLivingFrontier(s);
 assert.equal(JSON.stringify(s.frontier),before,'continuing an established realm does not redraft its sites');
}

// Follow actual tile-to-tile road links between a new generated hub and
// satellite, rather than treating nearby pixels or a named pact as a route.
{
 const seed=1,gen=6,s=sim.createRealm(seed,gen);
 const sites=nearSites(seed,0,0,245,gen),hub=sites.find(q=>q.role==='hub');
 const peers=sites.filter(q=>q.role!=='hub'&&q.rx===hub.rx&&q.ry===hub.ry);
 assert(hub&&peers.length);
 const ex=Math.floor(hub.x),ey=Math.floor(hub.y);
 let connected=null;
 for(const peer of peers){
  const sx=Math.floor(peer.x),sy=Math.floor(peer.y),next=[[sx,sy,0,0]],seen=new Set();
  for(let i=0;i<next.length&&i<18000;i++){
   const [x,y,wet,fresh]=next[i],k=x+','+y;
   if(seen.has(k))continue;seen.add(k);
   if(x===ex&&y===ey){connected=peer;break;}
   for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
    const a=x+dx,b=y+dy;
    if(a<Math.min(sx,ex)-320||a>Math.max(sx,ex)+320||b<Math.min(sy,ey)-320||b>Math.max(sy,ey)+320)continue;
    if(!seen.has(a+','+b)&&roadAt(s,a,b)&&roadLinked(s,x,y,a,b)){
     const t=terrain(seed,a,b,gen);assert.notEqual(t,'peak');
     const ocean=t==='ocean'?wet+1:0,wat=t==='ocean'||t==='river'?fresh+1:0;
     if(ocean<=8&&wat<=24)next.push([a,b,ocean,wat]);
    }
   }
  }
  if(connected)break;
 }
 assert(connected,'farther settlement must connect via actual physically contiguous road tiles');
 const chunk=existingRoads(seed,hub.cx,hub.cy,gen);
 assert.equal(existingRoads(seed,hub.cx,hub.cy,gen),chunk,'repeat lookup is cached');
}
{
 const s=sim.createRealm(13,5);const a={id:'a',x:-7.5,y:-6.5,flag:'a',faction:'A'},b={id:'b',x:7.5,y:-6.5,flag:'b',faction:'B'};
 sim.enableDirector(s);Object.assign(s.director,{towns:{a,b},wars:{},alliances:{}});
 s.buildings.a={id:'a',x:a.x,y:a.y,flag:'a',generated:true,hp:100,type:'flag',radius:1};
 s.buildings.b={id:'b',x:b.x,y:b.y,flag:'b',generated:true,hp:100,type:'flag',radius:1};
 s.roads['-6,-7']='stone';s.roadTypes['-6,-7']='major';
 s.roads['5,-7']='stone';s.roadTypes['5,-7']='major';
 const make=()=>sim.scheduleSettlementConnector(s,s.director,a,b);
 assert.equal(make(),false,'no paving authority without a link');
 s.director.wars['a|b']={state:'active'};a.tradeRoadPeers={b:s.time+300};
 assert.equal(make(),false,'an active war cancels new road surveys despite stale charter');
 delete s.director.wars['a|b'];
 assert.equal(make(),true,'an agreed trade link gets physical paving work');
 const job=Object.values(s.roadJobs)[0];assert(job.diplomaticRoad);assert(job.tiles.length>0);assert(!job.tiles.some(q=>roadAt(s,q.x,q.y)));
 assert.equal(s.roads['-6,-7'],'stone');assert.equal(s.roads['5,-7'],'stone');assert.equal(make(),false,'do not duplicate the same job');
 delete a.tradeRoadPeers;s.roadJobs={};b.faction='A';
 assert.equal(make(),true,'same faction gets a road without needing a market trade');
 assert.deepEqual(surveySettlementConnector(s,a,b,(x,y)=>x<0||x>15),[],'no imaginary route through an impassable barrier');
}
console.log(`PASS: wider seed chart (${spacing.map(Math.round).join(' → ')} median tiles), real road links and bridge limits, preserved older start, and physical diplomacy road orders.`);
