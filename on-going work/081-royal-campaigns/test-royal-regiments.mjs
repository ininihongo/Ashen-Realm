import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const base=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../docs/realms/',import.meta.url);
const {createRealm,enableDirector,enableRoyalRealms,applyRealm,advanceRealm}=await import(new URL('sim.mjs',base));
const {assignRoyalRegiment,advanceRoyalRegiments,retaskRoyalRegiment,royalRegimentMemberBusy,royalRegimentReady,
 prepareRoyalRegiment,recallRoyalRegiment,royalEscortDelaysTrade,royalRegimentRoster}=await import(new URL('royal-regiments.mjs',base));

const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function person(id,x,y,other={}){return {id,name:id,x,y,flag:'flag',hp:100,settled:true,unit:{kind:'melee'},weapon:'sword',...other};}
function build(id,type,x,y,extra={}){return {id,type,x,y,flag:'flag',hp:100,stock:{},...extra};}
function make(){
 const k={id:'p2',role:2,hp:100,x:0,y:0},people={
  cap:person('cap',-7,-6,{militaryRank:'captain'}),
  wing:person('wing',-8,-5),
  guard1:person('guard1',0,3,{unit:null,weapon:null,watch:{issued:'quarterstaff',post:1}}),
  guard2:person('guard2',0,5,{unit:null,weapon:null,watch:{issued:'bow',post:2}}),
  person:person('person',-5,-3,{unit:null,weapon:null})
 };
 return {localDialogue:true,time:20,seed:685,crowns:{'hero:2':{king:'p2',town:'town'}},players:{2:k},people,
  buildings:{flag:build('flag','flag',0,0,{owner:2}),depot:build('depot','store',-1,0,{stock:{food:18,water:18,wood:12,fiber:9}})},
  foes:{},director:{serial:0,towns:{town:{id:'town',flag:'flag',faction:'hero:2'}},events:{},journal:[],wars:{}},markets:{},formations:{}};
}
const h={
 isCaptain:(_s,n)=>n?.militaryRank==='captain',
 buildingsOf:(s,type,flag)=>Object.values(s.buildings).filter(b=>b.type===type&&b.flag===flag&&b.hp>0),
 atBuilding:b=>({x:b.x,y:b.y+1}),
 walk(s,n,p,dt,pace){
  const d=gap(n,p);if(d<1e-6)return true;
  const m=Math.min(d,dt*pace);
  n.x+=(p.x-n.x)*m/d;n.y+=(p.y-n.y)*m/d;
  assert(m<=dt*4+.00001,'all travel is bounded by walk speed');
  return d-m<.12;
 },
 blocked:()=>false,
 sameRealmLand:()=>true,
 isEnemyOf:(_s,_n,o)=>o.creature,
 campSiteAllowed:()=>true,
 engage(s,roster,[foe],point,dt){
  for(const n of roster){
   if(gap(foe,n)>1.5)h.walk(s,n,foe,dt,3.3);
   else {foe.hp=Math.max(0,foe.hp-8*dt);foe.received=(foe.received??0)+1;}
  }
 },
 freeAt:(_s,b,k)=>Math.max(0,(b.stock[k]??0)-(b.reserved?.[k]??0)),
 campChanged:s=>s.changes=(s.changes??0)+1,
 depositDrop(s,n,pack,flag){(s.dropped??=[]).push({x:n.x,y:n.y,pack:{...pack},flag});},
 noteWorld(s,kind,data){s.director.journal.push({kind,t:s.time,...JSON.parse(JSON.stringify(data))});},
};
function step(s,seconds,after=()=>{}){
 for(let t=0;t<seconds-1e-8;t+=.25){s.time+=.25;advanceRoyalRegiments(s,.25,h);after(s);}
}
function assign(s){
 const out=assignRoyalRegiment(s,s.players[2],'flag','cap',undefined,h);assert(out.ok,out.message);
 const r=s.director.royalRegiments[out.id];
 assert.deepEqual(r.members,['cap','wing']);
 r.hold=true;
 return r;
}
{
 const s=make(),king=s.players[2];
 assert(!assignRoyalRegiment(s,{...king,id:'p3',role:3},'flag','cap',undefined,h).ok);
 assert(!assignRoyalRegiment(s,king,'flag','wing',undefined,h).ok);
 assert(!assignRoyalRegiment(s,king,'flag','cap',['guard1','wing'],h).ok);
 assert(!assignRoyalRegiment(s,king,'flag','cap',['person'],h).ok);
 const r=assign(s),before={x:s.people.cap.x,y:s.people.cap.y},o=s.foes.threat=person('threat',13,2,{creature:'goblin',hp:14,flag:null});
 s.buildings.depot.reserved={food:17};const short=retaskRoyalRegiment(s,king,r.id,'hunt',h);assert(!short.ok&&/ration|food/i.test(short.message));
 delete s.buildings.depot.reserved;
 assert(retaskRoyalRegiment(s,king,r.id,'hunt',h).ok);
 assert(royalRegimentMemberBusy(s,s.people.cap)&&!royalRegimentMemberBusy(s,s.people.guard1));
 step(s,1);
 assert(gap(s.people.cap,before)<3.5&&gap(s.people.cap,before)>1&&o.hp===14&&s.buildings.depot.stock.food===18);
 step(s,6);
 const copy=JSON.parse(JSON.stringify(s));
 step(s,32);step(copy,32);
 assert.deepEqual(s,copy,'save during an expedition preserves physical travel, results and cargo');
 assert.equal(o.hp,0);assert(o.received>0);
 assert.match(r.last.outcome,/clear the threat/);
 assert(!royalRegimentMemberBusy(s,s.people.cap));
 assert(gap(s.people.cap,h.atBuilding(s.buildings.depot))<2);
 assert(s.buildings.depot.stock.food<18&&s.buildings.depot.stock.food>=16);
}
{
 const s=make(),r=assign(s),p=s.players[2];
 assert(retaskRoyalRegiment(s,p,r.id,'camp',h).ok);
 assert(!Object.values(s.buildings).some(b=>b.fieldCamp));
 step(s,2);
 assert(!Object.values(s.buildings).some(b=>b.fieldCamp));
 assert(s.buildings.depot.stock.wood===12,'supplies remain in storage until mustered');
 step(s,19);
 const tent=Object.values(s.buildings).find(b=>b.fieldCamp);
 assert(tent&&tent.hp>0&&gap(tent,s.buildings.flag)>=5);
 assert(s.buildings.depot.stock.wood===8&&s.buildings.depot.stock.fiber===6);
 assert(gap(s.people.cap,tent)<4&&gap(s.people.wing,tent)<4);
 const q={id:'royal:campaign:test',crown:'hero:2',kind:'campaign'};
 assert(!prepareRoyalRegiment(s,r,q,h).ok);
 assert.equal(r.mission.stage,'breakCamp');
 step(s,20);
 assert(!s.buildings[tent.id]&&!r.mission);
 assert(s.buildings.depot.stock.wood===10&&s.buildings.depot.stock.fiber===7,'field supplies are loaded, spent, and salvage physically returned');
 assert(prepareRoyalRegiment(s,r,q,h).ok);step(s,2);
 assert(royalRegimentReady(s,r,q.id));
 assert(royalRegimentRoster(s,r).map(n=>n.id).join()==='cap,wing');
 const old={x:s.people.cap.x,y:s.people.cap.y};
 step(s,4);
 assert(gap(s.people.cap,old)===0,'campaign executor, not idle peacetime logic, owns an assembled contracted regiment');
 assert(recallRoyalRegiment(s,r,q.id,'Campaign stood down.'));
 step(s,15);
 assert.equal(r.last.outcome,'Campaign stood down.');
}
{
 const s=make(),r=assign(s),p=s.players[2];
 const cart=s.people.cart=person('cart',0,8,{weapon:null,unit:null});
 s.buildings.market=build('market','market',0,8);
 const m=s.markets.market={flag:'flag',phase:'outbound',runner:cart.id};
 assert(retaskRoyalRegiment(s,p,r.id,'escort',h).ok);
 const testThreat=s.foes.bandit=person('bandit',4,8,{creature:'bandit',hp:8,flag:null});
 let held=false,progressed=false;
 step(s,35,()=>{
  if(royalEscortDelaysTrade(s,m)){held=true;return;}
  const outbound=m.phase==='outbound';
  if(outbound||m.phase==='returning'){
   cart.x+=.25*(outbound?1:-1);
   if(cart.x>=16){m.phase='returning';progressed=true;}
   else if(!outbound&&cart.x<=0)m.phase='done';
  }
 });
 assert(held&&progressed&&testThreat.hp===0);
 step(s,32,()=>{
  if(m.phase==='returning'&&!royalEscortDelaysTrade(s,m)){cart.x-=.25;if(cart.x<=0)m.phase='done';}
 });
 assert.equal(r.last.kind,'escort');assert.match(r.last.outcome,/escorted through its return/);
 assert(!m.royalEscort&&!royalEscortDelaysTrade(s,m));
 assert(s.director.journal.some(e=>e.kind==='royal.escort_joined'));
}
{
 const s=make(),r=assign(s),p=s.players[2];
 s.foes.threat=person('threat',24,2,{creature:'goblin',hp:200,flag:null});
 assert(retaskRoyalRegiment(s,p,r.id,'hunt',h).ok);step(s,9);
 const wing=s.people.wing,home=h.atBuilding(s.buildings.depot),previous=gap(wing,home);
 assert(previous>5&&r.mission.supplies.food>0);
 s.people.cap.hp=0;
 step(s,.25);
 assert(r.mission.stage==='return'&&s.director.royalRegiments[r.id]===r&&wing.royalRegiment===r.id);
 assert(gap(wing,home)>previous-1,'the survivor cannot teleport home to discharge');
 step(s,18);
 assert(!s.director.royalRegiments[r.id]&&!wing.royalRegiment&&!wing.royalDeployment);
 assert(gap(wing,home)<1.8&&s.buildings.depot.stock.food>=17);
 assert(r.last.casualties===1&&s.director.journal.some(j=>j.kind==='royal.regiment_disbanded'));
}
{
 const s=make(),r=assign(s);
 s.people.cap.hp=0;step(s,.25);
 assert(!s.director.royalRegiments[r.id]&&!s.people.wing.royalRegiment);
}
{
 // Exercise the live action and real path/terrain hooks, not only mocked
 // pathing: commissioning and automatic protection both use the game sim.
 const s=createRealm(789,3);enableDirector(s);enableRoyalRealms(s);s.localDialogue=true;s.time=40;
 const p=s.players[2];p.x=0;p.y=0;
 const b=(id,type,x,y,more={})=>({id,type,x,y,hp:100,radius:1,flag:'fort',queue:[],stock:{},qualities:{},...more});
 s.buildings.fort=b('fort','flag',0,-3,{owner:2,nextVisitor:9999});
 s.buildings.depot=b('depot','store',-4,-2,{stock:{food:15,water:15,fiber:12,wood:12}});
 s.buildings.hall=b('hall','barracks',-4,2);
 s.director.towns.fort={id:'fort',flag:'fort',name:'Fort',kind:'settlement',faction:'hero:2',generated:false,x:0,y:-3,roster:['cap','unit'],structures:['fort','depot','hall']};
 const n=(id,x,y,more)=>({id,name:id,x,y,hp:100,maxHp:100,mana:50,stamina:100,role:null,weapon:'quarterstaff',armor:'leathers',unit:{kind:'melee',base:'hall'},pack:{},quality:{},stats:{},buffs:{},settled:true,flag:'fort',town:'fort',mealUntil:9999,...more});
 s.people.cap=n('cap',1.5,0,{militaryRank:'captain',civicRank:{version:1,xp:765}});
 s.people.unit=n('unit',0,1.5,{});
 const order=applyRealm(s,2,{action:'commissionRegiment',id:'cap'});assert(order.ok,order.message);
 advanceRealm(s,5,[]);
 const r=s.director.royalRegiments[order.id];
 assert(r?.mission?.kind==='camp'&&!r.mission.camp);
 advanceRealm(s,11,[]);
 const camp=s.buildings[r.mission.camp];
 assert(camp?.fieldCamp&&camp.hp>0&&gap(camp,s.people.cap)<4);
 assert(s.buildings.depot.stock.wood===8&&s.buildings.depot.stock.fiber===9);
}
console.log('PASS: royal authorization, retain home watch, actual hunt combat, guarded shelter built and packed after supply runs, save/reload, physical company muster/recall, and caravan escort outward and home.');
