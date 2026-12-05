import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]),load=k=>import(pathToFileURL(resolve(root,k+'.mjs')));
const {createRealm,advanceRealm,enableDirector,enableHostileFrontier,enableRetribution}=await load('sim');
const {growHostileRank,hostileLevel,hostilePower,hostileVeteran,creditHostileVictory,promoteVeteranOrc,advanceWildAlphaPacks,wildPackAllies,wildPackRivals,wildEliteScout,hostileBandWalk,HOSTILE_AGE_PER_LEVEL}=await load('wildlife');
const {hash,cellKey,realmLocalCoordinates,setRealmOptions,sameRealmLand,wetPlacementTile}=await load('world');
const close=(a,b)=>Math.abs(a-b)<1e-7;
const unit=(id,x,y,extra={})=>({id,x,y,x0:x,y0:y,hp:33,maxHp:33,tier:1,creature:'Goblin warrior',warKind:'Goblin',food:100,water:100,stamina:100,mana:100,nextHit:0,guardUntil:0,buffs:{},pack:{},quality:{},stats:{},...extra});
const steps=(s,total)=>{for(let i=0;i<total;i++)advanceRealm(s,.2,[]);};
{
 const s={time:0},e=unit('g',0,0,{hp:16.5});
 for(let i=0;i<18;i++)creditHostileVictory(s,e);
 assert.equal(hostileLevel(e),1,'kills alone cannot create an elite');
 const retired=unit('aged',0,0);growHostileRank(s,retired);
 for(let lvl=2;lvl<=10;lvl++){
  s.time=HOSTILE_AGE_PER_LEVEL*(lvl-1)+.001;
  growHostileRank(s,e);growHostileRank(s,retired);
  assert.equal(hostileLevel(e),lvl);
  assert(close(hostilePower(e),1+(lvl-1)/18)&&close(e.maxHp,33*(1+(lvl-1)/18))&&close(e.hp/e.maxHp,.5));
  assert.equal(hostileLevel(retired),1,'age without kills never ranks up');
 }
 const saved=structuredClone(e);s.time+=600;
 for(let i=0;i<20;i++)creditHostileVictory(s,saved);
 assert(hostileVeteran(saved)&&close(saved.maxHp,49.5)&&close(saved.hp,24.75));
}
function base(){
 const s=createRealm(404,5),d=enableDirector(s,{combat:true});s.localDialogue=true;enableHostileFrontier(s);enableRetribution(s);
 assert(setRealmOptions(s,{hunger:0,thirst:0,hazards:0,worldEvents:0,weatherIntensity:0,raidFrequency:0,townGrowth:0,diplomacy:0,expeditions:0}).ok);
 d.nextWildSurvey=d.nextCampSeed=d.nextPioneers=d.nextEvent=d.nextEvolution=1e6;
 for(const p of Object.values(s.players)){p.offline=true;p.x=-100;p.y=100;}
 for(let y=-12;y<18;y++)for(let x=-12;x<20;x++)s.nodes[cellKey(x,y)]={kind:'clear'};
 return {s,d};
}
{
 const {s}=base(),e=unit('killer',6.5,6.5,{hostileBirth:-HOSTILE_AGE_PER_LEVEL,hostileKills:1});
 s.foes[e.id]=e;
 // A real melee hit resolved by the simulation (the victim is not a monster).
 const target=unit('victim',7.05,6.5,{creature:null,warKind:null,hp:1});
 s.people[target.id]=target;
 for(let i=0;i<40&&target.hp>0;i++)steps(s,1);
 assert.equal(target.hp,0,'real combat produces a kill');
 assert.equal(e.hostileKills,2);assert.equal(hostileLevel(e),2);
 steps(s,25);assert.equal(e.hostileKills,2,'a body does not award repeated credit');
}
const veteran={hostileLevel:10,hostileKills:18,maxHp:49.5,hp:49.5};
{
 const {s}=base(),army={chief:unit('chief',6,5,{warKind:'Orc',...veteran}),companion:unit('companion',5,5,{warKind:'Orc'}),goblin:unit('goblin',6,5.5,veteran)};
 const band={id:'subordinates',kind:'orc',members:Object.keys(army),x:6,y:5,turn:0,moveAt:1e6};
 s.hostileBands={subordinates:band};s.foes=army;
 for(const n of Object.values(army))n.bandId=band.id;
 assert(promoteVeteranOrc(s,army.chief));assert.equal(band.leader,'chief');
 army.companion.hostileLevel=10;assert(!promoteVeteranOrc(s,army.companion),'living chief remains in control');
 steps(s,1);assert.equal(army.goblin.eliteUnder,'chief');
 assert(!army.goblin.chieftain);
 const recruits=[unit('a',6,6,{bandId:band.id}),unit('b',6,7,{bandId:band.id}),unit('c',6,8,{bandId:band.id})];
 for(const n of recruits){s.foes[n.id]=n;band.members.push(n.id);}
 const target=unit('scouted',15,5,{creature:null,warKind:null});s.people[target.id]=target;
 band.eliteScoutAt=0;wildEliteScout(s,army.chief,[target]);
 assert(band.eliteScout?.chief==='chief'&&band.eliteScout.members.length>=2);
 let moves=0;assert(hostileBandWalk(s,s.foes[band.eliteScout.leader],.2,()=>false,()=>{moves++;}));
 assert(moves>0);
}
function packCase(recruit){
 const {s}=base();const lead=unit('leader',7.5,6.5,{...veteran,wild:'wolf',warKind:null,bandId:'lead',creature:'Ash wolf'}),
  tail=unit('tail',8.0,6.5,{wild:'wolf',warKind:null,bandId:'lead'}),
  peer=unit('peer',8.6,6.5,{wild:'wolf',warKind:null});
 const salt=k=>[...k].reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),41);
 const {seed}=realmLocalCoordinates(s,lead.x,lead.y);
 const other=Array.from({length:120},(_,i)=>'other-'+i).find(k=>(hash(seed,salt('lead'),salt(k),Math.floor(s.time/180)+16881)<.56)===recruit);
 assert(other&&sameRealmLand(s,lead,peer));
 peer.bandId=other;s.foes={leader:lead,tail,peer};
 const a={id:'lead',kind:'wolf',members:[lead.id,tail.id],x:lead.x,y:lead.y,turn:0,moveAt:1e6},
  b={id:other,kind:'wolf',members:[peer.id],x:peer.x,y:peer.y,turn:0,moveAt:1e6};
 s.hostileBands={lead:a,[other]:b};
 advanceWildAlphaPacks(s,()=>[peer]);
 assert(lead.wildAlpha&&a.alpha===lead.id);
 if(recruit){
  assert.equal(peer.bandId,a.id);assert(wildPackAllies(s,lead,peer));assert.equal(b.mergedInto,a.id);
  assert.equal(peer.x,8.6,'recruits change allegiance without moving');
 }else{
  assert(wildPackRivals(s,lead,peer)&&wildPackRivals(s,peer,lead));
  assert(!wildPackAllies(s,lead,peer));
 }
}
packCase(true);packCase(false);
{
 const {s,d}=base();d.nextEvolution=0;d.nextCampLabor=1e6;
 assert(setRealmOptions(s,{raidFrequency:1}).ok);
 const flag={id:'orc-banner',type:'flag',x:6.5,y:6.5,hp:100,radius:1,generated:true,flag:'orc-banner',stock:{}};
 const store={id:'orc-store',type:'store',x:5.5,y:5.5,hp:100,radius:1,generated:true,flag:flag.id,stock:{food:40,water:40}};
 const foeFlag={id:'rival-banner',type:'flag',x:18.5,y:6.5,hp:100,radius:1,generated:true,flag:'rival-banner',stock:{}};
 s.buildings={[flag.id]:flag,[store.id]:store,[foeFlag.id]:foeFlag};
 const camp={id:'orc-home',kind:'warcamp',faction:'orc:home',name:'Orc Hold',stage:'established',warKind:'Orc',...{x:flag.x,y:flag.y},flag:flag.id,roster:[],structures:[flag.id,store.id],nextOutpost:1e6};
 const rival={id:'rival',kind:'village',faction:'rival',name:'Rival Town',stage:'established',x:foeFlag.x,y:foeFlag.y,flag:foeFlag.id,roster:[],structures:[foeFlag.id]};
 d.towns={[camp.id]:camp,[rival.id]:rival};
 const fighters=[unit('leader',7,7,{warKind:'Orc',chieftain:true}),unit('elite',7,8,veteran),unit('guard0',7,9),unit('guard1',7,10),unit('guard2',7,11)];
 for(const e of fighters){Object.assign(e,{camp:camp.id,flag:flag.id,militia:!e.chieftain});s.foes[e.id]=e;camp.roster.push(e.id);}
 camp.leader='leader';
 steps(s,1);
 const raid=Object.values(d.events).find(e=>e.plan.kind==='raid');
 assert(raid?.plan.regiment?.chief==='leader'&&raid.plan.regiment.leader==='elite');
 assert(raid.plan.participants[0]==='elite'&&!raid.plan.participants.includes('leader')&&raid.plan.participants.length===3);
 assert(fighters.some(e=>!e.chieftain&&!e.event),'a reserve remains at the hold');
}
console.log('PASS: actual kill credit, age and kills, level 10 cap, save-safe health, chief/elite hierarchy, regiment orders and seeded alpha pack rivalry/recruiting.');
