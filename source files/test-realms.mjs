import assert from 'node:assert/strict';
import {CURRENT_REALM_GEN,terrain,nodeAt,nearSites,sitesFor,existingRoads,chunkAt,groundHeight,waterAt,cellKey,roadTier,wallRun,wallBlocks} from './public/realms/world.mjs';
import {BUILD,WEAPONS} from './public/realms/rules.mjs';
import {createRealm,applyRealm,advanceRealm,explored,formationLayout,enableDirector,applyDirector,stewardView,doorPoint,replayRealmMotion,roomAt,blocked} from './public/realms/sim.mjs';
const at=(a,x,y)=>Object.assign(a,{x,y});
const s=createRealm(123),p=s.players[2];
const cmd=(s,a,role=2)=>{const r=applyRealm(s,role,a);assert(r.ok,r.message);return r;};
const no=(s,a)=>assert.equal(applyRealm(s,2,a).ok,false);
const testActor=(s,id,flag,x,y,props={})=>(s.people[id]={
 id,x,y,name:id,flag,hp:100,settled:true,mode:'resident',mealUntil:1e6,pack:{},quality:{},buffs:{},nextHit:0,...props
});
const fixtureBuilding=(s,id,type,x,y,flag='flag',stock={})=>(s.buildings[id]={
 id,type,x,y,flag,radius:BUILD[type][2],hp:100,stock,qualities:{},queue:[],nextVisitor:1e8
});
function until(s,predicate,max=120){
 let n=0;while(!predicate()&&n++<max*4)advanceRealm(s,.25,[]);
 assert(predicate(),'condition did not occur after '+max+' seconds at game time '+s.time);
}
const targetKinds=new Set();
for(let y=-450;y<=450;y+=13)for(let x=-450;x<=450;x+=11)targetKinds.add(terrain(123,x,y));
assert(targetKinds.has('ocean')&&targetKinds.has('peak')&&targetKinds.has('forest'));
assert.notEqual(terrain(123,-219,-227),terrain(9832,-219,-227));
assert.equal(sitesFor(123,1,0).name,'Willowcross');
assert(existingRoads(123,0,1).size>0);
assert(explored(p,0,0)&&!explored(p,32,32));
cmd(s,{action:'build',type:'flag',x:.5,y:-.5});
const flag=Object.values(s.buildings)[0];
assert(Object.values(s.claims).includes(flag.id));
no(s,{action:'build',type:'flag',x:1,y:1});
at(p,3.3,1.5);
no(s,{action:'build',type:'tent',x:3.5,y:1.5});
cmd(s,{action:'gather',target:'3,1',mode:'cut'});assert.equal(nodeAt(s,3,1),'stump');
no(s,{action:'build',type:'tent',x:3.5,y:1.5});
cmd(s,{action:'gather',target:'3,1',mode:'uproot'});assert.equal(nodeAt(s,3,1),'clear');
p.pack.wood=80;p.pack.stone=80;p.pack.fiber=30;
cmd(s,{action:'build',type:'tent',x:3.5,y:1.5});
const t=Object.values(s.buildings).find(b=>b.type==='tent');
for(const kind of ['hovel','house','home']){cmd(s,{action:'upgrade',id:t.id});assert.equal(t.type,kind);}
at(p,-.5,2.5);
cmd(s,{action:'build',type:'store',x:-.5,y:2.5});
const store=Object.values(s.buildings).find(b=>b.type==='store');
until(s,()=>Object.keys(s.people).length>0,10);
advanceRealm(s,21,[]);
assert(!Object.values(s.people).some(n=>n.settled),'visitors require supplies before accepting housing');
at(p,-.5,2.5);
cmd(s,{action:'deposit',id:store.id,item:'food',qty:5});
cmd(s,{action:'deposit',id:store.id,item:'water',qty:5});
until(s,()=>Object.values(s.people).some(n=>n.settled),115);
const resident=Object.values(s.people).find(n=>n.settled);
assert.equal(resident.home,t.id);
until(s,()=>resident.job===store.id,20);
cmd(s,{action:'drop',item:'wood',qty:3});
until(s,()=>store.stock.wood>=3,30);
console.log('PASS: seeded continents and varied terrain, route and chunk generation, fog, neutral claims, stump clearing, housing upgrades, visitor needs and real porter deposits.');

