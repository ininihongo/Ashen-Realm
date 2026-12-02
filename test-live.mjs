import assert from 'node:assert/strict';
process.env.EMBER_SELFTEST='1';
const {handler,DB}=await import('./worker/preview.mjs');
const http=async(body,path='/api/expedition',method='POST')=>{
 const r=await handler.fetch(new Request('https://ember.example'+path,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),{DB});
 assert.equal(r.status,200,await r.clone().text());return r.json();
};
const rpc=async(method,params)=>http({jsonrpc:'2.0',id:1,method,params},'/mcp');
const before=Date.now();let now=before;Date.now=()=>now;
const room=await http({action:'create'});assert.equal(room.role,2);assert.equal(room.online[1],false);
const one=room.invite,two=room.key;assert.notEqual(one,two);
const p=(key,action,extra)=>http({key,action,...extra});
assert.equal((await p(two,'move',{x:480,y:200})).actionOk,false);
assert.equal((await p(one,'status')).role,1);
const seq=await Promise.all([p(one,'chat',{text:'Hello from Player 1'}),p(two,'chat',{text:'Hello from Player 2'})]);
assert(seq.every(v=>v.ok));
assert.equal((await p(one,'status')).messages.length,2);
assert.equal((await p(two,'status')).messages[0].text.startsWith('Hello'),true);
assert((await p(one,'offer',{give:'water',nonce:'first-offer'})).actionOk);
assert((await p(one,'offer',{give:'water',nonce:'first-offer'})).actionOk);
assert((await p(two,'accept')).actionOk);
assert((await p(two,'eat',{item:'water'})).actionOk);
assert((await p(two,'examine',{target:'camp'})).world.memory.camp);
assert.equal((await rpc('tools/list')).result.tools[0].name,'play_ember_and_tide');
const play=async(key,action,extra)=>JSON.parse((await rpc('tools/call',{name:'play_ember_and_tide',arguments:{key,action,...extra}})).result.content[0].text);
assert.equal((await play(two,'status')).ok,false);
assert.equal((await play(one,'status')).partnerOnline,true);
assert.equal((await play(one,'move',{place:'south_wood'})).actionOk,true);
for(let i=0;i<5;i++){now+=500;await p(two,'status');}
const w=(await play(one,'status'));
assert(w.me.y>420);assert(w.nearby.some(o=>o.id==='n2'));assert(w.me.water<94);assert(w.partner.water<100);
assert((await play(one,'pickup',{target:'n2'})).actionOk);
assert((await play(one,'store')).actionOk);
assert((await play(one,'craft',{recipe:'tinder'})).actionOk);
assert((await play(one,'examine',{target:'n2'})).notes.wood);
assert((await p(two,'status')).world.botMemory.wood);
const x=(await p(two,'status')).world.t;
now+=76_000;assert.equal((await p(two,'status')).world.t,x);
const html=await handler.fetch(new Request('https://ember.example/expedition'),{DB});assert.match(await html.text(),/Connect live/);
console.log('PASS: shared SQLite room, independent roles, concurrency, chat, accepted trade, two-browser state, real MCP control, inventory and expiry pause.');

