import assert from 'node:assert/strict';
import {createRealm,enableDirector,applyRealm,advanceRealm} from './public/realms/sim.mjs';
import {planEvent,stewardData} from './public/realms/campaign.mjs';
import {distance,setRealmOptions} from './public/realms/world.mjs';

function setup(){
 const s=createRealm(123,3),d=enableDirector(s);s.localDialogue=true;
 setRealmOptions(s,{worldEvents:0,raidFrequency:0,expeditions:0,townGrowth:0,warTension:0,visitorRate:0,hazards:0});
 d.nextCampSeed=d.nextPioneers=1e9;d.lastSurvey=1e9;
 Object.assign(s.players[2],{x:3,y:5});
 return [s,d];
}
function site(s,id,x,y,player=false){
 const d=stewardData(s);
 const t=d.towns[id]={id,x,y,name:id,flag:id,kind:player?'settlement':'town',generated:!player,
  faction:player?'hero:2':id,stage:'established',structures:[],roster:[],nextGrowth:1e9};
 for(const [type,dx,dy] of [['flag',0,0],['store',0,3.5],['market',-4,3.5]]){
  const key=type==='flag'?id:id+'-'+type;
  s.buildings[key]={id:key,type,flag:id,x:x+dx,y:y+dy,radius:type==='flag'?.72:1.2,hp:100,stock:{},generated:!player,qualities:{},queue:[],...(player?{owner:2}:{})};
  t.structures.push(key);
 }
 return t;
}
function guard(s,t,i,watch=true){
 const id=t.id+'-person'+i;
 const n=s.people[id]={id,name:id,flag:t.flag,town:t.id,settled:true,hp:100,x:t.x+2,y:t.y+3+i*.2,
  pack:{},quality:{},mana:100,stamina:100,food:100,water:100,mealUntil:99999,nextHit:0,buffs:{}};
 if(watch)n.watch={post:i,issued:'quarterstaff',kind:'melee'};
 else n.job=t.id+'-market';
 t.roster.push(id);return n;
}
function run(s,pred,limit=105){
 for(let i=0;i<limit*2&&!pred();i++)advanceRealm(s,.5,[]);
 assert(pred(),'campaign did not reach expected stage');
}
{
 const [s,d]=setup(),a=site(s,'Fallowfen',-12,-7),b=site(s,'Free Ash',-20,14,true);
 const courier=guard(s,a,0,false),stock=s.buildings[a.id+'-store'].stock,other=s.buildings[b.id+'-store'].stock;
 Object.assign(stock,{wood:10,stone:2});Object.assign(other,{stone:10,wood:2});
 Object.assign(courier,{x:a.x+5,y:a.y+6});
 run(s,()=>Object.values(d.events).some(e=>e.plan.kind==='trade'),15);
 const e=Object.values(d.events).find(e=>e.plan.kind==='trade'),at={x:courier.x,y:courier.y};
 assert.equal(e.plan.destination.town,b.id);assert.equal(e.stage,'assemble');
 assert.deepEqual([stock.wood,other.wood],[10,2]);
 run(s,()=>e.finished,115);
 assert.equal(e.outcome,'goods exchanged with '+b.name);
 assert(distance(courier,at)>.35);
 // Once event duties end, the same merchant can physically withdraw for
 // an independent stall during the remainder of this tick. Count both.
 const stall=courier.civicStall?.source===a.id+'-store'?courier.civicStall.stock:{};
 assert.deepEqual([(stock.wood??0)+(stall.wood??0),(stock.stone??0)+(stall.stone??0),other.wood,other.stone],[7,5,5,7]);
 assert.deepEqual(e.phaseHistory,['assemble','load','outbound','resolve','return','unload']);
 assert(d.journal.some(j=>j.type==='trade.delivered'&&j.qty===3));
}
{
 const [s,d]=setup(),a=site(s,'Gateward',-12,-7);
 d.nextEvolution=1e9;
 const roster=[guard(s,a,0),guard(s,a,1)],depot=s.buildings[a.id+'-store'];
 Object.assign(depot.stock,{food:10,water:10});
 const foe=s.foes.skulker={id:'skulker',x:-19.8,y:-6,x0:-19.8,y0:-6,creature:'Goblin skulker',hp:3,maxHp:42,tier:1,stamina:0,pack:{},buffs:{},nextHit:1e8};
 const e=planEvent(s,a,'patrol',roster,{x:foe.x,y:foe.y,foe:foe.id});
 assert(!foe.dead);run(s,()=>e.finished,105);
 assert(foe.dead);assert(e.phaseHistory.includes('outbound'));assert(e.phaseHistory.includes('return'));
 assert(roster.every(n=>!n.event&&n.hp>0));
 assert.equal(e.outcome,'the party cleared its objective');
}
{
 const [s,d]=setup(),a=site(s,'Grey Causeway',-12,-7);
 d.nextEvolution=1e9;const roster=[guard(s,a,0),guard(s,a,1)];
 Object.assign(s.buildings[a.id+'-store'].stock,{food:10,water:10});
 const e=planEvent(s,a,'adventure',roster,{x:-16,y:-6,foe:'ogre'});
 const bg=s.foes.ogre={id:'ogre',x:-16,y:-6,x0:-16,y0:-6,creature:'Ogre',hp:100,tier:1,pack:{},buffs:{}};
 run(s,()=>e.stage==='resolve',45);
 // These two already wounded adventurers encounter a much stronger enemy at the actual destination.
 for(const n of roster){n.hp=.1;n.nextHit=1e9;n.stamina=0;}
 run(s,()=>e.finished,50);
 assert(roster.every(n=>n.hp===0));
 assert.equal(e.outcome,'the expedition did not survive');
 assert(bg.hp>0);
}
{
 const [s,d]=setup(),home=site(s,'Free Banner',-20,14,true),foreign=site(s,'Bronzewick',-12,-7);
 const leader=guard(s,foreign,0,false);leader.leader=true;foreign.leader=leader.id;
 Object.assign(s.players[2],{x:foreign.x,y:foreign.y});
 const talk=choice=>applyRealm(s,2,{action:'dialogue',banner:true,id:foreign.flag,choice});
 assert(talk('declareWar').ok);
 const war=Object.values(d.wars)[0];
 assert.equal(war.origin,home.id);assert.equal(war.target,foreign.id);
 assert.equal(war.state,'active');assert(!talk('declareWar').ok);
 assert(talk('offerTruce').ok);
 assert.equal(war.state,'truce');assert(!talk('declareWar').ok);
}
{
 const [s,d]=setup(),camp=site(s,'Old Burn',-20,14);
 camp.kind='warcamp';camp.faction='Red Briar';
 const gob=(id,x)=>({id,x,y:camp.y,hp:15,creature:'Briar goblin',camp:camp.id,flag:camp.flag,pack:{}});
 s.foes.local=gob('local',camp.x+1);s.foes.away=gob('away',camp.x+48);camp.roster=['local','away'];
 Object.assign(s.players[2],{x:camp.x,y:camp.y});s.buildings[camp.id+'-store'].stock.wood=12;
 assert(!applyRealm(s,2,{action:'captureCamp',id:camp.flag}).ok);
 s.foes.local.hp=0;
 const point={x:s.foes.away.x,y:s.foes.away.y};
 const party=planEvent(s,camp,'trade',[s.foes.away],{x:point.x+30,y:point.y,cargo:{wood:3}});
 Object.assign(party,{stage:'outbound',cargo:{wood:3}}); // The already-loaded party is away from the captured banner.

 assert(applyRealm(s,2,{action:'captureCamp',id:camp.flag}).ok);
 assert.equal(s.foes.away.hp,15);assert.equal(distance(s.foes.away,point),0);assert.equal(s.foes.away.camp,null);
 assert.equal(s.buildings[camp.id+'-store'].stock.wood,12);
 assert(party.finished);assert.deepEqual(party.cargo,{});
 const [cargo]=Object.values(s.drops).filter(b=>b.pack.wood);
 assert.equal(distance(cargo,point),0);assert.equal(cargo.pack.wood,3);
}
{
 const [s,d]=setup(),a=site(s,'Home Port',-12,-7),b=site(s,'Coal Harbour',-20,14);
 d.nextEvolution=1e9;
 const courier=guard(s,a,0,false),stock=s.buildings[a.id+'-store'].stock;
 stock.wood=11;
 const e=planEvent(s,a,'trade',[courier],{x:b.x,y:b.y,town:b.id,cargo:{wood:4}});
 run(s,()=>e.stage==='outbound'&&distance(courier,s.buildings[a.id+'-store'])>5,40);
 assert(distance(courier,b)>5);
 courier.hp=0;
 const point={x:courier.x,y:courier.y};
 // The exact position and count must survive serialization and a repeated update.
 const copy=JSON.parse(JSON.stringify(s));
 advanceRealm(copy,1,[]);advanceRealm(copy,1,[]);
 const piles=Object.values(copy.drops).filter(b=>b.pack.wood);
 assert.equal(piles.length,1);assert.equal(distance(piles[0],point),0);assert.equal(piles[0].pack.wood,4);
 assert.equal(copy.buildings[a.id+'-store'].stock.wood,7);
 assert(!copy.buildings[b.id+'-store'].stock.wood);
 assert(copy.director.events[e.plan.id].finished);

}
console.log('PASS: trade walks both ways with conserved cargo, patrols clear real combat, failed parties do not respawn, player war and truce work, away raiders survive captures, and abandoned cargo stays where it was carried.');