assert.deepEqual(formationLayout(2),[{x:-2.1,y:0},{x:2.1,y:0}]);
assert.deepEqual(formationLayout(3).at(-1),{x:0,y:3.9});
assert.deepEqual(formationLayout(4).map(x=>x.y),[0,0,3.9,3.9]);
function makeTrade(){
 const s=createRealm(123),p=at(s.players[2],8.5,2.5);
 fixtureBuilding(s,'flag','flag',4,-2);
 fixtureBuilding(s,'market','market',8.5,2.5);
 fixtureBuilding(s,'store','store',4.5,1.5,'flag',{wood:10,food:50,water:50});
 fixtureBuilding(s,'bank','bank',6.5,-1.5,'flag',{gold:36});
 testActor(s,'porter','flag',5.5,1.7,{job:'store'});
 testActor(s,'banker','flag',6.7,-1.5,{job:'bank'});
 testActor(s,'merchant','flag',9.5,2.5,{job:'market'});
 testActor(s,'factor','flag',8.3,2.5,{job:'market'});
 cmd(s,{action:'market',id:'market',sell:{wood:10},buy:{ore:3}});
 return {s,p,o:s.markets.market};
}
for(const point of ['none','loading','outbound','returning']){
 const {s,o}=makeTrade();
 if(point==='none'){
  at(s.players[2],4.5,1.5);
  no(s,{action:'withdraw',id:'store',item:'wood',qty:1});
  at(s.players[2],8.5,2.5);
 }
 if(point==='loading')until(s,()=>Object.values(o.errands).some(e=>Object.keys(e.carry).length));
 if(point==='outbound'){
  until(s,()=>o.phase==='outbound');
  until(s,()=>chunkAt(s.people[o.runner].x,s.people[o.runner].y)[0]===1,100);
 }
 if(point==='returning')until(s,()=>o.phase==='returning'&&!!o.exchange,100);
 if(point!=='none'){cmd(s,{action:'cancel',id:'market'});no(s,{action:'cancel',id:'market'});}
 until(s,()=>['done','cancelled'].includes(o.phase),120);
 const target=s.known[o.target];
 const traded=['none','returning'].includes(point);
 assert.equal(Boolean(o.exchange),traded);
 if(traded){
  assert.equal(o.exchange.sold.wood,10);assert.equal(o.exchange.bought.ore,3);
  assert.equal(target.stock.wood,55);assert.equal(target.stock.ore,15);assert.equal(target.stock.gold,143);
 }
 until(s,()=>traded?s.buildings.store.stock.ore===3&&s.buildings.bank.stock.gold===28:s.buildings.store.stock.wood===10&&s.buildings.bank.stock.gold===36,100);
 assert.equal(Object.keys(s.drops).length,0);
 assert.deepEqual(o.cargo,{});assert.deepEqual(o.staged,{});
}
console.log('PASS: market crosses chunk seam; physical loaders, cart, exchange, cancellation before/after exchange, unique stock and ordered porter/banker delivery.');

for(const kind of ['dirt','wood','stone']){
 const s=createRealm(123);at(s.players[2],-1,-2);
 fixtureBuilding(s,'flag','flag',-1,-2);fixtureBuilding(s,'store','store',-4,-1,'flag',{wood:8,stone:8,food:12,water:12});
 testActor(s,'crew','flag',0,-2);
 cmd(s,{action:'road',flag:'flag',kind,sx:1,sy:-3,x:4.5,y:-3.5});
 const r=Object.values(s.roadJobs)[0];const qty=r.tiles.length;
 assert(!Object.keys(s.roads).length);
 until(s,()=>r.phase==='complete',135);
 assert.equal(Object.values(s.roads).filter(x=>x===kind).length,qty);
 assert.equal(s.buildings.store.stock.wood,8-(kind==='wood'?qty:0));
 assert.equal(s.buildings.store.stock.stone,8-(kind==='stone'?qty:0));
}
console.log('PASS: road tiles remain unavailable before labor, with exact dirt, timber and stone material accounting.');

{
 const s=createRealm(123),p=at(s.players[2],2,0);
 const smith=fixtureBuilding(s,'smith','smith',2,0);
 fixtureBuilding(s,'flag','flag',0,-1);
 fixtureBuilding(s,'store','store',1,3,'flag',{ore:50,wood:50,crystal:50,fiber:50,food:40,water:40});
 const n=testActor(s,'smithNpc','flag',2.5,0,{job:'smith'});
 p.pack={ore:100,wood:100,crystal:100,fiber:100,food:20,water:20};
 cmd(s,{action:'stat',stat:'intelligence'});cmd(s,{action:'stat',stat:'intelligence'});cmd(s,{action:'stat',stat:'intelligence'});
 p.mana=10;cmd(s,{action:'ability',stat:'intelligence'});assert(p.mana>10);
 no(s,{action:'ability',stat:'intelligence'});
 for(const key of Object.keys(WEAPONS))cmd(s,{action:'forge',id:'smith',item:key,self:true});
 assert.equal(Object.keys(WEAPONS).filter(k=>p.pack[k]).length,10);assert(p.quality.wand>p.quality.axe);
 cmd(s,{action:'forge',id:'smith',item:'armor',source:'town'});
 until(s,()=>Object.values(s.drops).some(d=>d.pack.armor===1),450);
 assert.equal(Object.values(s.drops).find(d=>d.pack.armor===1).qualities.armor,5);
 const range=fixtureBuilding(s,'range','range',6.4,-2);
 const store=s.buildings.store;store.stock.bow=23;store.stock.armor=23;
 for(let i=0;i<23;i++)testActor(s,'soldier'+i,'flag',7,-2);
 at(p,6.3,-2);
 for(let i=0;i<23;i++)cmd(s,{action:'recruit',id:range.id,person:'soldier'+i});
 until(s,()=>Object.values(s.people).filter(a=>a.unit&&a.weapon&&a.armor).length===23,70);
 at(p,0,-1);cmd(s,{action:'muster',id:'flag'});
 assert.deepEqual(Object.values(s.formations).map(f=>f.members.length),[20,3]);
 cmd(s,{action:'order',kind:'ranged',order:'follow'});assert(Object.values(s.formations).every(f=>f.order==='follow'));
 const before={...s.people.soldier1};
 advanceRealm(s,1,[]);assert(Math.hypot(before.x-s.people.soldier1.x,before.y-s.people.soldier1.y)<6);
 no(s,{action:'attack',target:'__proto__'});assert.equal(Object.prototype.hp,undefined);
}
console.log('PASS: all ten weapon recipes, SPECIAL + cooldown, real legendary commission, equipment pickup, 20-strong formation cap and walking army.');