const next=await http({action:'create'});
const A=next.invite,B=next.key;
await play(A,'status');
const act=async(key,action,args)=>{const v=await p(key,action,args);assert(v.actionOk,v.message||v.error);return v;};
const go=async (key,x,y)=>{
 await act(key,'move',{x,y});
 for(let i=0;i<10;i++){now+=500;await p(i%2?A:B,'status');}
};
const harvest=async (key,target,count)=>{
 for(let i=0;i<count;i++){await act(key,'pickup',{target});await act(key,'store');}
};
await go(A,246,166);await harvest(A,'n0',2);
await go(A,351,361);await harvest(A,'n1',1);
assert((await play(A,'craft',{recipe:'tinder'})).actionOk);
await go(A,479,270);
assert((await play(A,'craft',{recipe:'fire'})).signal);
const migrateRow=await DB.prepare('SELECT id, state FROM rooms WHERE p1 = ? OR p2 = ? LIMIT 1').bind(A,B).first();
const legacy=JSON.parse(migrateRow.state);
for(const k of ['quest','survey','stock','shelter','cache','beacon','scout'])delete legacy.world[k];
for(const x of [legacy.world.bot,legacy.world.player]){delete x.xp;delete x.warmth;delete x.skill;for(const k of ['reeds','stone','stew'])delete x.inv[k];}
legacy.world.nodes=legacy.world.nodes.filter(n=>n.id.startsWith('n'));
await DB.prepare('UPDATE rooms SET revision=revision+1, state=? WHERE id=?').bind(JSON.stringify(legacy),migrateRow.id).run();
assert.equal((await play(A,'status')).me.xp,25);
await go(B,617,150);await harvest(B,'n4',1);
await go(B,351,361);await harvest(B,'n1',1);
await go(B,205,297);await harvest(B,'reed-west',1);
await go(B,479,270);await act(B,'craft',{recipe:'cache'});
assert.equal((await p(B,'pickup',{target:'n0'})).actionOk,false);
await act(A,'supply',{transfer:'deposit',item:'berries'});
const pulls=await Promise.all([p(A,'supply',{transfer:'withdraw',item:'berries'}),p(B,'supply',{transfer:'withdraw',item:'berries'})]);
assert.equal(pulls.filter(v=>v.actionOk).length,1);
await go(A,543,135);assert((await play(A,'examine',{target:'cairn'})).actionOk);
await go(B,809,303);await act(B,'examine',{target:'headland'});
const campaign=await play(A,'status');assert.equal(campaign.me.xp,60);assert.equal(campaign.partner.xp,60);assert(campaign.quests.find(q=>q.id==='survey').done);
assert((await play(A,'specialize',{skill:'pathfinder'})).actionOk);
assert.equal((await p(B,'status')).world.bot.skill,'pathfinder');
console.log('PASS: live upgrade of pre-patch save, shared quest XP, independent map survey, chest concurrency and MCP specialization.');
await go(A,246,166);await harvest(A,'n0',2);
await go(A,351,361);await harvest(A,'n1',1);
await go(A,205,297);await harvest(A,'reed-west',2);
await go(A,698,371);await harvest(A,'reed-east',1);
await go(A,479,270);await act(A,'craft',{recipe:'shelter'});
await go(B,767,211);await harvest(B,'n3',2);
await go(B,617,150);await harvest(B,'n4',1);
await act(B,'craft',{recipe:'tinder'});
await go(B,752,309);await harvest(B,'flint-east',2);
await go(B,809,303);await act(B,'craft',{recipe:'beacon'});
const finale=await play(A,'status');
assert(finale.beacon&&finale.camp.shelter&&finale.camp.cache);
assert.equal(finale.me.xp,150);assert.equal(finale.partner.xp,150);
assert(finale.quests.filter(q=>['first','campcraft','survey','beacon'].includes(q.id)).every(q=>q.done));
console.log('PASS: complete hosted-handler co-op campaign through beacon, harvested and built without granted resources.');

// Both roles standing at Sable, then competing decisions from different clients.
await go(A,778,344);await go(B,778,344);
const decisions=await Promise.all([p(A,'scout',{choice:'escort',nonce:'branch-A'}),p(B,'scout',{choice:'escort',nonce:'branch-B'})]);
assert.equal(decisions.filter(v=>v.actionOk).length,1);
const v0=await play(A,'status');assert.equal(v0.scout.branch,'escort');
await act(B,'leave');now+=1000;const paused=await play(A,'status');
assert.equal(paused.scout.leg,v0.scout.leg);
assert.equal(paused.partnerOnline,false);
assert.equal((await p(B,'status')).world.scout.branch,'escort');
await go(A,770,417);await go(B,817,472);
for(let i=0;i<12;i++){now+=500;await p(i%2?A:B,'status');}
assert.equal((await play(A,'status')).scout.phase,'arrived');
await act(B,'scout',{choice:'finish',nonce:'payout'});
assert((await p(B,'scout',{choice:'finish',nonce:'payout'})).actionOk);
assert.equal((await p(A,'scout',{choice:'finish',nonce:'retry'})).actionOk,false);
const verdict=await play(A,'status');
assert.equal(verdict.me.xp,200);assert.equal(verdict.partner.xp,200);
assert(verdict.quests.filter(q=>['first','campcraft','survey','beacon','watch'].includes(q.id)).every(q=>q.done));
const nextDay=now+26*60*60*1000;now=nextDay;
assert((await p(B,'status')).ok,'camp can be resumed next day');
console.log('PASS: shared branch selection, escort disconnect/rejoin, once-only payout, and next-day room resume.');

