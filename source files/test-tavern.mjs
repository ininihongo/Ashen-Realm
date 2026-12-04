import assert from 'node:assert/strict';
import {createRealm,enableDirector,advanceRealm,applyRealm,roomAt} from './public/realms/sim.mjs';
import {DAY,setRealmOptions,distance} from './public/realms/world.mjs';
import {planEvent} from './public/realms/campaign.mjs';
import {structureLabor} from './public/realms/rules.mjs';
import {entranceSign,TAVERN_COTS} from './public/realms/architecture.mjs';

export function tavernFixture(){
 const s=createRealm(123,3),d=enableDirector(s);s.localDialogue=true;
 assert(setRealmOptions(s,{worldEvents:0,townGrowth:0,raidFrequency:0,diplomacy:0,expeditions:0,visitorRate:0,hazards:0,weatherIntensity:0,warTension:0}).ok);
 Object.assign(d,{lastSurvey:1e9,nextCampSeed:1e9,nextPioneers:1e9,nextWildSurvey:1e9,nextEvolution:1e9});
 const b=(id,type,x,y,stock={},flag='flag')=>({id,type,x,y,flag,hp:100,radius:type==='tavern'?1.8:1,stock,qualities:{},queue:[],nextVisitor:1e9,facing:0});
 s.buildings={
  flag:{...b('flag','flag',2.5,5.5),owner:2},
  store:b('store','store',-1.5,4.5,{food:14,water:14,bread:14,stew:14}),
  bank:b('bank','bank',-4.5,7.5,{gold:40}),
  inn:b('inn','tavern',-7.5,4.5),
  home:b('home','tent',-1.5,8.5)
 };
 for(const k of ['0,0','-1,0'])s.claims[k]='flag';
 const n=(id,x,y,job,extra={})=>({id,name:id,x,y,job,home:'home',flag:'flag',hp:100,settled:true,pack:{},quality:{},civic:{purse:{}},food:90,water:90,mana:0,mealUntil:1e9,...extra});
 s.people={keeper:n('keeper',-7.5,2,'inn'),banker:n('banker',-4.5,8.8,'bank')};
 for(let y=-3;y<=12;y++)for(let x=-11;x<=12;x++)s.nodes[x+','+y]={kind:'clear'};
 Object.assign(s.players[2],{x:2.5,y:5.5,inside:null,pack:{gold:100}});
 s.nextWatchAt=1e9;
 return {s,b,n,d};
}
const tick=(s,n=.2)=>advanceRealm(s,n,[]);
function until(s,check,reason,tries=170){
 for(let i=0;i<tries&&!check();i++)tick(s);
 assert(check(),reason+' at '+s.time+' / '+JSON.stringify(Object.values(s.people).map(n=>[n.id,n.x,n.y,n.inside,n.bed])));
}
function playerIn(s,b){Object.assign(s.players[2],{x:b.x,y:b.y,inside:b.id});}
function total(s,item){
 return [...Object.values(s.buildings).map(b=>b.stock),...Object.values(s.players).map(p=>p.pack),
  ...Object.values(s.people).flatMap(n=>[n.pack,n.civic?.purse,n.civic?.bankCargo,n.civic?.tavernCargo?.goods])].reduce((a,b)=>a+(b?.[item]??0),0);
}
{
 const {s}=tavernFixture(),p=s.players[2];
 delete s.buildings.inn;delete s.people.keeper;
 p.pack={wood:14,stone:8,fiber:4};
 let site=null;
 for(const [x,y] of [[2.5,.5],[5.5,.5],[8.5,2.5],[-7.5,4.5],[-5.5,11.5]]){
  Object.assign(p,{x,y});
  if(applyRealm(s,2,{action:'build',type:'tavern',x,y}).ok){site=Object.values(s.construction).find(b=>b.type==='tavern');break;}
 }
 assert(site,'terrain, ownership and materials permit a normal tavern plot');
 assert.deepEqual(site.required,{wood:14,stone:8,fiber:4});
 assert.equal(site.labor,26);assert.equal(structureLabor('tavern'),26);assert.deepEqual(p.pack,{});
 advanceRealm(s,structureLabor('tavern')+2,[2]);
 assert(Object.values(s.buildings).some(b=>b.type==='tavern'),'normal construction produced the signed and furnished building');
}

