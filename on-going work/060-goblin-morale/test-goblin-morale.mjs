import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=name=>import(pathToFileURL(resolve(process.argv[2]??'realms',name+'.mjs')));
const {createRealm,advanceRealm,enableDirector,enableHostileFrontier}=await load('sim');
const {rivalWildWarbands,WAR_KIN,advanceWildWarbands}=await load('wildlife');
const {setRealmOptions,cellKey,distance}=await load('world');
function arena(seed=91822){
 const s=createRealm(seed,5),d=enableDirector(s,{combat:true});
 s.localDialogue=true;enableHostileFrontier(s);
 d.nextWildSurvey=d.nextPioneers=d.nextCampSeed=d.nextEvent=d.nextStrategy=d.nextEvolution=d.nextOrcFounding=1e6;
 setRealmOptions(s,{hunger:0,thirst:0,hazards:0,worldEvents:0});
 for(const p of Object.values(s.players))p.offline=true;
 for(let y=-25;y<25;y++)for(let x=-25;x<29;x++)s.nodes[cellKey(x,y)]={kind:'clear'};
 s.hostileBands={};s.foes={};
 return s;
}
function crew(s,id,kin,rows){
 const b=s.hostileBands[id]={id,kind:kin.toLowerCase(),members:[],x:rows[0][1],y:rows[0][2],turn:0,moveAt:1e6};
 for(const [k,x,y,details] of rows){
  const hp=WAR_KIN[kin].hp;
  const n=s.foes[k]={id:k,x,y,x0:x,y0:y,creature:kin+' warrior',warKind:kin,bandId:id,packSite:'old-den:'+id,
   hp,maxHp:hp,tier:1,dead:false,pack:{},stats:{},buffs:{},quality:{},food:100,water:100,stamina:100,mana:100,nextHit:0,...details};
  if(n.chieftain){b.leader=k;n.advisor=true;n.creature='Orc chieftain';}
  b.members.push(k);
 }
 return b;
}
function markFight(s,a,b){
 a.clash={other:b.id,started:s.time,initial:a.members.length,x:b.x,y:b.y};
 b.clash={other:a.id,started:s.time,initial:b.members.length,x:a.x,y:a.y};
}
function readyRealStrike(s,a,b,damage=100){
 const from=s.foes[a],to=s.foes[b],dist=distance(from,to);
 from.combat={w:{line:'melee',damage,range:1.23,stat:'strength'},dir:{x:(to.x-from.x)/dist,y:(to.y-from.y)/dist},
  k:'enemy',mult:1,hitAt:s.time+.06,impact:s.time+.04,contactEnd:s.time+.09};
}
const goblins=()=>Array.from({length:6},(_,i)=>['g'+i,1.44,.5+i*2]);
function moraleTrial(chieftainX){
 const s=arena(),orcs=crew(s,'O','Orc',[
  ['chief',chieftainX,9,{chieftain:true}],['guard',.5,.5],['guard2',.5,2.5]]);
 const rivals=crew(s,'G','Goblin',goblins());
 for(const n of Object.values(s.foes))n.nextHit=1e6;
 markFight(s,orcs,rivals);
 readyRealStrike(s,'guard','g0');
 advanceRealm(s,.065,[]);
 assert(s.foes.g0.dead,'one Goblin actually fell to a rival swing');
 assert.equal(rivals.clash.goblinLosses,1);
 s.director.wildBandAuditAt=0;
 advanceWildWarbands(s,()=>Object.values(s.foes));
 assert(!rivals.mergedInto,'one loss is not enough to trigger early surrender');
 const saved=JSON.parse(JSON.stringify(s)),r=saved.hostileBands.G;
 readyRealStrike(saved,'guard2','g1');
 advanceRealm(saved,.065,[]);
 assert(saved.foes.g1.dead,'second Goblin actually fell to a different member of the opposing warband');
 assert.equal(r.clash.goblinLosses,2,'casualties persist through a save and reload');
 saved.director.wildBandAuditAt=0;
 const positions=goblins().slice(2).map(([id])=>[id,saved.foes[id].x,saved.foes[id].y]);
 advanceWildWarbands(saved,()=>Object.values(saved.foes));
 return {saved,r,positions};
}
{
 const {saved,r,positions}=moraleTrial(-1);
 assert.equal(r.mergedInto,'O','four surviving Goblins yield to a three-member Orc party');
 for(const [id,x,y] of positions){
  const n=saved.foes[id];
  assert.equal(n.bandId,'O');assert.equal(n.packSite,'old-den:G');
  assert.equal(n.x,x);assert.equal(n.y,y);
  assert(!rivalWildWarbands(saved,n,saved.foes.chief));
 }
 assert.equal(saved.foes.g0.bandId,'G');assert.equal(saved.foes.g1.bandId,'G');
 assert.equal(saved.hostileBands.O.members.length,7);
}
{
 const {r}=moraleTrial(-18);
 assert(!r.mergedInto,'a distant chief cannot trigger early surrender');
}
{
 const s=arena(),orcs=crew(s,'O','Orc',[['chief',-.5,2,{chieftain:true}],['guard',.5,.5]]);
 const rivals=crew(s,'G','Goblin',goblins());
 markFight(s,orcs,rivals);
 for(const id of ['g0','g1']){s.foes[id].hp=0;s.foes[id].dead=true;}
 advanceWildWarbands(s,()=>Object.values(s.foes));
 assert(!rivals.mergedInto,'non-combat deaths do not trigger the two-loss surrender rule');
}
console.log('PASS: actual clash losses, persistence, early surrender while still outnumbering Orcs, no teleporting, distance gate and no surrender due to unrelated deaths.');