await play(A,'status');
await go(B,817,472);
await go(A,590,365);
assert.equal((await p(B,'journey',{route:'cross'})).actionOk,false,'crossing needs both players');
await go(A,817,472);
assert.equal((await play(A,'journey',{route:'cross'})).region,'far');
const onFar=await p(B,'status');assert.equal(onFar.world.region,'far');
assert.equal((await p(A,'move',{place:'camp'})).actionOk,false);
await go(A,414,390);await harvest(A,'far-wood',2);
await go(A,212,363);await harvest(A,'far-reed',2);
await go(A,733,263);await harvest(A,'far-stone',1);
await go(A,566,207);await act(A,'craft',{recipe:'winch'});
await go(A,455,218);
assert((await play(A,'journey',{route:'westlever'})).actionOk);
assert.equal((await p(B,'journey',{route:'eastlever'})).actionOk,false);
await go(A,540,300);
assert.equal((await play(A,'status')).tower.lever,null,'a departed holder releases lever');
await go(A,455,218);
assert((await play(A,'journey',{route:'westlever'})).actionOk);
await go(B,676,218);
assert((await act(B,'journey',{route:'eastlever'})).world.tower.open);
assert.equal((await p(B,'journey',{route:'eastlever'})).actionOk,false);
await go(A,172,465);await go(B,172,465);
assert((await act(B,'journey',{route:'cross'})).world.region==='cove');
await go(A,479,270);await go(B,479,270);
const won=await play(A,'journey',{route:'signal'});
assert(won.victory);assert(won.quests.every(q=>q.done));assert.equal(won.me.xp,335);assert.equal(won.partner.xp,335);
assert.equal((await p(B,'journey',{route:'signal'})).actionOk,false);
const returned=await p(B,'status');assert(returned.world.victory);
const waterAtVictory=returned.world.player.water;
now+=1000;assert.equal((await p(B,'status')).world.player.water,waterAtVictory);
console.log('PASS: full two-role campaign, co-op crossing, map-specific targets, tower with two roles, camp return, and once-only campaign finish.');

// Browser movement does not wait for, or leave behind, a destination command.
const precise=await http({action:'create'});
const M=precise.invite,N=precise.key;
await play(M,'status');
const start=precise.world.player;
const motion=(id,path,active=false,region='cove')=>({motion:{id,path,active,region}});
now+=70;
const tap=await p(N,'status',motion('p-tap',[[1,0,50]]));
assert.equal(tap.ack,'p-tap');
const expected=start.x+6.85;
assert(Math.abs(tap.world.player.x-expected)<1e-9);
assert.equal(tap.world.player.y,start.y);
const afterTap=await play(M,'status');
assert(Math.abs(afterTap.partner.x-expected)<1e-9,'real Player 1 sees browser movement');
now+=420;
const repeat=await p(N,'status',motion('p-tap',[[1,0,50]]));
assert(Math.abs(repeat.world.player.x-expected)<1e-9,'retry no double movement');
const direction=await p(N,'status',motion('p-turn',[[0,-1,100],[-1,0,100]],true));
assert(Math.abs(direction.world.player.x-(expected-13.7))<1e-9);
assert(Math.abs(direction.world.player.y-(start.y-13.7))<1e-9);
assert.equal((await p(M,'status')).peerMotion.dx,-1);
now+=350;const stopped=await p(N,'status',motion('p-stop',[]));
assert.equal(stopped.world.player.action,'Wait');
assert.equal((await p(M,'status')).peerMotion,null);
now+=650;
const stale=await p(N,'status',motion('p-stale',[[1,0,700]],false,'far'));
assert.equal(stale.world.player.x,stopped.world.player.x);
assert.equal(stale.world.player.y,stopped.world.player.y);
const rejected=await p(N,'status',motion('p-invalid',[[2,0,100]]));
assert.notEqual(rejected.ack,'p-invalid');
await p(M,'leave');now+=250;
const alone=await p(N,'status',motion('p-paused',[[1,0,250]]));
assert.equal(alone.world.player.x,stopped.world.player.x);
await play(M,'status');
assert.equal((await p(N,'status')).world.player.x,stopped.world.player.x);
await act(M,'move',{place:'camp'});now+=800;
const shared=await p(N,'status');
assert(shared.world.bot.y<precise.world.bot.y,'MCP destination continues to move in same room');
const inputAndAction=await p(N,'examine',{target:'camp',...motion('p-act',[[0,-1,65]],false)});
assert(inputAndAction.actionOk);
assert.match(inputAndAction.world.memory.camp.note,/ring/);
console.log('PASS: 50 ms tap, reverse turn, confirmed stop, lost-response retry, stale region and offline guards, movement plus interaction, and shared Dot motion.');