{
 const {s}=tavernFixture(),inn=s.buildings.inn,store=s.buildings.store,bank=s.buildings.bank,n=s.people.keeper;
 assert.equal(entranceSign(inn).label,'Tavern');assert.equal(TAVERN_COTS.length,4);
 assert(!applyRealm(s,2,{action:'tavernBuy',id:inn.id,item:'food'}).ok);
 tick(s);assert.equal(store.stock.food,14,'stock not teleported to the tavern');
 until(s,()=>n.civic.tavernCargo,'keeper collected stock');assert.equal(inn.stock.food,undefined);
 assert.equal(total(s,'food'),14);
 until(s,()=>inn.stock.food===8,'stock physically delivered');
 assert.equal(roomAt(s,n.x,n.y)?.id,inn.id);
 playerIn(s,inn);
 for(const item of ['food','water','bread','stew'])assert(applyRealm(s,2,{action:'tavernBuy',id:inn.id,item}).ok,item);
 assert.equal(s.players[2].pack.gold,76);assert.equal(inn.stock.gold,24);assert.equal(inn.civicTaxDue,6);
 assert(!applyRealm(s,2,{action:'tavernBuy',id:inn.id,item:'stone'}).ok);
 delete inn.stock.bread;
 assert(!applyRealm(s,2,{action:'tavernBuy',id:inn.id,item:'bread'}).ok);
 assert.equal(s.players[2].pack.gold,76);
 s.time=137;tick(s);assert.equal(bank.stock.gold,40);assert.equal(inn.civicTaxDue,6);
 until(s,()=>s.people.banker.civic.bankCargo?.gold===6,'banker collected actual gold');
 assert.equal(bank.stock.gold,40);assert.equal(inn.stock.gold,18);
 const copy=structuredClone(s);
 until(copy,()=>!copy.people.banker.civic.bankCargo,'banker delivered after reload');
 advanceRealm(copy,12,[]);
 assert.equal(total(copy,'gold'),140);assert.equal(copy.buildings.inn.stock.gold,18);
 assert.equal(copy.director.journal.filter(e=>e.type==='bank.tavern_collection').length,1);
}
{
 const {s,d,b,n}=tavernFixture(),inn=s.buildings.inn;
 const town=d.towns.road={id:'road',flag:'road',x:4,y:3,name:'March',kind:'town',generated:true,roster:[],structures:[]};
 s.buildings.road=b('road','flag',4,3,{},'road');
 s.buildings.roadStore=b('roadStore','store',8,3,{food:9,water:9},'road');
 const walkers=[n('sage',-2.7,5.5,null,{pack:{gold:8},flag:'road',home:null}),n('guard',-2.7,6.0,null,{pack:{gold:8},flag:'road',home:null})];
 for(const w of walkers)s.people[w.id]=w;
 const e=planEvent(s,town,'adventure',walkers,{x:8.5,y:8.0,foe:'fixture-beast'});e.stage='outbound';e.cargo={food:3,water:2};
 s.time=137;e.at=s.time;
 inn.stock={food:5,water:5};
 const before=walkers.map(w=>({x:w.x,y:w.y}));
 tick(s);
 assert(e.tavernStop,'planned real route detours to a stocked inn at dusk');
 assert(walkers.every((w,i)=>distance(w,before[i])<1),'no teleport when booking a room');
 until(s,()=>walkers.every(w=>w.bed),'the party physically reached separate cots');
 assert(walkers.every(w=>w.inside===inn.id&&w.pack.gold==null&&w.mana>0));
 assert.equal(inn.stock.food,3);assert.equal(inn.stock.water,3);
 assert.equal((inn.stock.gold??0)+(s.people.banker.civic.bankCargo?.gold??0)+(s.buildings.bank.stock.gold-40),16);
 assert.equal(e.stage,'outbound');
 const copy=structuredClone(s),saved=copy.director.events[e.plan.id];
 copy.time=DAY+10.1;
 until(copy,()=>saved.stage!=='outbound','guests departed through the door and resumed the route',260);
 assert(!saved.tavernStop&&!Object.keys(copy.buildings.inn.tavernGuests).length);
 assert(walkers.every(w=>!copy.people[w.id].bed&&copy.people[w.id].inside!==inn.id));
 assert.equal(copy.director.journal.filter(q=>q.type==='tavern.retail').length,4,'reload does not repeat the meal');
}
{
 const {s,d,n}=tavernFixture();
 const t=d.towns.flag={id:'flag',flag:'flag',x:2.5,y:5.5,name:'Frontier',kind:'settlement',faction:'hero:2',generated:false};
 const a=s.people.a=n('a',-2.5,7.5,'store'),b=s.people.b=n('b',-2.5,7.2,'store');
 for(const w of [a,b])w.civic.tavernTryAt=0;
 until(s,()=>a.adventurer&&b.adventurer,'workers physically enlisted at the inn');
 assert(a.job&&b.job,'joining the company does not erase day jobs');
 const w=s.foes.wolf=n('wolf',8.5,8,null,{creature:'Wolf',wild:'wolf',x0:8.5,y0:8,hp:40});
 d.nextEvolution=s.time;assert(setRealmOptions(s,{expeditions:1}).ok);
 until(s,()=>Object.values(d.events).some(q=>q.plan?.origin===t.id&&q.plan.kind==='adventure'),'player town scheduled a real company expedition');
 const e=Object.values(d.events).find(q=>q.plan?.origin===t.id&&q.plan.kind==='adventure');
 assert.deepEqual(e.plan.participants,[a.id,b.id]);assert.equal(e.plan.destination.foe,w.id);
}
console.log('PASS: buildable tavern, real innkeeper stock, purchase authorization, physical 25% levy and reload, separate beds and paid meals for real travellers, enlistment and player-town expeditions.');
