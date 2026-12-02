import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {createRealm,enableDirector,houseSpec,houseLevel,matchingHouseFloor,roomLocal,roomBounds,doorPoint,replayRealmMotion,applyRealm,realmGuest} from './public/realms/sim.mjs';
import {annexWorld} from './public/realms/world.mjs';
import {houseView} from './public/realms/render.mjs';
function fixture(seed=180,kind='home'){
 const s=createRealm(seed,2);enableDirector(s,{combat:true});
 const b=s.buildings.home={type:kind,radius:2.45,x:4,y:6,id:'home',angle:.37,hp:100,door:{hp:45,open:true},flag:'camp'};
 const p=s.players[2];const place=(u,v)=>({x:b.x+u*Math.cos(b.angle)-v*Math.sin(b.angle),y:b.y+u*Math.sin(b.angle)+v*Math.cos(b.angle)});
 Object.assign(p,place(0,0),{inside:b.id});
 return {s,p,b,place};
}
function send(s,p,b,dx,dy,ms){
 const c=Math.cos(b.angle),k=Math.sin(b.angle);
 replayRealmMotion(s,p,[[dx*c-dy*k,dx*k+dy*c,ms]]);
}
const F=fixture(),{s,p,b,place}=F,plan=houseSpec(s,b),[first,second]=plan.ramps;
assert.equal(plan.stories,3);
assert.equal(houseSpec(fixture(180,'house').s,fixture(180,'house').b).stories,2);
assert.equal(houseSpec(fixture(180,'hovel').s,fixture(180,'hovel').b).stories,1);
assert(new Set(Array.from({length:24},(_,seed)=>houseSpec(fixture(seed).s,fixture(seed).b).variant)).size===4);
assert.deepEqual(houseSpec(s,JSON.parse(JSON.stringify(b))),plan);
assert.notEqual(first.v,second.v);
assert.equal(houseView(b,{x:b.x+60,y:b.y},20),null);
assert.equal(houseView(b,{x:b.x+b.radius+.6,y:b.y},20),0);
assert.equal(houseView(b,p,7),null);
const direction=Math.sign(first.to-first.from);
const bottom=place(first.from-direction*.18,first.v);
Object.assign(p,bottom);
send(s,p,b,direction,0,190);
assert(p.houseHeight>.12&&p.houseHeight<.49,JSON.stringify(p));
assert.equal(houseView(b,p,20),0);
const saved=JSON.parse(JSON.stringify(s)),other=saved.players[2];
const position=roomLocal(b,p.x,p.y);
send(s,p,b,0,Math.sign(first.v),100);
assert(Math.abs(roomLocal(b,p.x,p.y).v-position.v)<first.half+.005,'cannot step off mid-stair');
send(saved,other,b,direction,0,130);
assert(other.houseHeight>.5&&other.houseHeight<1,'save/replay resumes the same stair at continuous height');
assert.equal(houseView(b,other,20),1);
send(saved,other,b,direction,0,260);
assert.equal(other.houseHeight,1);
assert(other.houseRamp===undefined);
assert.equal(houseView(b,other,20),1);
const outside={x:b.x+b.radius+2,y:b.y};
assert(!matchingHouseFloor(other,outside));
const ground={...other,houseHeight:0};
assert(!matchingHouseFloor(other,ground));
assert(matchingHouseFloor(other,{...other}));
const groundPerson=saved.people.neighbor={...other,id:'neighbor',hp:100,houseHeight:0,settled:true};
assert(!applyRealm(saved,2,{action:'speak',id:'neighbor'}).ok,'cannot speak through a ceiling');
const n=saved.players[3]={...other,role:3,id:'p3',hp:0,houseHeight:0};
assert(!applyRealm(saved,2,{action:'aid'}).ok,'cannot revive through a ceiling');
assert(applyRealm(saved,2,{action:'drop',item:'wood',qty:1}).ok);
const pile=Object.values(saved.drops)[0];assert.equal(pile.houseHeight,1);
n.hp=20;assert(!applyRealm(saved,3,{action:'pickup',id:pile.id}).ok);
const imported=fixture(241),annex=annexWorld(imported.s,saved);
assert(annex.ok,annex.message);
const movedHouse=imported.s.buildings[annex.id+':home'];
assert.deepEqual(houseSpec(imported.s,movedHouse),plan);
assert.equal(imported.s.drops[annex.id+':'+pile.id].inside,movedHouse.id);
const newSeat=realmGuest(imported.s,3,other);
assert.equal(newSeat.houseHeight,undefined);assert.equal(newSeat.houseRamp,undefined);assert.equal(newSeat.inside,undefined);
assert(applyRealm(saved,2,{action:'pickup',id:pile.id}).ok);
const crossDir=Math.sign(second.v-first.v);
send(saved,other,b,0,crossDir,490);
const wayIn=Math.sign(second.to-second.from),startUp=place(second.from-wayIn*.19,second.v);
Object.assign(other,startUp);
send(saved,other,b,wayIn,0,590);
assert.equal(other.houseHeight,2);
assert.equal(houseView(b,other,20),2);
Object.assign(other,doorPoint(b,-.30)); // Directly inside the door, but still two floors above it.
send(saved,other,b,1,0,200);
assert.equal(other.inside,b.id);
assert(roomLocal(b,other.x,other.y).u<roomBounds(b).w);
assert(!applyRealm(saved,2,{action:'door',id:b.id}).ok);
const startDown=place(second.to+wayIn*.19,second.v);
Object.assign(other,startDown);
send(saved,other,b,-wayIn,0,590);
assert.equal(other.houseHeight,1);
Object.assign(other,place(first.to+direction*.18,first.v));
send(saved,other,b,-direction,0,600);
assert.equal(houseLevel(other),0);
assert.equal(houseView(b,other,20),0);
Object.assign(other,doorPoint(b,-.30));send(saved,other,b,1,0,250);
assert.equal(other.inside,null);assert.equal(other.houseHeight,undefined);
const evade=fixture();const flight=houseSpec(evade.s,evade.b).ramps[0],sign=Math.sign(flight.to-flight.from);
Object.assign(evade.p,evade.place((flight.from+flight.to)/2,flight.v+flight.half+.20));
send(evade.s,evade.p,evade.b,0,-1,170);
assert.equal(houseLevel(evade.p),0,'side entry must not let a player skip the climb');