// Transport used by the actual browser controls, not just direct HTTP requests.
const {connect}=await import('./public/live.mjs');
const previousFetch=globalThis.fetch;
globalThis.document={hidden:true}; // Keep background polling out of this deterministic test.
globalThis.fetch=(url,options)=>handler.fetch(new Request(new URL(url,'https://ember.example'),options),{DB});
let snapshot,buffer=null;
const browser=connect(v=>snapshot=v,()=>assert.fail('unexpected browser transport error'),{
 has:()=>buffer!==null,
 take:()=>{const step=buffer;buffer=null;return step;}
});
try{
 const fresh=await browser.start();
 await play(fresh.invite,'status');
 assert((await browser.send({action:'examine',target:'camp'})).actionOk);
 assert(snapshot.world.memory.camp);
 assert((await browser.send({action:'chat',text:'Ready at camp.'})).actionOk);
 assert.equal((await play(fresh.invite,'status')).recentChat.at(-1).text,'Ready at camp.');
 assert((await play(fresh.invite,'offer',{give:'water'})).actionOk);
 assert((await browser.send({action:'accept'})).actionOk);
 assert.equal(snapshot.world.player.inv.water,1);
 assert((await browser.send({action:'eat',item:'water'})).actionOk);
 assert.equal(snapshot.world.player.inv.water,0);
 buffer={region:'cove',path:[[0,-1,55]],active:false};now+=100;
 assert((await browser.send({action:'examine',target:'camp'})).actionOk);
 assert(snapshot.world.player.y<fresh.world.player.y);
 await browser.send({action:'leave'});
 assert.equal((await play(fresh.invite,'status')).partnerOnline,false);
}finally{browser.close();globalThis.fetch=previousFetch;delete globalThis.document;}
console.log('PASS: the actual browser connection exposes and sends examine, chat, trade, consume, movement + interaction and leave.');

const radio=await http({action:'create'});
assert(!radio.online[1]);
const saved=await p(radio.key,'chat',{text:'Meet me at the headland.'});
assert(saved.actionOk);assert(saved.messages.at(-1).id>0);assert.equal(saved.world.t,0);
const received=await play(radio.invite,'status');
assert.equal(received.recentChat.at(-1).text,'Meet me at the headland.');
await p(radio.key,'move',{x:138,y:500});now+=1400;await p(radio.key,'status');now+=1400;
const response=await play(radio.invite,'chat',{text:'I hear you from the other shore.'});
assert(response.actionOk);
const radioState=await p(radio.key,'status');
assert(Math.hypot(radioState.world.player.x-radioState.world.bot.x,radioState.world.player.y-radioState.world.bot.y)>200);
assert.equal(radioState.messages.at(-1).text,'I hear you from the other shore.');
assert(radioState.messages[1].id>radioState.messages[0].id);
assert.equal((await p(radio.key,'offer',{give:'berries'})).actionOk,false);
await play(radio.invite,'leave');
assert((await p(radio.key,'chat',{text:'Supply chest is ready when you return.'})).actionOk);
assert.equal((await play(radio.invite,'status')).recentChat.at(-1).text,'Supply chest is ready when you return.');
console.log('PASS: radio works out of range or while away, survives rejoin, and does not start survival or widen trade range.');