{
 const s=createRealm(159),flag=fixtureBuilding(s,'flag','flag',-.5,-1);
 const p=at(s.players[2],0,-1);
 const lumber=fixtureBuilding(s,'lumber','lumber',4.5,5,'flag');
 const mine=fixtureBuilding(s,'mine','mine',-3,5,'flag');
 const store=fixtureBuilding(s,'store','store',.7,4,'flag',{food:60,water:60,pick:1,hatchet:1,shovel:1});
 for(let i=-2;i<2;i++)for(let j=-2;j<2;j++)s.claims[i+','+j]='flag';
 const woods=testActor(s,'forester','flag',4,4,{job:lumber.id});
 const miner=testActor(s,'miner','flag',-3,4,{job:mine.id});
 testActor(s,'porter','flag',.7,5,{job:store.id});
 const first=mine.x;
 until(s,()=>miner.inside===mine.id,22);
 assert(Math.hypot(miner.x-first,miner.y-mine.y)<.3);
 assert(!store.stock.stone,'stone has not yet left the mine');
 until(s,()=>store.stock.stone>=7,75);
 assert.equal(miner.pack.pick,1);
 until(s,()=>store.stock.wood>0,130);
 assert.equal(woods.pack.hatchet,1);
 assert(Object.values(s.nodes).some(v=>v.kind==='stump'),'forester felled a tree and left its stump.');
 assert(!Object.values(s.nodes).some(v=>v.kind==='sapling'),'forester did not replant.');
 const home=fixtureBuilding(s,'home','tent',-3,1,'flag');
 miner.home=home.id;woods.home=home.id;
 while(s.time%180<140||s.time%180>161)advanceRealm(s,.25,[]);
 until(s,()=>woods.bed&&miner.bed,22);
 assert(Math.hypot(woods.x-home.x,woods.y-home.y)<.3);
 at(p,woods.x,woods.y);
 cmd(s,{action:'party',id:woods.id});
 p.pack.sword=1;cmd(s,{action:'give',id:woods.id,item:'sword'});assert.equal(woods.weapon,'sword');
 assert(!p.pack.sword);at(p,15,6);
 const x=woods.x;advanceRealm(s,2,[]);assert(woods.x>x+.5&&woods.x-x<8);
}
console.log('PASS: lumber, intact stumps, physical mining entry and exit, tool pickup, porters, nighttime housing and equipped party movement.');

{
 const s=createRealm(834),p=at(s.players[2],1.5,1.5);
 p.pack={quarterstaff:1,bow:1,book:1,ballista:1,arrows:8,bolts:8,armor:1,food:10,water:10};
 p.weapon='quarterstaff';p.armor='armor';
 const foe=(id,x,y,hp=200)=>(s.foes[id]={id,x,y,x0:x,y0:y,hp,tier:1,creature:id,nextHit:1e7,buffs:{},dead:false});
 const e=foe('target',2.5,1.5),other=foe('nearby',3,1.5);
 cmd(s,{action:'attack',target:e.id});assert(e.hp<200&&other.hp===200);
 no(s,{action:'attack',target:e.id});
 advanceRealm(s,1,[]);cmd(s,{action:'equip',item:'bow'});
 const a=p.pack.arrows;cmd(s,{action:'attack',target:e.id});assert.equal(p.pack.arrows,a-1);
 advanceRealm(s,1,[]);cmd(s,{action:'equip',item:'book'});
 const mana=p.mana;cmd(s,{action:'attack',target:e.id});assert(p.mana<mana&&s.shots.length);advanceRealm(s,.32,[]);assert(other.hp<200);
 advanceRealm(s,1.5,[]);cmd(s,{action:'deploy'});const placed=Object.values(s.ballistae)[0];assert(placed&&!p.pack.ballista);
 cmd(s,{action:'attack',target:e.id});assert.equal(p.pack.bolts,7);
 cmd(s,{action:'ballista',id:placed.id,mode:'pack'});assert.equal(p.pack.ballista,1);
 const q=sitesFor(s.seed,1,0);
 at(p,q.x,q.y);cmd(s,{action:'visit',id:q.id});
 cmd(s,{action:'quest',id:q.id,choice:'accept'});
 const quest=p.quests[q.id];
 if(quest.kind==='supplies')p.pack[quest.item]=quest.qty;
 else if(quest.kind==='hunt'){
  const qfoe=s.foes[quest.foe];at(p,qfoe.x-.9,qfoe.y);qfoe.hp=1;advanceRealm(s,3,[]);cmd(s,{action:'attack',target:qfoe.id});at(p,q.x,q.y);
 }else{
  at(p,quest.target.x,quest.target.y);advanceRealm(s,1,[2]);at(p,q.x,q.y);
 }
 cmd(s,{action:'quest',id:q.id,choice:'finish'});assert.equal(quest.state,'complete');
 no(s,{action:'quest',id:q.id,choice:'finish'});
}
console.log('PASS: actual melee, ranged ammo, grimoire splash, deploy and pack ballista, and once-only generated quest completion.');

