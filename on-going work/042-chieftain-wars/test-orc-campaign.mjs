import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]),load=f=>import(pathToFileURL(resolve(root,f)));
const {createRealm,enableDirector,enableHostileFrontier,advanceRealm,buildingsOf}=await load('sim.mjs');
const {hash,cellKey,chunkAt,terrain,realmDayLength}=await load('world.mjs');
const goodLand=(s,x,y)=>!['river','ocean','sand','peak'].includes(terrain(s,x,y));
function setup(seed=404){
 const s=createRealm(seed,5),d=enableDirector(s,{combat:true});
 s.localDialogue=true;enableHostileFrontier(s);
 d.nextWildSurvey=d.nextPioneers=d.nextCampSeed=d.nextEvent=d.nextStrategy=1e6;
 s.players[2].offline=true;s.players[2].x=-1020;s.players[2].y=1020;
 return {s,d};
}
function unit(s,id,x,y,more={}){
 return s.foes[id]={id,x,y,x0:x,y0:y,maxHp:56,hp:56,food:100,water:100,stamina:100,mana:100,nextHit:0,guardUntil:0,
  buffs:{},pack:{wood:6,water:3,food:3,stone:3,fiber:2},quality:{},stats:{},weapon:'greatclub',tier:1,creature:'Orc forager',
  warKind:'Orc',...more};
}
function foothold(s,d,id,x,y,faction,chief=true){
 const flag=id+'-flag',store=id+'-store',home=id+'-home';
 const t=d.towns[id]={id,x,y,flag,faction,kind:'warcamp',streetPlan:2,stage:'established',orcSociety:1,warKind:'Orc',generated:true,
  started:s.time-10,roster:[],structures:[flag,store,home],count:3,leader:null,basket:{},raidAt:1e6,roadAt:1e6,trainAt:1e6,nextOutpost:1e6,roadPatrolAt:1e6};
 for(const [b,type,dx] of [[flag,'flag',0],[store,'store',2.6],[home,'tent',-2.6]])
  s.buildings[b]={id:b,type,x:x+dx,y,flag,radius:type==='flag'?1:1.35,hp:100,generated:true,stock:{food:28,water:28,wood:45,stone:45,fiber:18},qualities:{},queue:[]};
 s.claims[cellKey(...chunkAt(x,y))]=flag;
 for(let i=0;i<5;i++){
  const n=unit(s,id+i,x+.28*i,y+1.0,{chieftain:chief&&i===0,advisor:chief&&i===0,leader:chief&&i===0,
   militia:i>=2,camp:t.id,flag,campDuty:i>=2?null:'labor',orcJob:i===0&&chief?'chieftain':i===1?'scout':'forager'});
  if(n.chieftain)t.leader=n.id;t.roster.push(n.id);
 }
 return t;
}
const {planEvent}=await load('campaign.mjs');
function rivalSetup(seed=404){
 const {s,d}=setup(seed);
 d.nextEvolution=1e6; // Keep unrelated expeditions out of the controlled battle.
 const a=foothold(s,d,'red',6.5,6.5,'orc:red'),b=foothold(s,d,'ash',23.5,6.5,'orc:ash');
 for(const t of [a,b])Object.assign(t,{claimAt:1e6,nextOrcRecruit:1e6,nextGrowth:1e6,projectAt:1e6});
 const key=[a.faction,b.faction].sort().join('|');
 const p=(d.orcPacts??={})[key]={id:'test-pact',factions:[a.faction,b.faction],leaders:[a.id,b.id],chiefs:[a.leader,b.leader],
  state:'campaign',goal:2,captures:[],target:'first',sent:{},until:s.time+realmDayLength(s)*2};
 return {s,d,a,b,key,p};
}
function civilBanner(s,d,id,x,y){
 const flag=id+'-flag',faction=id+'-civil';
 const t=d.towns[id]={id,flag,x,y,name:id,faction,generated:true,kind:'village',stage:'established',roster:[],structures:[flag],streetPlan:2};
 s.buildings[flag]={id:flag,type:'flag',x,y,flag,hp:100,radius:1,generated:true,stock:{}};
 return t;
}
function raid(s,t,target,pact,atBanner=true){
 const company=t.roster.slice(2,5).map(id=>s.foes[id]);
 if(atBanner)for(const actor of company)Object.assign(actor,{x:target.x,y:target.y,x0:target.x,y0:target.y});
 const e=planEvent(s,t,'raid',company,{x:target.x,y:target.y,town:target.id,coalition:pact.id});
 assert(e);
 e.stage='resolve';e.phaseHistory.push('resolve');
 return e;
}
{
 const {s,d,a,b,key,p}=rivalSetup();
 const first=civilBanner(s,d,'first',15.5,11.5),second=civilBanner(s,d,'second',18.5,13.5);
 const outpost=foothold(s,d,'ash-subordinate',31.5,9.5,b.faction,false);
 // The first planned objective is not conquest while the column is still far from its banner.
 const early=raid(s,a,first,p,false);
 advanceRealm(s,.2,[]);
 assert.deepEqual(p.captures,[]);
 assert.equal(first.faction,'first-civil');
 for(const id of early.plan.participants)Object.assign(s.foes[id],{x:first.x,y:first.y});
 // A surviving home guard stationed away from the banner still counts.
 const guard=s.people.watch={id:'watch',x:first.x+12,y:first.y,flag:first.flag,hp:100,maxHp:100,watch:{issued:'bow'},
  weapon:'bow',stamina:100,buffs:{},pack:{},stats:{},quality:{},nextHit:1e4,settled:true};
 advanceRealm(s,3.4,[]);
 assert.deepEqual(p.captures,[],'a live home guard must be defeated even when the banner is empty');
 guard.hp=0;
 for(const id of early.plan.participants)Object.assign(s.foes[id],{x:first.x,y:first.y});
 advanceRealm(s,3.3,[]);
 assert.equal(first.faction,a.faction);
 assert.deepEqual(p.captures,[first.id]);assert.equal(p.state,'campaign');assert.equal(p.target,second.id);
 const {x:oldX,y:oldY}=s.foes[a.leader];
 raid(s,b,second,p);advanceRealm(s,3.3,[]);
 assert.equal(second.faction,b.faction);
 assert.deepEqual(p.captures,[first.id,second.id]);assert.equal(p.state,'feud');
 assert.equal(d.journal.filter(e=>e.type==='orc.coalition_capture').length,2);
 advanceRealm(s,1.2,[]);
 assert(p.challenge?.rally&&p.challenge?.parties.every((party,i)=>party.includes(p.chiefs[i])));
 const chief=s.foes[p.chiefs[0]];
 assert(Math.hypot(chief.x-oldX,chief.y-oldY)>.1&&Math.hypot(chief.x-oldX,chief.y-oldY)<5,'chief walks physically toward challenge');
 // Losing a live path cannot give either faction magical control.
 p.challenge.until=0;advanceRealm(s,.75,[]);
 assert.equal(p.state,'feud');assert.equal(b.faction,'orc:ash');
 assert.equal(d.journal.find(e=>e.type==='orc.succession'),undefined);
 const garrison=s.foes[outpost.roster[3]],armyX=garrison.x,armyY=garrison.y;
 const asset=s.buildings[outpost.structures[1]],stock=structuredClone(asset.stock);
 // This fixture puts the chiefs in melee reach and makes one one blow
 // from defeat. Their normal combat, not a timer, decides succession.
 const lose=s.foes[p.chiefs[1]];
 Object.assign(chief,{x:8.5,y:7.5,gait:0,hp:56,nextHit:0,campDuty:'orcChallenge'});
 Object.assign(lose,{x:9.6,y:7.5,hp:1,nextHit:s.time+1e3,stamina:0,campDuty:'orcChallenge'});
 for(let i=0;i<30&&d.orcPacts[key];i++)advanceRealm(s,.2,[]);
 assert(!d.orcPacts[key],'active rivalry closes when only one chief survives');
 assert.equal(lose.hp,0,'ordinary melee resolved the challenge');
 for(const t of [b,outpost,second]){
  assert.equal(t.faction,a.faction);
  assert.equal(t.overchief,chief.id);
 }
 assert.equal(garrison.camp,outpost.id,'the inherited company stays attached to its physical garrison');
 assert(Math.hypot(garrison.x-armyX,garrison.y-armyY)<8,'armies were not moved into the heir’s camp');
 assert.equal(s.buildings[asset.id],asset);assert.equal(asset.stock.food,stock.food);
 const entry=d.journal.find(e=>e.type==='orc.succession');
 assert(entry?.settlements.includes(second.id)&&entry?.armies.includes(garrison.id));
}
{
 const {s,d,a,b,key,p}=rivalSetup();
 p.state='feud';p.until=0;
 s.foes[p.chiefs[0]].hp=s.foes[p.chiefs[1]].hp=0;
 advanceRealm(s,.2,[]);
 assert(!d.orcPacts[key]);assert.notEqual(a.faction,b.faction);
 assert(!d.journal.some(e=>e.type==='orc.succession'));
}
{
 let source;
 for(let seed=0;seed<6000;seed++){
  if(hash(seed,6*251+6,23*283+6,2671)<.008){source=seed;break;}
 }
 assert.notEqual(source,undefined);
 for(const withTarget of [false,true]){
  const {s,d,p,key}=rivalSetup(source);
  // A seed that gives the very rare negotiation roll on this simulated date.
  p.state='feud';p.until=0;p.nextTruceAt=s.time-1;
  if(withTarget)civilBanner(s,d,'common',18.5,13.5);
  advanceRealm(s,.2,[]);
  assert.equal(d.orcPacts[key].state,withTarget?'campaign':'ceasefire');
  assert(d.journal.some(e=>e.type===(withTarget?'orc.coalition_renewed':'orc.feud_ceasefire')));
  if(!withTarget){
   p.until=s.time-.01;advanceRealm(s,1,[]);
   assert.equal(p.state,'feud','the ceasefire does not end rivalry');
  }
 }
}
console.log('PASS: only captured banners count; campaigns retarget, chiefs march and fight, inheritance preserves existing armies/stock, rare ceasefires and renewed pacts are supported.');
