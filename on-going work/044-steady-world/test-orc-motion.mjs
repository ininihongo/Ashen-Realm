import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]),load=f=>import(pathToFileURL(resolve(root,f)));
const {createRealm,enableDirector,enableHostileFrontier,advanceRealm,REALM_PLAY_RATE}=await load('sim.mjs');
const {planEvent}=await load('campaign.mjs');
const {hostileBandWalk}=await load('wildlife.mjs');
const {distance,cellKey,chunkAt}=await load('world.mjs');
const step=REALM_PLAY_RATE/60;
function arena(){
 const s=createRealm(404,5),d=enableDirector(s,{combat:true});
 s.localDialogue=true;enableHostileFrontier(s);
 d.nextWildSurvey=d.nextPioneers=d.nextCampSeed=d.nextEvent=d.nextStrategy=d.nextEvolution=1e6;
 s.players[2].offline=true;
 for(let y=-12;y<=26;y++)for(let x=-12;x<=32;x++)s.nodes[cellKey(x,y)]={kind:'clear'};
 const x=10.5,y=9.5,flag='banner',store='depot',home='housing';
 const t=d.towns.orcs={id:'orcs',x,y,flag,faction:'orc:orcs',kind:'warcamp',streetPlan:2,stage:'established',
  orcSociety:1,warKind:'Orc',generated:true,started:s.time-1,roster:[],structures:[flag,store,home],count:3,
  leader:'chief',basket:{},claimAt:1e6,projectAt:1e6,raidAt:1e6,roadAt:1e6,trainAt:1e6,nextOutpost:1e6,nextOrcRecruit:1e6};
 for(const [id,type,dx,dy] of [[flag,'flag',0,0],[store,'store',0,5],[home,'tent',0,-5]])
  s.buildings[id]={id,type,x:x+dx,y:y+dy,flag,radius:1,hp:100,generated:true,stock:{food:28,water:28},qualities:{},queue:[]};
 s.claims[cellKey(...chunkAt(x,y))]=flag;
 function orc(id,px,py,facts={}){
  const chief=id==='chief';
  const n=s.foes[id]={id,x:px,y:py,x0:px,y0:py,maxHp:56,hp:56,food:100,water:100,stamina:100,mana:100,nextHit:0,
   buffs:{},pack:{},quality:{},stats:{},weapon:'greatclub',tier:1,creature:chief?'Orc chieftain':'Orc raider',
   warKind:'Orc',camp:t.id,flag,chieftain:chief,advisor:chief,leader:chief,militia:!chief,campDuty:chief?'labor':null,...facts};
  t.roster.push(id);return n;
 }
 const chief=orc('chief',x,y);
 const claim=()=>{t.claiming={x:x+9,y,key:cellKey(...chunkAt(x+9,y)),progress:0,until:s.time+100};return t.claiming;};
 return {s,d,t,chief,claim,orc};
}
function march(s,n,frames){
 let x=n.x,y=n.y;const deltas=[];
 for(let j=0;j<frames;j++){
  advanceRealm(s,step,[],true);deltas.push({dx:n.x-x,dy:n.y-y,len:Math.hypot(n.x-x,n.y-y)});
  x=n.x;y=n.y;
 }
 return deltas;
}
{
 const {s,t,chief,claim}=arena(),x=chief.x,point=claim();
 const moved=march(s,chief,240);
 // Four real seconds are 1.2 game seconds at the actual local realm speed.
 // An old half-second labor burst moved >1 tile then idled for 100 frames.
 assert(moved.filter(q=>q.len>.001).length>220,'chief walks throughout the labor interval');
 assert(Math.max(...moved.map(q=>q.len))<.024,'no batched step faster than road-adjusted speed');
 assert(chief.x>x+2&&chief.x<x+4&&t.claiming===point,'total pacing is normal, and the real claim still requires arrival');
}
{
 const {s,chief,claim}=arena(),start=chief.x;
 claim();
 const hero=s.players[2];Object.assign(hero,{offline:false,x:chief.x-5,y:chief.y});
 const movement=march(s,chief,180);
 assert(chief.combatCue?.kind==='magic'&&chief.x<=start+.05,'the caster holds off the charter route and casts within staff range');
 assert(!movement.some(q=>q.dx>.001),'a slower charter pass must not pull the chief back during pursuit');
 // Combat ends; the same chief resumes the original plan smoothly.
 hero.offline=true;const paused=chief.x;
 const later=march(s,chief,240);
 assert(chief.x>paused+1.4,'chief resumes the existing claim rather than forgetting it');
 assert(Math.max(...later.map(q=>q.len))<.024);
}
{
 const {s,d,t,chief,orc}=arena();
 for(let i=0;i<3;i++)orc('rank'+i,18.5,9.5+i);
 const target=d.towns.target={id:'target',flag:'rival-banner',x:25.5,y:9.5,kind:'village',faction:'rival',
  name:'Gate',roster:[],structures:['rival-banner'],streetPlan:2};
 s.buildings[target.flag]={id:target.flag,type:'flag',x:target.x,y:target.y,flag:target.flag,radius:1,hp:100,generated:true,stock:{}};
 const warrior=s.foes.rank0,start=warrior.x;
 const e=planEvent(s,t,'raid',t.roster.slice(1).map(k=>s.foes[k]),{x:target.x,y:target.y,town:target.id});
 assert(e);e.stage='resolve';
 const hero=s.players[2];Object.assign(hero,{offline:false,x:warrior.x-6,y:warrior.y});
 chief.campDuty='labor';
 const movement=march(s,warrior,38);
 assert(warrior.x<start-.35,'authoritative melee pursuit must not stall against the raid objective');
 assert(!movement.some(q=>q.dx>.001),'resolved raid formation does not countermand ongoing combat in the same frame');
 assert(Math.max(...movement.map(q=>q.len))<.024);
}
{
 const {s,chief,orc}=arena(),p=orc('scout',2,9.5);
 chief.camp=null;chief.campDuty=null;p.camp=null;p.campDuty=null;
 p.bandId=chief.bandId='pack';
 s.hostileBands={pack:{kind:'orc',members:[p.id,chief.id],moveAt:1e6,turn:1,x:10.5,y:9.5,goal:{x:25.5,y:9.5}}};
 const chosen=[];
 const stepToward=(_s,n,to)=>chosen.push({...to});
 hostileBandWalk(s,p,step,()=>false,stepToward);
 assert(chosen[0]&&distance(chosen[0],chief)<3,'straggler first navigates to its leader');
 p.x=4;s.time+=step;
 hostileBandWalk(s,p,step,()=>false,stepToward);
 assert(distance(chosen[1],chief)<3,'the route stays in rejoin mode until the inner line is crossed');
 p.x=6.3;s.time+=step;
 hostileBandWalk(s,p,step,()=>false,stepToward);
 assert(distance(chosen[2],s.hostileBands.pack.goal)<3,'within formation distance the pack resumes its march');
 hostileBandWalk(s,chief,step,()=>false,stepToward);
 assert.equal(chosen[3].x,s.hostileBands.pack.goal.x,'the chief owns the center even if not first in the saved roster');
}
console.log('PASS: real-speed chieftain footfalls, combat/patrol/camp arbitration, return to work, stable pack rejoin.');