{
 const s=createRealm(123);
 fixtureBuilding(s,'flag','flag',.5,-4);
 const range=fixtureBuilding(s,'range','range',-.5,-2);
 const tower=fixtureBuilding(s,'tower','tower',2.5,1.5);
 const arrow=testActor(s,'archer','flag',.5,.5,{
  unit:{kind:'ranged',base:range.id},armor:'leathers',weapon:'bow',pack:{bow:1,leathers:1,arrows:11}
 });
 until(s,()=>arrow.inside===tower.id,10);
 const e={id:'wight',x:7.5,y:1.5,x0:7.5,y0:1.5,hp:500,tier:2,creature:'Wight bowman',nextHit:0,buffs:{},dead:false};
 s.foes.wight=e;
 until(s,()=>tower.hp<100,18);
 assert.equal(arrow.hp,100,'arrows hit the tower instead of its occupant');
 until(s,()=>tower.hp===0,28);
 assert.equal(arrow.inside,null,'destruction releases the archer at its actual position');
 assert(Math.hypot(arrow.x-tower.x,arrow.y-tower.y)<1);
}
console.log('PASS: archers enter the tower on foot, the tower shields them from projectile hits, destruction releases occupants in place.');

process.env.EMBER_SELFTEST='1';
const {handler,DB}=await import('./worker/preview.mjs');
async function req(path,body,ctx){
 const r=await handler.fetch(new Request('https://ember.example'+path,{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}}),{DB},ctx);
 assert.equal(r.status,200,await r.clone().text());return r.json();
}
const start=await req('/api/realms',{action:'create'});
assert(start.invite&&start.key&&start.role===2&&start.world.settlementGen===CURRENT_REALM_GEN);
const rpc=async args=>JSON.parse((await req('/mcp',{id:7,jsonrpc:'2.0',method:'tools/call',params:{name:'play_ember_realms',arguments:args}})).result.content[0].text);
const agent=await rpc({action:'status',key:start.invite});
assert(agent.ok&&agent.result.ok&&agent.mode==='dungeon-master');
assert(!(await rpc({action:'status',key:start.key})).ok);
assert(!(await rpc({action:'move',x:3,y:0,key:start.invite})).result.ok);
assert(!(await req('/api/realms',{action:'status',key:start.invite})).ok);
await req('/api/realms',{action:'dmMode',mode:'manual',key:start.key});
const inquiry=await req('/api/realms',{action:'chat',text:'What news of the frontier?',key:start.key,nonce:'ask'});
const question=inquiry.world.director.reports.find(r=>r.kind==='question');
assert(question);
const response=await rpc({action:'radioReply',key:start.invite,report:question.id,text:'The clearing is quiet.'});
assert(response.result.ok);
assert(!(await rpc({action:'radioReply',key:start.invite,report:question.id,text:'Duplicate'})).result.ok);
const before=await req('/api/realms',{action:'stat',stat:'strength',key:start.key,nonce:'unique'});
const repeat=await req('/api/realms',{action:'stat',stat:'strength',key:start.key,nonce:'unique'});
assert.equal(before.world.players[2].stats.strength,2);
assert.equal(repeat.world.players[2].stats.strength,2);
assert(!repeat.world.players[1]);
assert(repeat.world.director.reports.some(v=>v.text.includes('The clearing is quiet.')));
assert.deepEqual(repeat.active,[2]);
assert(!(await req('/api/expedition',{action:'status',key:start.key})).ok);
const fixtureCatalog={schema:1,revision:'test-catalog',hooks:[{kind:'fair',title:'A Lantern Fair',premise:'Only after dark.'}]};
const fetchBefore=globalThis.fetch;
try{
 globalThis.fetch=async(url,options)=>{
  assert.equal(url,'https://raw.githubusercontent.com/ininihongo/Ashen-Realm/main/campaign/hooks.json');
  assert.equal(options.redirect,'error');
  return new Response(JSON.stringify(fixtureCatalog),{headers:{'Content-Type':'application/json',etag:'"test-hash"'}});
 };
 const imported=await req('/api/campaign-source',{key:start.key});
 assert(imported.ok);assert.equal(imported.revision,'test-catalog');
 assert(!(await req('/api/campaign-source',{key:start.invite})).ok);
 globalThis.fetch=async()=>{throw Error('cache hit must not reach GitHub');};
 const cached=await req('/api/campaign-source',{key:start.key});assert(cached.ok&&cached.cached);
}finally{globalThis.fetch=fetchBefore;}
const html=await handler.fetch(new Request('https://ember.example/'),{DB});
assert.match(await html.text(),/New Age Nights: Death of Retribution/);
console.log('PASS: new private Worker realm, read-only DM status and disabled direct control, once-only radio reply, validated fixed GitHub catalog, and original expedition isolation.');

