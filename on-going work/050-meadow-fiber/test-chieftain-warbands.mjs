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
{
 const s=arena(),a=crew(s,'Orcs','Orc',[['chief',-3.5,.5,{chieftain:true}],['guard',-3.5,1.6]]),b=crew(s,'Goblins','Goblin',[['gob1',9.5,.5],['gob2',9.5,1.55]]);
 const start=distance(s.foes.chief,s.foes.gob1);
 assert(!rivalWildWarbands(s,s.foes.chief,s.foes.gob1));
 advanceRealm(s,.4,[]);
 assert.equal(a.clash.other,b.id);
 assert.equal(b.clash.other,a.id);
 assert(rivalWildWarbands(s,s.foes.chief,s.foes.gob1));
 const saved=structuredClone(s);
 assert(rivalWildWarbands(saved,saved.foes.chief,saved.foes.gob1));
 assert(distance(s.foes.chief,s.foes.gob1)<start-.02,'a distant band walks toward the challenge');
 assert(distance(s.foes.chief,s.foes.gob1)>start-3,'opening a challenge cannot teleport either band');
}
{
 const s=arena(),a=crew(s,'Orcs','Orc',Array.from({length:5},(_,i)=>['o'+i,-.30,.5+i*.75,{chieftain:i===0}]));
 const b=crew(s,'Goblins','Goblin',Array.from({length:4},(_,i)=>['g'+i,1.2,.5+i*.84,{hp:i===3?29:10}]));
 const ids=Object.keys(s.foes),den=s.foes.g3.packSite;
 let hit=false;
 for(let i=0;i<190&&!b.mergedInto;i++){
  advanceRealm(s,.15,[]);
  hit||=s.fx.some(q=>q.k==='melee');
 }
 assert(hit,'the contest uses real melee hits');
 assert.equal(b.mergedInto,a.id,'the surviving weakened side permanently submitted');
 const survivors=b.members.map(k=>s.foes[k]).filter(n=>n.hp>0);
 assert(survivors.length>0&&survivors.length<4);
 assert(survivors.every(n=>n.bandId===a.id&&n.packSite===den),'original actors and den identities survive');
 assert.equal(Object.keys(s.foes).length,ids.length,'no actor was created or removed');
 assert.equal(a.members.length,new Set(a.members).size);
 assert(!a.clash&&!b.clash);
}
{
 const s=arena(),ours=crew(s,'A','Orc',[['killer',.5,.5],['ownchief',-.5,4.5,{chieftain:true}]]);
 const rival=crew(s,'B','Orc',[['chief',1.44,.5,{chieftain:true}],['oldfolk',5.5,.5]]);
 markFight(s,ours,rival);
 readyRealStrike(s,'killer','chief');
 const to=s.foes.killer;s.foes.killer.nextHit=s.time+4;
 advanceRealm(s,.065,[]);
 assert(s.foes.chief.dead,'a committed strike really killed the chief');
 assert.equal(rival.leader,to.id);assert.equal(to.bandId,rival.id);
 assert(to.chieftain&&to.advisor);
 assert.equal(s.foes.oldfolk.bandId,rival.id);
 assert.equal(ours.leader,'ownchief');assert(s.foes.ownchief.chieftain);
 assert(!ours.members.includes(to.id),'the killer does not serve two parties');
 assert(!rivalWildWarbands(s,to,s.foes.ownchief),'no immediate endless retaliation after succession');
}
{
 const s=arena(),ours=crew(s,'A','Orc',[['killer',.5,.5,{chieftain:true}],['ourfolk',-2.5,.5]]);
 const rival=crew(s,'B','Orc',[['chief',1.44,.5,{chieftain:true}],['oldfolk',5.5,.5]]);
 markFight(s,ours,rival);readyRealStrike(s,'killer','chief');
 advanceRealm(s,.065,[]);
 assert(s.foes.chief.dead);
 assert.equal(rival.mergedInto,ours.id,'an existing chief also takes over the slain chief’s followers');
 assert.deepEqual(ours.members,['killer','ourfolk','oldfolk']);
 assert.equal(s.foes.oldfolk.bandId,ours.id);
 assert.equal(ours.leader,'killer');
}
{
 const s=arena(),ours=crew(s,'A','Orc',[['chief',.5,.5,{chieftain:true}],['ourfolk',-2.5,.5]]);
 const rival=crew(s,'B','Orc',[['wanderer',9,.5],['oldfolk',9,1.5]]);
 advanceRealm(s,.15,[]);
 assert.equal(ours.clash?.other,rival.id,'even chief-less Orcs confront a different chief');
 assert.equal(rival.clash?.other,ours.id);
}
function goblinTrial(seed,onlyChief=false){
 const s=arena(seed);
 const g=crew(s,'G','Goblin',[['killer',.5,.5]]);
 const rows=[['chief',1.44,.5,{chieftain:true}]];
 if(!onlyChief)rows.push(['orcA',4.5,.5],['orcB',4.5,1.5],['orcC',4.5,2.5],['corpse',4.5,3.5,{hp:0,dead:true}]);
 const b=crew(s,'O','Orc',rows);
 markFight(s,g,b);readyRealStrike(s,'killer','chief');
 s.foes.killer.nextHit=s.time+4;
 advanceRealm(s,.065,[]);
 assert(s.foes.chief.dead);assert(!s.foes.killer.chieftain,'Goblin killers cannot inherit an Orc chieftainship');
 if(onlyChief)assert.equal(b.leader,undefined,'extinct Orc leadership does not conjure a leader');
 else{
  assert(['orcA','orcB','orcC'].includes(b.leader));
  assert(s.foes[b.leader].hp>0&&s.foes[b.leader].chieftain&&s.foes[b.leader].advisor);
 }
 return b.leader;
}
const samples=new Set(Array.from({length:12},(_,i)=>goblinTrial(91822+i)));
assert(samples.size>1,'seeded selection is not just the first eligible Orc');
assert.equal(goblinTrial(91822),goblinTrial(91822));
goblinTrial(91822,true);
{
 const s=arena(),a=crew(s,'Camp','Orc',[['chief',0,.5,{chieftain:true,camp:'a'}]]),b=crew(s,'Goblin','Goblin',[['foe',2,.5]]);
 advanceWildWarbands(s,()=>Object.values(s.foes));
 assert(!a.clash&&!b.clash,'existing camp leaders cannot be appropriated as wilderness rivals');
}
console.log('PASS: physical chieftain attraction, actual clashes and attrition surrender, real lethal Orc/Goblin succession, seeded reload, empty party handling and camp isolation.');
