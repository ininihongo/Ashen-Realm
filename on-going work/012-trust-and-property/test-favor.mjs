import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const moduleDir=process.argv[2]?pathToFileURL(process.argv[2].replace(/\/?$/,'/')):new URL('./docs/realms/',import.meta.url);
const {createRealm,enableDirector,applyRealm,realmGuest,residentFavor,residentGiftReadyAt,residentPartyReadiness}=await import(new URL('sim.mjs',moduleDir));
const test=()=>{ 
 const s=createRealm(1757,3),d=enableDirector(s);
 s.localDialogue=true;
 const p=s.players[2],g=realmGuest(s,3),n={id:'n_fixture',name:'Rowan',hp:100,x:p.x+.5,y:p.y,inside:null,settled:true,pack:{},quality:{},flag:'f_fixture',persona:{trade:'food'}};
 g.x=p.x;g.y=p.y;s.players[3]=g;
 s.people[n.id]=n;
 s.buildings[n.flag]={id:n.flag,type:'flag',hp:100,x:0,y:0,flag:n.flag,stock:{}};
 return {s,p,g,n,d,act:(a,r=2)=>applyRealm(s,r,a),gift:(item='food',r=2)=>applyRealm(s,r,{action:'dialogue',id:n.id,choice:'gift',item}),party:(r=2)=>applyRealm(s,r,{action:'party',id:n.id})};
};
{
 const {s,p,g,n,act,gift,party}=test();
 assert.equal(party().ok,false);
 assert.match(party().message,/0\/30/);
 const food=p.pack.food;
 assert.equal(gift().ok,true);assert.equal(p.pack.food,food-1);assert.equal(n.householdGoods.food,1);
 assert.equal(residentFavor(p,n),18);assert.equal(residentFavor(g,n),0);
 assert.equal(gift('wood').ok,false);assert.equal(n.householdGoods.wood,undefined);
 assert.equal(gift('gold',3).ok,true);assert.equal(n.civic.purse.gold,1);assert.equal(residentFavor(g,n),12);
 s.time=residentGiftReadyAt(p,n);assert.equal(gift('fiber').ok,true);assert.equal(residentFavor(p,n),30);
 assert.equal(residentFavor(JSON.parse(JSON.stringify(p)),n),30);
 assert.equal(residentGiftReadyAt(JSON.parse(JSON.stringify(p)),n),residentGiftReadyAt(p,n));
 n.talking={until:99999,role:2};assert.equal(party().ok,true);assert.equal(n.party,2);assert.equal(n.talking,undefined);
 assert.equal(party(3).ok,false);
 assert.equal(party().ok,true);assert.equal(n.party,null);
 assert.equal(n.householdGoods.food,1);assert.equal(n.civic.purse.gold,1);
}
{
 const {s,p,n,act,gift,party}=test();
 assert.equal(gift('constructor').ok,false);assert.equal(gift('crystal').ok,false);
 p.pack.food=0;assert.equal(gift().ok,false);assert.equal(residentFavor(p,n),0);
 p.pack.food=5;p.x=99;assert.equal(gift().ok,false);
 p.x=n.x;p.inside='same';p.houseHeight=1;n.inside='same';n.houseHeight=2;assert.equal(gift().ok,false);assert.equal(party().ok,false);
 p.houseHeight=2;
 const q=p.quests['npc:'+n.id]={id:'npc:'+n.id,person:n.id,state:'active',kind:'supplies',item:'wood',qty:4};
 const wood=p.pack.wood;
 const endQuest=()=>act({action:'npcQuest',id:q.id,choice:'finish'});
 assert.match(endQuest().message,/\+30/);assert.equal(residentFavor(p,n),30);
 assert.equal(endQuest().ok,false);assert.equal(p.pack.wood,wood-4);assert.equal(n.pack.wood,4);
 assert.equal(Object.values(s.director.journal).filter(q=>q.type==='resident.favor'&&q.source==='quest').length,1);
}
{
 const {s,p,n,gift,party}=test();
 n.job='lumber';s.buildings.lumber={id:'lumber',type:'lumber',hp:100,flag:n.flag};
 for(let i=0;i<3;i++){assert.equal(gift().ok,true);s.time=residentGiftReadyAt(p,n);}
 assert.equal(residentFavor(p,n),54);assert.match(party().message,/54\/65/);
 assert.equal(gift().ok,true);
 n.leader=true;assert.equal(party().ok,false);n.leader=false;
 n.watch={};assert.equal(party().ok,false);delete n.watch;
 n.civic={purse:{gold:5},bankCargo:{gold:10}};assert.equal(party().ok,false);delete n.civic.bankCargo;
 n.royalFavor={};n.civicStall={stock:{food:30}};assert.equal(party().ok,false);delete n.civicStall;
 s.markets.a={phase:'outbound',runner:n.id,errands:{}};assert.equal(party().ok,false);s.markets.a.phase='done';
 s.roadJobs.a={phase:'material',haul:{courier:n.id,bag:{wood:7}}};assert.equal(party().ok,false);
 assert.equal(s.roadJobs.a.haul.bag.wood,7);delete s.roadJobs.a;
 n.pack={wood:4};n.task={kind:'return'};n.customJob='planter';
 assert.equal(residentPartyReadiness(s,p,n).ok,true);
 assert.match(party().message,/left their job/);assert.equal(n.party,2);
 assert.equal(n.job,null);assert.equal(n.customJob,null);assert.equal(n.task,null);
 assert.deepEqual(n.pack,{});assert.equal(Object.values(s.drops)[0].pack.wood,4);
 assert.equal(Object.values(s.drops)[0].flag,n.flag);assert.equal(n.civic.purse.gold,5);
 assert.equal(n.householdGoods.food,4);
}
console.log('favor QA passed: persistence, two-player isolation, gift validation/cooldown, quest replay, job thresholds/critical holds, stock conservation, and companion dismissal.');