{
 const {motionBuffer,createRealmTransport}=await import('./public/realms/motion.mjs');
 const {replayRealmMotion}=await import('./public/realms/sim.mjs');
 const realNow=Date.now;let now=realNow();
 Date.now=()=>now;
 const newRoom=await req('/api/realms',{action:'create'});
 let confirmed=newRoom.world;
 const p0={...confirmed.players[2]};
 const move=motionBuffer(),gates=[];
 let lost=false,sends=0;
 const transport=createRealmTransport({
  request:args=>new Promise(resolve=>gates.push(async(delta,drop=false)=>{
   const args2={...args};sends++;now+=delta;const res=await req('/api/realms',args2);
   resolve(drop?Promise.reject(new Error('Simulated lost response')):res);
  })),
  apply:v=>{confirmed=v.world;},motion:move,canPoll:()=>false
 });
 const enter=async()=>{for(let i=0;i<40&&!gates.length;i++)await Promise.resolve();assert(gates.length);return gates.shift();};
 try{
  transport.start(newRoom.key);
  move.buffer(1,0,47);
  const a=transport.send({action:'status'});
  const first=await enter();
  // The visible character must walk before the first response.
  assert(move.replay(confirmed,p0).x>p0.x+.17);
  // While the first packet is in flight: release, reverse, then stop precisely.
  move.buffer(1,0,185);move.buffer(-1,0,120);move.stop();
  const expected=replayExpected(confirmed,p0,[[1,0,47],[1,0,185],[-1,0,120]]);
  const predicted=move.replay(confirmed,p0);
  assert(Math.hypot(predicted.x-expected.x,predicted.y-expected.y)<1e-9);
  await first(460);await a;
  assert(Math.abs(move.replay(confirmed,confirmed.players[2]).x-expected.x)<1e-9);
  const b=transport.send({action:'status'});
  await (await enter())(510,true);await assert.rejects(b,/lost response/);lost=true;
  const retry=transport.send({action:'status'});
  await (await enter())(390);await retry;
  assert.equal(move.has(),false);
  assert(Math.abs(confirmed.players[2].x-expected.x)<1e-9,'confirmed stop has no drift or second replay');
  const c=await rpc({key:newRoom.invite,action:'status'});
  assert(Number.isFinite(c.hero?.x));
  assert(lost&&sends===3);
  now+=310;
  const p1=await req('/api/realms',{key:newRoom.key,action:'status'});
  assert(!p1.active.includes(1));
  assert(Math.abs(p1.world.players[2].x-expected.x)<1e-9);
 }finally{transport.close();Date.now=realNow;}
 function replayExpected(world,actor,steps){
  const p={...actor};replayRealmMotion(world,p,steps);return p;
 }
}
console.log('PASS: pre-reply live prediction, 390–510ms latency, fast reversal, lost packet reply without duplicate movement, exact authoritative stop, and invisible DM presence.');

{
 const {replayRealmMotion}=await import('./public/realms/sim.mjs');
 const {motionBuffer}=await import('./public/realms/motion.mjs');
 const s=createRealm(123),p=s.players[2];
 const start=p.x;
 let moved=0;const f=1000/60;
 for(let i=0;i<26;i++){
  const before=p.x;
  replayRealmMotion(s,p,[[1,0,f]]);
  if(i%6===5)advanceRealm(s,.10,[2],true);
  if(p.x>before)moved++;
  assert(p.x-before<.09,'solo walk advances an ordinary fractional step, not a 75 ms jump');
 }
 assert.equal(moved,26);assert(p.x>start+1.7);
 const m=motionBuffer();
 m.buffer(1,0,120);const first=m.take();
 // Simulate input continuing during a multi-second storage/transport stall.
 m.buffer(0,1,1550);m.buffer(0,-1,800);m.stop();
 const predicted=m.replay(s,p);
 assert(predicted.y>p.y+2);
 m.ack(first.id);
 const b=m.take();
 assert.deepEqual(b.path,[[0,1,1550],[0,-1,800]],'long in-flight wait never discards the release or reverse input');
 assert(!b.active);
 m.ack(b.id);assert(!m.has());
}
console.log('PASS: solo movement updates all 26 display frames without waiting for the town tick; live inputs survive a 2.35 s reply stall.');