const rest=await http({action:'create'});
const RA=rest.invite,RB=rest.key;
const findRoom=()=>DB.prepare('SELECT id,state FROM rooms WHERE p1 = ? OR p2 = ? LIMIT 1').bind(RA,RB).first();
async function hydrateFixture(edit){
 const row=await findRoom();const room=JSON.parse(row.state);edit(room);
 await DB.prepare('UPDATE rooms SET revision=revision+1, state=? WHERE id=?').bind(JSON.stringify(room),row.id).run();
}
await hydrateFixture(g=>{
 const w=g.world;w.t=170;w.fire=w.beacon=w.shelter=w.cache=true;
 w.survey={cairn:true,headland:true};w.scout.phase='complete';w.scout.branch='recruit';w.scout.delivered=6;
 w.player.water=0;w.player.hp=88;w.player.inv.water=1;w.player.inv.stone=3;w.stock.berries=4;
});
let away=await p(RB,'status');assert(!away.online[1]);
const still=await play(RA,'chat',{text:'I will return later.'});assert(still.actionOk);assert(!still.survivalActive);
assert(!(await p(RB,'status')).online[1],'an away radio message is not a gameplay rejoin');
now+=90_000;
away=await p(RB,'status');assert.equal(away.world.t,170);assert.equal(away.world.player.hp,88);
assert(away.world.quest.watch);
const drink=await p(RB,'eat',{item:'water',nonce:'dry-resume'});
assert(drink.actionOk&&!drink.survivalActive);assert.equal(drink.world.player.water,42);
assert.equal(drink.world.player.inv.water,0);
const once=await p(RB,'eat',{item:'water',nonce:'dry-resume'});
assert.equal(once.world.player.water,42);assert.equal(once.world.player.inv.water,0);
assert.equal((await p(RB,'eat',{item:'water',nonce:'extra-drink'})).actionOk,false);
assert(!(await play(RA,'status')).survivalActive);
await act(RA,'move',{place:'landing'});await act(RB,'move',{place:'landing'});
for(let i=0;i<5;i++){now+=1000;await p(RB,'status');}
assert.equal((await p(RB,'status')).world.player.water,42,'the reunion window holds survival');
const crossed=await play(RA,'journey',{route:'cross'});assert(crossed.actionOk);assert.equal(crossed.region,'far');
await act(RB,'move',{place:'far_water'});now+=4000;let live=await p(RB,'status');
assert(live.survivalActive);assert(live.world.player.water<42);
now+=18_000;await p(RA,'status');const idle=await p(RB,'status');assert(idle.online[1]);assert(!idle.survivalActive);
const idleWater=idle.world.player.water;
await act(RB,'move',{place:'tower'});now+=1000;live=await p(RB,'status');
assert.equal(live.world.player.water,idleWater,'idle peer presence alone does not drain water');
await hydrateFixture(g=>{g.world.ended=true;g.world.player.hp=0;g.world.player.water=0;g.seen[1]=0;});
const beforeCamp=JSON.parse((await findRoom()).state).world;
const recovery=await p(RB,'recover',{nonce:'recover-at-camp'});
assert(recovery.actionOk&&!recovery.online[1]&&!recovery.survivalActive);
assert(!recovery.world.ended);assert.equal(recovery.world.region,'cove');assert.equal(recovery.world.player.hp,75);
assert(recovery.world.quest.watch&&recovery.world.beacon&&recovery.world.cache);
assert.equal(recovery.world.scout.delivered,beforeCamp.scout.delivered);assert.equal(recovery.world.player.inv.stone,3);
assert.equal(recovery.world.stock.berries,beforeCamp.stock.berries);
assert.equal((await p(RB,'recover',{nonce:'second-recovery'})).actionOk,false);
console.log('PASS: real idle timeout, radio stays away, drink once at zero water, safe return, live crossing, and rescue of an ended room without losing quest or packs.');

