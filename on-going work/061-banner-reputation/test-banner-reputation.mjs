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
function encounter(seed,kind,ours=10,theirs=4,hasChief=false){
 const s=arena(seed);
 const a=crew(s,'A','Orc',Array.from({length:ours},(_,i)=>['orc'+i,-4+i*.28,.5,{chieftain:i===0}]));
 const b=crew(s,'B',kind,Array.from({length:theirs},(_,i)=>['visitor'+i,4+i*.58,.5,{chieftain:hasChief&&i===0}]));
 const saved=JSON.parse(JSON.stringify(s));
 function judge(world){
  const left=world.hostileBands.A,right=world.hostileBands.B;
  const before=Object.values(world.foes).map(n=>[n.id,n.x,n.y,n.hp,n.packSite]);
  advanceWildWarbands(world,()=>Object.values(world.foes));
  assert.deepEqual(Object.values(world.foes).map(n=>[n.id,n.x,n.y,n.hp,n.packSite]),before,'no damage, replacement, teleport or den changes during the decision');
  if(right.mergedInto){
   assert.equal(right.mergedInto,left.id);assert.equal(left.members.length,ours+theirs);
   assert(!right.clash&&!left.clash,'volunteers do not start a fight');
   for(const id of right.members){
    assert.equal(world.foes[id].bandId,left.id);
    assert(!rivalWildWarbands(world,world.foes[id],world.foes.orc0));
   }
  }else assert.equal(right.clash.other,left.id,'a refusal leads to ordinary rivalry');
  return right.mergedInto??'clash';
 }
 const outcome=judge(s);
 assert.equal(judge(saved),outcome,'reload must not reroll the decision');
 return outcome;
}
for(const kind of ['Goblin','Orc']){
 const results=new Set(Array.from({length:32},(_,i)=>encounter(91822+i,kind)));
 assert.deepEqual([...results].sort(),['A','clash'],'both peaceful recruitment and refusal occur');
}
for(let i=0;i<12;i++){
 assert.equal(encounter(91822+i,'Goblin',6,5),'clash','near-even parties never submit early');
 assert.equal(encounter(91822+i,'Orc',10,4,true),'clash','rival chiefs still fight for leadership');
}
// Through the public engine entry point, volunteers still walk afterward.
{
 let trial=0;
 assert(Array.from({length:32},(_,i)=>91822+i).some(seed=>{
  const s=arena(seed);
  const a=crew(s,'A','Orc',Array.from({length:10},(_,i)=>['orc'+i,-4+i*.18,.5,{chieftain:i===0}]));
  const b=crew(s,'B','Goblin',[['g',13.5,.5],['g1',13.75,.8],['g2',14.1,.34]]);
  const start=distance(s.foes.g,s.foes.orc0);
  const old={x:s.foes.g.x,y:s.foes.g.y};trial++;
  advanceRealm(s,.4,[]);
  if(b.mergedInto!==a.id)return false;
  assert(distance(s.foes.g,s.foes.orc0)<start-.005,'new recruits physically converge on their chief');
  assert(distance(s.foes.g,old)<2,'they do not teleport to join');
  assert(!s.fx.some(q=>q.k==='melee'),'the recruitment requires no attack');
  return true;
 }));
 assert(trial<=32);
}
console.log('PASS: seeded Goblin and Orc recruitment and refusal, unchanged near-even and chiefly rivals, reload, and real movement without first fighting.');