{
 const {planEvent}=await import('./public/realms/campaign.mjs');
 const s=createRealm(123),d=enableDirector(s),p=s.players[2];
 const q=sitesFor(s.seed,1,0);
 at(p,q.x,q.y);advanceRealm(s,2,[2]);
 const town=d.towns[q.id];assert(town?.leader&&town.structures.length>=5&&town.roster.length>=5);
 const market=town.structures.map(id=>s.buildings[id]).find(b=>b.type==='market');
 assert(market.radius>=2);
 const door=doorPoint(market),[dx,dy]=[[1,0],[0,1],[-1,0],[0,-1]][market.facing??0];
 no(s,{action:'door',id:market.id});
 at(p,door.x+dx*.65,door.y+dy*.65);
 replayRealmMotion(s,p,[[-dx,-dy,450]]);assert(!p.inside,'a shut door blocks movement');
 cmd(s,{action:'door',id:market.id});assert(market.door.open&&!p.inside,'opening never teleports');
 replayRealmMotion(s,p,[[-dx,-dy,540]]);assert.equal(p.inside,market.id);
 const old={x:p.x,y:p.y};replayRealmMotion(s,p,[[-dy,dx,110]]);assert.ok(Math.hypot(p.x-old.x,p.y-old.y)>.2);
 const keeper=s.people[town.leader];at(keeper,p.x-.25,p.y);keeper.inside=market.id;
 cmd(s,{action:'speak',id:keeper.id});
 assert(p.quests['npc:'+keeper.id]?.state==='offered');
 cmd(s,{action:'npcQuest',id:'npc:'+keeper.id,choice:'accept'});
 cmd(s,{action:'speak',id:keeper.id,text:'Tell me about the town.'});
 const queued=d.reports.find(r=>r.person===keeper.id&&r.kind==='question');
 assert(queued);
 assert(applyDirector(s,{action:'radioReply',report:queued.id,text:'Visit the market first.'}).ok);
 at(p,door.x-dx*.28,door.y-dy*.28);replayRealmMotion(s,p,[[dx,dy,500]]);assert(!p.inside);
 assert(!s.players[1]);assert(stewardView(s).towns.some(t=>t.id===town.id));
 assert.equal(d.reports.filter(r=>r.kind==='reply').length,1);
 const depot=town.structures.map(id=>s.buildings[id]).find(b=>b.type==='store');
 const participants=town.roster.slice(1,4).map(id=>s.people[id]);
 const plan=planEvent(s,town,'fair',participants,{x:town.x,y:town.y});
 assert(plan&&!plan.finished);
 assert(d.journal.some(j=>j.type==='event.planned'&&j.plan.id===plan.plan.id));
 until(s,()=>plan.finished,120);
 assert(plan.phaseHistory.includes('outbound')&&plan.phaseHistory.includes('resolve'), JSON.stringify({plan,participants:participants.map(n=>({x:n.x,y:n.y,inside:n.inside,nav:n.nav})),depot}));
 assert(d.journal.some(j=>j.type==='event.resolved'&&j.event===plan.plan.id));
 assert(!participants.some(n=>n.event));
 const archive=applyDirector(s,{action:'dmExport'}).entries;
 assert(archive.every(entry=>entry.text===undefined),'exports exclude radio text');
}
{
 const s=createRealm(547),d=enableDirector(s),p=at(s.players[2],2.5,4.5);
 const initial=groundHeight(s,2,4);
 cmd(s,{action:'earth',mode:'dig',x:2,y:4});
 assert(Math.abs(groundHeight(s,2,4)-(initial-.1))<1e-8);assert.equal(p.pack.dirt,1);
 cmd(s,{action:'earth',mode:'fill',x:2,y:4});
 assert(Math.abs(groundHeight(s,2,4)-initial)<1e-8);assert(!p.pack.dirt);
 p.pack.water=0;
 const available=waterAt(s,2,4);assert(available>0);
 for(let i=0;i<Math.ceil(available/3);i++)cmd(s,{action:'gather',target:'2,4'});
 assert.equal(p.pack.water,available);assert.equal(waterAt(s,2,4),0);
 no(s,{action:'gather',target:'2,4'});
 assert(explored(p,18,4)&&!explored(p,29,4),'fog survey is wider but remains limited');
 at(p,38,3);advanceRealm(s,4,[2]);
 assert.equal(stewardView(s).hero.x,38);assert(!s.players[1]);
 assert(d.journal.some(x=>x.type==='terrain.shaped'));
}
console.log('PASS: populated village, physical door entry, unique quest giver and radio reply, disembodied DM, ordered event lifecycle and finite water with conserved dirt.');