// The first lever is a persistent position-based hold, not a timing challenge.
// Exercise both turn orders through the Player 1 JSON-RPC and browser transport
// on fresh fixtures, including an idle gap, a refresh, and presence expiry.
globalThis.document={hidden:true};
globalThis.fetch=(url,options)=>handler.fetch(new Request(new URL(url,'https://ember.example'),options),{DB});
try{
 for(const firstRole of [1,2]){
  let transport, browserView;
  const openBrowser=()=>connect(v=>browserView=v,()=>assert.fail('unexpected tower transport error'),{has:()=>false,take:()=>null});
  try{
   transport=openBrowser();
   const fresh=await transport.start();
   const key=fresh.key, invite=fresh.invite;
   const row=await DB.prepare('SELECT id,state FROM rooms WHERE p2 = ?').bind(key).first();
   const g=JSON.parse(row.state), w=g.world;
   Object.assign(w,{region:'far',t:180,winch:true,fire:true,beacon:true,cache:true,shelter:true});
   Object.assign(w.survey,{cairn:true,headland:true});
   Object.assign(w.scout,{phase:'complete',branch:'recruit'});
   Object.assign(w.bot,{x:455,y:218});
   Object.assign(w.player,{x:676,y:218});
   await DB.prepare('UPDATE rooms SET revision=revision+1,state=? WHERE id=?').bind(JSON.stringify(g),row.id).run();
   const agent=(action,extra)=>play(invite,action,extra);
   const user=(action,extra)=>transport.send({action,...extra});
   const sameJournal=(agentState,userState)=>{
    assert.deepEqual(agentState.quests.filter(q=>q.done).map(q=>q.id).sort(),
      Object.entries(userState.world.quest).filter(([,done])=>done).map(([id])=>id).sort());
   };
   await agent('status');
   const firstLever=firstRole===1?'westlever':'eastlever';
   assert((await (firstRole===1?agent:user)('journey',{route:firstLever})).actionOk);
   const checkHold=view=>assert.deepEqual(view.lever,{id:firstLever,role:firstRole});
   now+=35_000;
   transport.close();
   transport=openBrowser();
   await transport.start(key);
   checkHold(browserView.world.tower);
   assert(!browserView.survivalActive);
   now+=60_000; // Player 1 now expired from presence, but has not moved.
   const waiting=await user('status');
   checkHold(waiting.world.tower);
   assert(!waiting.online[1]&&!waiting.survivalActive);
   assert.equal((await user('journey',{route:'eastlever'})).actionOk,false,
     'an absent Player 1 still needs to rejoin; Player 2 cannot finish alone');
   const rejoin=await agent('status');
   checkHold(rejoin.tower);
   assert(rejoin.partnerOnline);
   const second=firstRole===1?user:agent;
   const opposite=firstRole===1?'eastlever':'westlever';
   assert((await second('journey',{route:opposite})).actionOk);
   const chart=await agent('status');
   assert(chart.tower.open);
   assert(chart.quests.find(q=>q.id==='tower').done);
   assert(browserView.world.tower.open || (await user('status')).world.tower.open);
   sameJournal(chart,browserView);
   assert.equal((await second('journey',{route:opposite})).actionOk,false);
   assert.equal((await agent('status')).me.xp,chart.me.xp);
   async function meetup(place){
    assert((await agent('move',{place})).actionOk);
    assert((await user('move',{place})).actionOk);
    for(let i=0;i<8;i++){now+=500;await user('status');}
   }
   await meetup('home');
   assert((await user('journey',{route:'cross'})).actionOk);
   await meetup('camp');
   const finish=await agent('journey',{route:'signal'});
   assert(finish.actionOk&&finish.victory);
   assert.equal((await user('journey',{route:'signal'})).actionOk,false);
   transport.close();
   transport=openBrowser();
   await transport.start(key);
   assert(browserView.world.victory);
   sameJournal(finish,browserView);
   assert.equal(browserView.world.player.xp,finish.partner.xp);
   assert.equal(browserView.world.bot.xp,finish.me.xp);
   assert.equal(browserView.world.events.filter(x=>x.includes('A cutter answered')).length,1);
  }finally{transport?.close();}
 }
}finally{globalThis.fetch=previousFetch;delete globalThis.document;}
console.log('PASS: Player 1 MCP and Player 2 browser transport, either lever order, idle refresh and presence expiry, then one ending and matching journals.');
