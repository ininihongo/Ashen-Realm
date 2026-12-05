import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=name=>import(pathToFileURL(resolve(process.argv[2]??'realms',name+'.mjs')));
const {createRealm,advanceRealm,enableDirector,enableHostileFrontier,enableGoblinBands,enableRetribution}=await load('sim');
const {rivalWildWarbands,WAR_KIN,advanceWildWarbands,hostileBandWalk}=await load('wildlife');
const {setRealmOptions,cellKey,distance,chunkAt,terrain,wetPlacementTile}=await load('world');
function arena(seed=91822){
 const s=createRealm(seed,5),d=enableDirector(s,{combat:true});
 s.localDialogue=true;enableHostileFrontier(s);enableGoblinBands(s);enableRetribution(s);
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
const line=(prefix,n,x,y)=>Array.from({length:n},(_,i)=>[prefix+i,x,y+i*1.55]);
const all=s=>()=>Object.values(s.foes);
{
 const s=arena(),a=crew(s,'ash','Goblin',line('a',6,.5,.5)),b=crew(s,'bog','Goblin',line('b',6,1.44,.5));
 for(const n of Object.values(s.foes))n.nextHit=1e6;
 advanceWildWarbands(s,all(s));
 assert(a.clash?.dominance&&b.clash?.dominance&&rivalWildWarbands(s,s.foes.a0,s.foes.b0),'equally sized Goblins create a real rival combat relationship');
 readyRealStrike(s,'a0','b0');advanceRealm(s,.065,[]);
 assert(s.foes.b0.dead&&b.clash.losses===1);
 s.director.wildBandAuditAt=0;
 advanceWildWarbands(s,all(s));
 assert(!b.mergedInto,'one casualty is not enough in a six-member band');
 const saved=structuredClone(s);
 readyRealStrike(saved,'a3','b3');advanceRealm(saved,.065,[]);
 assert(saved.foes.b3.dead);
 const old=saved.hostileBands.bog,win=saved.hostileBands.ash;assert.equal(old.clash.losses,2);
 saved.director.wildBandAuditAt=0;
 const before=old.members.map(id=>[id,saved.foes[id].x,saved.foes[id].y]);
 advanceWildWarbands(saved,all(saved));
 assert.equal(old.mergedInto,'ash');assert.equal(win.members.length,10);
 for(const [id,x,y] of before)if(saved.foes[id].hp>0){
  assert.equal(saved.foes[id].bandId,'ash');
  assert.equal(saved.foes[id].x,x);assert.equal(saved.foes[id].y,y);
  assert(!rivalWildWarbands(saved,saved.foes[id],saved.foes.a2));
 }
}
{
 const s=arena(),a=crew(s,'small','Goblin',line('a',2,.5,.5)),b=crew(s,'big','Orc',line('b',6,1.5,.5));
 advanceWildWarbands(s,all(s));
 assert(!a.clash&&!b.clash,'independent Goblins do not start fights with an overwhelming force');
}
{
 const s=arena(),a=crew(s,'blue','Goblin',line('a',5,.5,.5));
 const b=crew(s,'red','Goblin',line('b',4,1.5,.5));
 advanceWildWarbands(s,all(s));
 assert(a.clash?.other===b.id);
 for(const id of ['b0','b1']){s.foes[id].dead=true;s.foes[id].hp=0;}
 s.director.wildBandAuditAt=0;advanceWildWarbands(s,all(s));
 assert(!b.mergedInto,'unrelated casualties do not buy a surrender');
}
{
 const s=arena(),band=crew(s,'a','Goblin',line('g',4,.5,.5));
 const follow=()=>hostileBandWalk(s,s.foes.g0,.2,()=>false,()=>false);
 const calls=new Map();
 for(const [id,n] of Object.entries(s.foes))hostileBandWalk(s,n,.2,()=>false,(_s,o,to,_dt,v)=>calls.set(id,{to,v}));
 assert.equal(new Set([...calls.values()].map(v=>[v.to.x,v.to.y].join(','))).size,4,'four Goblins take different heading targets');
 const original=Object.values(s.foes).map(n=>n.goblinDrift.until);
 assert.equal(new Set(original).size,4,'each Goblin picks an independent roam time');
 assert(Object.values(s.foes).every(n=>distance(n.goblinDrift,s.foes.g0)<5));
 const old=s.foes.g0.goblinDrift;s.time+=6;follow();assert(s.foes.g0.goblinDrift.turn>old.turn);
 band.kind='orc';band.mixed=true;
 const gob=s.foes.g1;
 const orc=s.foes.g0;orc.warKind='Orc';orc.creature='Orc chieftain';orc.chieftain=true;band.leader=orc.id;
 s.time+=1;band.goal={x:orc.x+1,y:orc.y+.4};
 let speedGob;
 hostileBandWalk(s,gob,.2,()=>false,(_s,_o,_q,_dt,v)=>{speedGob=v*WAR_KIN.Goblin.speed;});
 assert(speedGob>2.45*WAR_KIN.Orc.speed,'Orc escort no longer caps the Goblin to Orc pace');
}
{
 const s=arena(),band=crew(s,'fear','Goblin',line('g',3,.5,.5)),p=s.players[2],n=s.foes.g0;
 Object.assign(p,{x:1.7,y:.52,offline:false});n.hp=15;n.nextHit=1e6;
 const before=distance(p,n);advanceRealm(s,1.2,[]);
 assert(n.goblinFear&&distance(p,n)>before+1,'wounded Goblin breaks off physically instead of taking another swing');
 assert(!n.combat);
}
{
 const s=arena(),d=s.director;
 const flag=s.buildings.bell={id:'bell',type:'flag',flag:'bell',x:4.5,y:1.5,radius:1,hp:90,owner:2,stock:{}};
 d.towns.bell={id:'bell',name:'Bellwood',kind:'village',stage:'established',flag:flag.id,x:flag.x,y:flag.y,structures:[flag.id],roster:[]};
 const g=crew(s,'harriers','Goblin',line('h',4,-4.5,.5));
 // A running solo/host tick chooses an actual outskirt and stages the raid.
 advanceRealm(s,1,[]);assert(g.harass?.flag===flag.id,'real Goblin band picks a nearby real settlement');
 const original=JSON.stringify(s.claims);
 assert(g.harass.point&&g.harass.home);
 const loot=s.drops.scrap={id:'scrap',x:g.harass.point.x,y:g.harass.point.y,flag:'bell',pack:{food:2},qualities:{}};
 // The physical approach is not skipped. One Goblin reaches the edge.
 for(let i=0;i<75&&g.harass?.phase==='approach';i++)advanceRealm(s,.2,[]);
 assert(g.harass?.phase==='skirmish'||g.harass?.phase==='withdraw','raiders walk to the edge instead of teleporting');
 for(let i=0;i<56;i++)advanceRealm(s,.2,[]);
 assert.equal(JSON.stringify(s.claims),original);assert.equal(flag.owner,2);assert.equal(flag.hp,90);
 assert(d.journal.some(e=>e.type==='goblin.harass_reached'));
 assert(d.journal.some(e=>e.type==='goblin.harass_withdrawn'));
 const stores=(s.drops.scrap?.pack.food??0)+Object.values(s.foes).reduce((n,e)=>n+(e.pack.food??0),0);
 assert.equal(stores,2,'dropped supplies can only change hands; no free food is created');
}
{
 const s=arena(),d=s.director;
 d.nextCampLabor=0;d.lastCampLabor=s.time-.6;d.nextEvolution=0;
 const g=crew(s,'a','Goblin',line('g',4,1.5,.5));
 d.towns.orphan={id:'orphan',kind:'warcamp',warKind:'Goblin',faction:'Mossfang',stage:'gathering',flag:null,
  x:1.5,y:.5,roster:g.members,started:s.time,structures:[],basket:{wood:4}};
 for(const id of g.members)Object.assign(s.foes[id],{camp:'orphan',campDuty:'founding'});
 advanceRealm(s,.5,[]);
 assert(!Object.values(s.buildings).some(b=>b.type==='flag')&&!Object.keys(s.claims).length);
 assert(g.members.every(id=>!s.foes[id].camp&&!!s.foes[id].bandId),'legacy unclaimed founders become a roaming party, no one disappears');
 assert.equal(Object.values(s.foes).reduce((n,g)=>n+(g.pack.wood??0),0),4);
}
console.log('PASS: Goblin dominance, wounded withdrawal, individual roaming, Orc company, harassment, exact loot and no Goblin territorial claim.');
