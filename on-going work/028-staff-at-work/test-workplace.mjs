import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.argv[2]??'./public/realms';
const url=name=>pathToFileURL(resolve(root,name));
const {createRealm,advanceRealm,inRoom,doorPoint,roomLocal,roomBounds}=await import(url('sim.mjs'));
const {buyCivicStall}=await import(url('civic-economy.mjs'));
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function make(type,{angle=Math.PI*.31,generated=false,repeat=false}={}){
 const s=createRealm(3801,1);
 Object.assign(s,{directed:true,localDialogue:true,time:40,nextGeography:Infinity});
 s.options={visitorRate:0};
 const f=s.buildings.f={id:'f',type:'flag',x:-6,y:5,radius:.5,hp:100,flag:'f',nextVisitor:Infinity,stock:{},generated};
 const b=s.buildings.work={id:'work',type,x:.2,y:.3,radius:1.35,hp:100,flag:f.id,stock:{},qualities:{},queue:[],angle,generated,door:{hp:45,open:false,locked:false}};
 const point=repeat?{x:3.12,y:-.1}:doorPoint(b,1.45);
 const n=s.people.worker={...structuredClone(s.players[2]),...point,id:'worker',name:'Fixture worker',role:undefined,flag:f.id,job:b.id,home:null,settled:true,mode:'resident',inside:null,mealUntil:999,pack:{},civic:{buyAt:999,tavernTryAt:999},workAt:0};
 return {s,f,b,n};
}
function ride(q,seconds,observe=()=>{}){
 const {s,b,n}=q;let door=false,crossed=false,initial=gap(n,b)>0;
 for(let i=0;i<Math.ceil(seconds/.2);i++){
  const prior={...n};
  advanceRealm(s,.2,[],true);
  assert(gap(prior,n)<1.4,'worker must move without teleporting');
  door||=b.door.open;
  if(n.inside===b.id&&prior.inside!==b.id){assert(b.door.open);assert(door);const p=roomLocal(b,n.x,n.y);assert(p.u>roomBounds(b).w-.8&&Math.abs(p.v)<.47,'worker must cross through entrance');crossed=true;}
  observe(q,i);
 }
 return {door,crossed};
}
const smith=make('smith',{repeat:true});
smith.b.queue.push({item:'pick',req:{ore:1},loaded:{},progress:0});
assert(ride(smith,10).crossed,'smith with no supplies must still staff the smithy');
assert.equal(smith.n.inside,'work');
assert.equal(smith.b.queue[0].progress,0);
smith.b.queue[0].loaded.ore=1;
ride(smith,1);assert(smith.b.queue[0].progress>0,'production begins inside');
for(const type of ['bank','store','bloomery','tavern','barracks','market']){
 const q=make(type,{angle:Math.PI*.79});
 const {door,crossed}=ride(q,8);
 assert(door&&crossed,type+' employee should walk through the door');
 assert(inRoom(q.b,q.n.x,q.n.y));
 assert.equal(q.n.inside,q.b.id);
 if(type==='bank'||type==='store'){
  const item=type==='bank'?'gold':'wood'; const p=doorPoint(q.b,1.55);
  q.s.drops.fixture={...p,id:'fixture',flag:'f',pack:{[item]:2}};
  let left=false;
  ride(q,12,()=>{left||=q.n.inside!==q.b.id;});
  assert(left,'porter should go outside to collect');
  assert.equal(q.n.inside,q.b.id,'porter should return to work');
  assert.equal(q.b.stock[item],2,'parcel delivered to the workplace');
 }
}
const market=make('market',{generated:true,angle:1.12});
Object.assign(market.n,{civicStall:{...doorPoint(market.b,1),phase:'open',day:0,stock:{food:8,water:4},till:{gold:3},units:2,next:999}});
assert(ride(market,12).crossed,'legacy outdoor stall should move behind the market counter');
assert.equal(market.n.civicStall.counter,market.b.id);
assert.equal(market.n.civicStall.phase,'open');
assert.equal(market.n.civicStall.till.gold,3,'preserve previous till');
const player=market.s.players[2];
Object.assign(player,doorPoint(market.b,.5),{inside:null});
assert.equal(buyCivicStall(market.s,player,market.n.id,'food').ok,false);
Object.assign(player,{x:market.b.x,y:market.b.y,inside:market.b.id});
assert.equal(buyCivicStall(market.s,player,market.n.id,'food').ok,true);
assert.equal(market.n.civicStall.stock.food,7);
const zone=make('market');
zone.f.marketZone={slots:[doorPoint(zone.b,2.2)]};
ride(zone,8);
assert.equal(zone.n.civicStall?.phase,'open','explicit outdoor stalls keep operating');
assert(!zone.n.civicStall.counter);
assert(!zone.n.inside);
// The shift still ends at night; the blacksmith will physically return at dawn.
const late=make('smith',{angle:Math.PI*.12});
late.s.buildings.home={id:'home',type:'hovel',x:-5.2,y:3.1,flag:'f',radius:1.05,hp:100,angle:.55,door:{hp:45,open:false,locked:false}};
late.n.home='home';
assert(ride(late,8).crossed);
late.s.time=145;
ride(late,13);
assert.equal(late.n.inside,'home');
assert(late.n.bed);
late.s.time=190;
assert(ride(late,14).crossed);
assert.equal(late.n.inside,'work');
assert(!late.n.bed);
const mine=make('mine');
let started=0;
ride(mine,30,()=>{if(mine.n.workAt&&!started){started=mine.s.time;assert(mine.n.inside===mine.b.id);assert(mine.n.workAt-started>=9.9,'mine waits for extraction');}});
assert(started>0);assert(Object.values(mine.s.drops).some(d=>d.pack.stone>0),'worker exits and drops extracted stone');
console.log('PASS: indoor staff traverse rotated, closed doors; idle smith, store, bank, workshop, tavern, barracks and market; porter and timed mining loops; market migration, retail and outdoor stall retained.');
