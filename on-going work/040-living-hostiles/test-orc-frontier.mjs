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
{
 const {s,d}=setup();
 for(const row of [0,1,2,3]){
  const n=unit(s,'roving'+row,8.5+row*.56,5.5,{bandId:'roving',chieftain:row===0,advisor:row===0});
  n.pack={wood:8,food:3,water:3,fiber:6,stone:3}; 
 }
 for(let row=0;row<8;row++){
  const n=unit(s,'rovingGoblin'+row,8.0+(row%4)*.56,6.3+Math.floor(row/4)*.65,
   {warKind:'Goblin',creature:'Goblin forager',weapon:'axe',bandId:'roving',bandJob:'forager'});
  n.pack={wood:8,food:3,water:3,fiber:6,stone:3};
 }
 s.hostileBands={roving:{id:'roving',kind:'orc',x:8.5,y:5.5,moveAt:1e6,turn:0,members:Object.keys(s.foes)}};
 const coords=Object.fromEntries(Object.values(s.foes).map(n=>[n.id,[n.x,n.y]]));
 advanceRealm(s,.2,[]);
 const t=Object.values(d.towns)[0];
 assert(t?.warKind==='Orc'&&t.leader==='roving0'&&!t.flag,'an existing chief and company plan a neutral camp without spawning a flag');
 assert.equal(s.hostileBands.roving.founding.town,t.id);
 assert(!s.hostileBands.roving.settled);
 assert.equal(Object.keys(s.foes).length,12,'no reinforcements invented');
 for(const n of Object.values(s.foes))assert.deepEqual([n.x,n.y],coords[n.id]);
 assert.equal(Object.keys(s.buildings).length,0);
 for(let i=0;i<85&&!t.flag;i++)advanceRealm(s,1,[]);
 assert.equal(s.hostileBands.roving.settled,t.id);
 assert(t.flag,'the band reached and built the banner in the world');
 assert(t.roster.every(id=>s.foes[id].flag===t.flag),'founders attach to the physical new banner');
 assert(d.journal.some(e=>e.type==='orc.founders_departed'));
 assert(d.journal.some(e=>e.type==='goblin.camp_founded'));
 for(let i=0;i<210;i++)advanceRealm(s,1,[]);
 const facilities=buildingsOf(s,null,t.flag).map(b=>b.type);
 assert(facilities.includes('store')&&facilities.includes('tent'),'founders later physically build store and shelter');
 assert(facilities.includes('gatherer')||facilities.includes('lumber'),'camp advances by adding a production structure');
}
{
 const {s,d}=setup(520);
 const t=foothold(s,d,'home',8.5,8.5,'orc:home');
 const wander=unit(s,'stray',22.5,8.5);
 const before=[wander.x,wander.y],anchor=cellKey(...chunkAt(t.x,t.y));
 advanceRealm(s,.2,[]);
 assert.equal(wander.camp,t.id,'nearby stray commits to a real hold');
 assert(wander.arriving,'must walk to banner before joining work');
 assert.notDeepEqual(t.claiming?.key,anchor);
 assert.deepEqual([wander.x,wander.y],before,'offer does not teleport the new member');
 assert.equal(Object.keys(s.claims).length,1,'only the initial claim exists until the chief travels');
 for(let i=0;i<46&&(!d.journal.some(e=>e.type==='orc.territory_claimed')||wander.arriving);i++)advanceRealm(s,1,[]);
 assert(!wander.arriving,'stray reached the banner');
 const claimed=d.journal.find(e=>e.type==='orc.territory_claimed');
 assert(claimed&&s.claims[claimed.chunk]===t.flag,'chief must walk and work a neutral frontier claim');
 for(const id of t.roster)s.foes[id].hp=0;
 advanceRealm(s,1,[]);
 assert.equal(t.stage,'cleared');
 assert.equal(s.claims[claimed.chunk],undefined,'remote influence dissolves without defenders');
 assert.equal(s.claims[anchor],t.flag,'core loot and flag remain capturable');
 assert(s.buildings[t.flag].hp>0);
}
{
 const {s,d}=setup(520);
 const t=foothold(s,d,'home',8.5,8.5,'orc:home');
 const scout=s.foes.home1;
 const far=unit(s,'far',56.5,8.5),before=[scout.x,scout.y];
 advanceRealm(s,.2,[]);
 assert(t.recruiting?.worker===scout.id&&t.recruiting?.stray===far.id);
 assert(!far.camp,'the scout must approach before making an offer');
 assert(d.journal.some(e=>e.type==='orc.recruiter_departed'));
 for(let i=0;i<60&&!d.journal.some(e=>e.recruit===far.id);i++)advanceRealm(s,1,[]);
 assert(Math.hypot(scout.x-before[0],scout.y-before[1])>=12,'recruiter actually travels');
 const decision=d.journal.find(e=>e.recruit===far.id);
 assert(['orc.recruit_agreed','orc.recruit_declined'].includes(decision?.type),'contact leads to a seeded recruitment decision');
 if(decision.type==='orc.recruit_agreed')assert(far.camp===t.id);
}
{
 // Find a known rare oath roll without rerolling a live campaign or adding units.
 const epoch=0,a={x:8.5,y:12.5},b={x:38.5,y:13.5},dest={x:23.5,y:-12.5};
 const lhs=Math.floor(a.x)*251+Math.floor(b.y),rhs=Math.floor(b.x)*283+Math.floor(a.y);
 let seed=1;
 for(;seed<8000;seed++){
  if(hash(seed,lhs,rhs,1752+epoch)>.012)continue;
  const {s}=setup(seed);
  if([a,b,dest].every(({x,y})=>goodLand(s,x,y)))break;
 }
 assert(seed<8000);
 const {s,d}=setup(seed),ra=foothold(s,d,'fir',a.x,a.y,'orc:fir'),rb=foothold(s,d,'cedar',b.x,b.y,'orc:cedar');
 const id='civil',flag='civil-flag';
 d.towns[id]={id,flag,...dest,name:'Common target',faction:'civil',type:'town',roster:[],structures:[flag],streetPlan:2};
 s.buildings[flag]={id:flag,type:'flag',...dest,flag,hp:100,radius:1,generated:true,stock:{}};
 s.claims[cellKey(...chunkAt(dest.x,dest.y))]=flag;
 assert.equal(Math.floor(s.time/(realmDayLength(s)*2)),epoch);
 advanceRealm(s,.2,[]);
 const pact=Object.values(d.orcPacts??{})[0];
 assert(pact,'both live chiefs agreed to the rare joint raid');
 assert.deepEqual(pact.factions,[ra.faction,rb.faction]);
 assert.equal(pact.target,id);
 advanceRealm(s,13,[]);
 const columns=Object.values(d.events).filter(e=>e.plan.coalition===pact.id);
 assert.equal(columns.length,2,'each ready settlement mobilizes a real column');
 const participants=columns.flatMap(e=>e.plan.participants);
 assert.equal(new Set(participants).size,participants.length);
 assert(participants.every(k=>s.foes[k].militia&&s.foes[k].chieftain===false));
 assert(columns.every(e=>e.plan.destination.town===id&&e.plan.cargo.food>=2&&e.plan.cargo.water>=2));
}
console.log('PASS: real Orc founding and banner building, physical recruitment/neutral claim, abandoned claims, rare two-leader coalition and two provisioned columns.');