{
 const s=createRealm(123),d=enableDirector(s),p=s.players[2],q=sitesFor(s.seed,1,0);
 at(p,q.x,q.y);advanceRealm(s,1,[2]);const town=d.towns[q.id];
 cmd(s,{action:'parley',id:town.flag,text:'Shall we open a trade route?'});
 const r=d.reports.at(-1);assert.equal(r.banner,town.id);
 assert(applyDirector(s,{action:'radioReply',report:r.id,text:'Aye. We will trade.',relation:18}).ok);
 assert.equal(town.relation,18);
 const placed=applyDirector(s,{action:'dmMessenger',town:town.id,kind:'scout',title:'A letter from Willowcross',text:'Could you help us survey the ridge?'});
 assert.ok(placed.ok,placed.message);
 const dispatch=d.messengers[placed.id],envoy=s.people[dispatch.person],x=envoy.x,y=envoy.y;
 until(s,()=>dispatch.phase==='waiting',45);
 assert(Math.hypot(x-envoy.x,y-envoy.y)>.7);
 cmd(s,{action:'speak',id:envoy.id,text:'I will help you.'});
 assert.equal(d.reports.at(-1).mission,dispatch.id);
 assert(applyDirector(s,{action:'radioReply',report:d.reports.at(-1).id,text:'I will tell the council.',decision:'accepted',relation:9}).ok);
 const outside={x:q.x+9,y:q.y+8};at(p,outside.x,outside.y);advanceRealm(s,2,[2]);
 until(s,()=>dispatch.phase==='done',35);assert.equal(town.relation,27);assert.equal(p.quests['quest:'+dispatch.id]?.state,'active');
 const worker=s.people[town.roster.find(id=>!s.people[id].leader&&s.people[id].home)];
 const cabin=s.buildings[worker.home],door=doorPoint(cabin),[dx,dy]=[[1,0],[0,1],[-1,0],[0,-1]][cabin.facing??0];
 s.time=143;d.nextEvent=10000;at(p,door.x+dx*.75,door.y+dy*.75);
 until(s,()=>worker.bed,45);assert.equal(roomAt(s,worker.x,worker.y)?.id,cabin.id);
 until(s,()=>cabin.door?.locked,12);
 no(s,{action:'door',id:cabin.id});
 for(let k=0;k<7&&cabin.door.hp;k++){cmd(s,{action:'door',id:cabin.id,mode:'strike'});advanceRealm(s,.5,[]);}
 assert.equal(cabin.door.hp,0);
 replayRealmMotion(s,p,[[-dx,-dy,500]]);assert.equal(p.inside,cabin.id);
 console.log('PASS: banner diplomacy, dispatched resident walks and delivers, decision travels back before changing relations, residents physically return to beds, night lock and breakable door.');
}
{
 const s=createRealm(123),d=enableDirector(s),p=s.players[2],site={x:.5,y:-.5};
 cmd(s,{action:'build',type:'flag',...site});
 const flag=Object.values(s.buildings)[0],stock={id:'stock',type:'store',x:flag.x+3,y:flag.y-3,radius:1.7,hp:100,flag:flag.id,stock:{seed:5},queue:[]},wood={id:'wood',type:'lumber',x:flag.x+3,y:flag.y+3,radius:1.35,hp:100,flag:flag.id,stock:{},queue:[]};
 s.buildings[stock.id]=stock;s.buildings[wood.id]=wood;
 const h={id:'bed',type:'home',x:flag.x-3,y:flag.y-4,radius:1.5,hp:100,flag:flag.id,stock:{},queue:[]};s.buildings[h.id]=h;
 const n={id:'worker',name:'Hollis',home:h.id,flag:flag.id,settled:true,hp:100,x:p.x-.4,y:p.y,pack:{},quality:{},mealUntil:190,buffs:{}};s.people[n.id]=n;
 at(n,p.x+.6,p.y);
 cmd(s,{action:'speak',id:n.id,text:'Gather wood for the settlement.'});
 assert(applyDirector(s,{action:'dmJob',report:d.reports.at(-1).id}).ok);assert.equal(n.job,wood.id);
 cmd(s,{action:'speak',id:n.id,text:'Work as a lumberjack.'});
 assert(applyDirector(s,{action:'dmJob',report:d.reports.at(-1).id}).ok);assert.equal(n.job,wood.id);
 cmd(s,{action:'speak',id:n.id,text:'Work as a planter.'});
 const ask=d.reports.at(-1);
 assert(!applyDirector(s,{action:'dmJob',report:ask.id}).ok);
 assert(applyDirector(s,{action:'radioReply',report:ask.id,text:'What should I do as a planter?'}).ok);
 cmd(s,{action:'speak',id:n.id,text:'Take seeds from our storehouse and plant them in nearby woods.'});
 const definition={id:'planter',label:'Planter',steps:['take-seeds','find-woodland','plant-seed','repeat'],batch:2};
 assert(!applyDirector(s,{action:'dmJob',report:d.reports.at(-1).id,definition:{...definition,steps:['arbitrary']}}).ok);
 const result=applyDirector(s,{action:'dmJob',report:d.reports.at(-1).id,definition});
 assert.ok(result.ok,result.message);assert.equal(n.customJob,'planter');
 const tx=Math.floor(flag.x)-4,ty=Math.floor(flag.y);s.nodes[cellKey(tx,ty)]={kind:'tree',ready:0};
 until(s,()=>Object.values(s.nodes).some(n=>n.kind==='sapling'),38);
 assert.equal(Object.values(s.nodes).filter(n=>n.kind==='sapling').length,1);
 assert.equal((stock.stock.seed??0)+(n.pack.seed??0),4);
 console.log('PASS: synonymous job orders share a workplace, unsupported steps rejected, clarification and a custom planter who physically moves and consumes a seed from storehouse.');
}
{
 const r=await req('/api/realms',{action:'create'});
 const v=await req('/api/realms',{key:r.key,action:'stat',stat:'strength',revision:r.revision,nonce:'delta'});
 assert(v.patch&&!v.world&&v.from===r.revision);assert.equal(v.patch.hero.put.stats.strength,2);
 const diff=await req('/api/realms',{key:r.key,action:'status',revision:v.revision});
 const full=await req('/api/realms',{key:r.key,action:'status'});
 assert(JSON.stringify(diff).length<JSON.stringify(full).length*.20);
 console.log('Idle sync:',JSON.stringify(diff).length,'bytes vs',JSON.stringify(full).length,'bytes full.');
 await rpc({action:'status',key:r.invite});
 const stale=await req('/api/realms',{key:r.key,action:'status',revision:-1});
 assert(stale.world&&!stale.patch);assert.equal(stale.world.players[2].stats.strength,2);
 console.log('PASS: cloud sync supplies sparse revision patches and full resync after divergence.');
}
{
 for(const seed of [21,123,994]){
  const s=createRealm(seed),d=enableDirector(s),p=s.players[2],site=sitesFor(seed,1,0);
  at(p,site.x,site.y);advanceRealm(s,.3,[2]);
  const t=d.towns[site.id];assert(t.structures.length>=7);
  const lots=t.structures.map(id=>s.buildings[id]).filter(b=>b.type!=='flag');
  assert(new Set(lots.map(b=>b.facing)).size>=2,'opposite doors turn to face different streets');
  for(const b of lots){
   assert(b.access?.length,'each built lot has a recorded doorstep route');
   const cells=b.access.map(k=>k.split(',').map(Number)),end=cells.at(-1);
   assert(['major','town'].includes(roadTier(s,...end)));
   const [x,y]=cells[0],outside=doorPoint(b,.55);
   assert(Math.floor(outside.x)===x&&Math.floor(outside.y)===y);
   for(let i=1;i<cells.length;i++)assert.equal(Math.abs(cells[i][0]-cells[i-1][0])+Math.abs(cells[i][1]-cells[i-1][1]),1);
  }
 }
 let highway=0;
 for(let cy=-11;cy<=11;cy++)for(let cx=-11;cx<=11;cx++){
  const q=sitesFor(123,cx,cy);
  if(q&&['city','town'].includes(q.kind))for(const [id] of existingRoads(123,cx,cy)){
   if(roadTier({seed:123,roads:{}},...id.split(',').map(Number))==='major')highway++;
  }
 }
 assert(highway>5);
 console.log('PASS: varied generated lots face their street, connected doors and tiered regional highways exist.');
}
{
 const s=createRealm(123),d=enableDirector(s),p=s.players[2];
 const flag=fixtureBuilding(s,'fort','flag',-.5,3.5,'fort');
 for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)s.claims[cellKey(x,y)]=flag.id;
 const store=fixtureBuilding(s,'stock','store',-4.5,4.5,flag.id,{wood:5,stone:5,food:10,water:10});
 const worker=testActor(s,'Wallwright',flag.id,-5,6);
 const run=wallRun({x:-5.88,y:9.76},{x:-1.97,y:10.33});
 assert.equal(run.length,2);assert.deepEqual(run[0].b,run[1].a);
 assert.deepEqual(run[1].b,{x:-2,y:10});
 at(p,flag.x,flag.y);
 cmd(s,{action:'wall',flag:flag.id,kind:'wood',sx:-5.88,sy:9.76,x:-1.97,y:10.33});
 assert(!wallBlocks(s,-5,10)&&store.stock.wood===5);
 until(s,()=>Object.keys(s.walls).length===2,78);
 assert.equal(store.stock.wood,3);assert(!worker.task||worker.task.kind!=='road');
 cmd(s,{action:'wall',flag:flag.id,kind:'stone',sx:-2,sy:9.92,x:-2,y:12});
 until(s,()=>Object.keys(s.walls).length===3,32);
 assert.equal(store.stock.stone,4);
 no(s,{action:'wall',flag:flag.id,kind:'stone',sx:-2,sy:10,x:-2,y:12});
 assert(wallBlocks(s,-2,10)&&wallBlocks(s,-5,10)&&!wallBlocks(s,-1,10));
 at(p,-5.2,9.5);replayRealmMotion(s,p,[[0,1,1000]]);assert(p.y<10);
 console.log('PASS: wall runs snap together at shared posts and corners; public movement collides only after conserved worker labor/materials.');
}
{
 const s=createRealm(123),d=enableDirector(s),p=s.players[2];
 const flag=fixtureBuilding(s,'walkers','flag',-4.5,-3.5,'walkers');
 const band=testActor(s,'Hiker',flag.id,-7.5,1.5,{party:2});
 d.nextEvent=9e8;
 // Remove natural obstructions on a controlled strip so we measure repeated NPC visits, not the hero.
 for(let x=-13;x<=-4;x++)for(let y=-1;y<=3;y++)s.nodes[cellKey(x,y)]={kind:'clear'};
 const cell={x:-9,y:1},k=cellKey(cell.x,cell.y),initial=groundHeight(s,cell.x,cell.y);
 assert.equal(roadTier(s,cell.x,cell.y),null);
 for(let i=0;i<118;i++){at(p,i%2?-5.5:-10.8,1);advanceRealm(s,3,[]);}
 assert(s.footpaths[k]>=1&&s.footpaths[k]<=10,'repeated off-road visits create between 0.01 and 0.10 wear');
 assert(Math.abs((initial-groundHeight(s,cell.x,cell.y))-s.footpaths[k]/100)<1e-8);
 assert.equal(roadTier(s,cell.x,cell.y),'foot');
 at(p,cell.x+.5,cell.y+.5);cmd(s,{action:'earth',mode:'dig',...cell});
 assert(!s.footpaths[k]&&!s.treads[k]);
 assert(Math.abs(initial-groundHeight(s,cell.x,cell.y)-.1)<1e-8);
 console.log('PASS: true NPC traversal cuts a capped footpath into terrain; changing chunk height erases worn cells and pending wear.');
}
{
 const stages=new Set(),ids=new Set();
 for(const seed of [21,123,994,63156]){
  const sites=nearSites(seed,0,0,40,2);
  assert(sites.length>=10);
  assert(Math.hypot(sites[0].x,sites[0].y)>60,'even the first settlement requires a journey');
  assert.deepEqual(sites,nearSites(seed,0,0,40,2),'generation is stable for a realm seed');
  ids.add(sites[0].id);
  for(const q of sites){
   stages.add(q.stage);
   for(const other of sites)if(other!==q)assert(Math.hypot(q.x-other.x,q.y-other.y)>51);
  }
  const hubs=sites.filter(q=>q.role==='hub');
  for(const q of hubs)for(const u of hubs)if(u!==q)assert(Math.hypot(q.x-u.x,q.y-u.y)>125);
 }
 assert(ids.size>1&&stages.size===4);
 // Probe a regional highway's continuity between dry, generated major towns.
 const seed=123,sites=nearSites(seed,0,0,28,2).filter(q=>q.role==='hub');
 const max=7;
 const starts=sites.filter(q=>roadTier({seed,roads:{},settlementGen:2},Math.floor(q.x),Math.floor(q.y))==='major');
 assert(starts.length>=2);
 const points=new Set();
 for(const q of starts.slice(0,max))for(let cy=q.cy-16;cy<=q.cy+16;cy++)for(let cx=q.cx-16;cx<=q.cx+16;cx++)
  for(const [k] of existingRoads(seed,cx,cy,2)){
   if(roadTier({seed,roads:{},settlementGen:2},...k.split(',').map(Number))==='major')points.add(k);
  }
 assert(points.size>120,'regional highways span many chunks');
 const legacy=createRealm(seed);enableDirector(legacy);
 assert.equal(sitesFor(seed,1,0).name,'Willowcross');
 assert.equal(sitesFor(seed,1,0,2),null);
 console.log('PASS: new realms generate sparse repeatable settlements and all four development stages; legacy settlement geography remains unchanged.');
}