// Drive the actual portable web routes. A seeded fixture installs a house by
// modifying only the disposable database, not the production motion handler.
process.env.EMBER_SELFTEST='1';
const {handler,DB}=await import('./worker/preview.mjs');
const env={DB,ASHEN_SELF_HOSTED:true};
let now=1_820_000_000_000;
const oldDate=Date.now;Date.now=()=>now;
try {
 const api=(a,id='house-test-owner')=>handler.fetch(new Request('https://house-check.example/api/realms',{method:'POST',headers:{
  'content-type':'application/json','oai-authenticated-user-id':id,
 },body:JSON.stringify(a)}),env).then(x=>x.json());
 const created=await api({action:'create'});assert(created.ok,created.error);
 const {key}=created,room=created.party.room,sendApi=(action,more={})=>api({action,key,...more});
 const invite=await sendApi('partyInvite',{kind:'player'});assert(invite.result.ok,invite.result.message);
 const guest='house-test-friend';
 const joined=await api({action:'partyJoin',room,token:invite.result.token},guest);assert(joined.ok,joined.error);
 const row=await DB.prepare('SELECT id,state FROM rooms WHERE p2=?').bind(key).first();
 const g=JSON.parse(row.state.startsWith('gz:')?gunzipSync(Buffer.from(row.state.slice(3),'base64')).toString():row.state);
 const storyHouse={...b,radius:1.3,x:4.5,y:2.5,id:'fixture'};
 g.world.seed=180;
 for(let x=2;x<=7;x++)for(let y=0;y<=5;y++)g.world.nodes[x+','+y]={kind:'clear',ready:0};
 g.world.buildings[storyHouse.id]=storyHouse;
 const r=houseSpec(g.world,storyHouse).ramps[0],dir=Math.sign(r.to-r.from),turn=storyHouse.angle;
 const u=r.from-dir*.18,v=r.v;
 Object.assign(g.world.players[2],{x:storyHouse.x+u*Math.cos(turn)-v*Math.sin(turn),y:storyHouse.y+u*Math.sin(turn)+v*Math.cos(turn),inside:storyHouse.id});
 await DB.prepare('UPDATE rooms SET state=? WHERE id=?').bind(JSON.stringify(g),row.id).run();
 now+=1340;
 const moved=await sendApi('status',{motion:{id:'11111111111111111111111111111111-1',path:[[dir,0,1450]],active:false}});
 assert(moved.ok,moved.error);assert.equal(houseLevel(moved.world.players[2]),1,'real keyboard movement reaches floor two: '+moved.world.players[2].houseHeight);
 const reloaded=await sendApi('status');assert.equal(houseLevel(reloaded.world.players[2]),1);
 const peer=await api({action:'status',room},guest);assert(peer.ok,peer.error);assert.equal(houseLevel(peer.world.players[2]),1);
} finally {Date.now=oldDate;}
console.log('PASS: deterministic house variants, distance-based roofs, walk-in stairs and save/reload, separate floors, and authoritative portable co-op snapshots.');
