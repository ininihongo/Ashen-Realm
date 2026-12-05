import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const locate=name=>import(pathToFileURL(resolve(process.argv[2],name+'.mjs')));
const {createRealm,advanceRealm,enableDirector,isNight}=await locate('sim');
const {cellKey,distance,wallRun}=await locate('world');
const spin=(s,p,max=150,time=.15)=>{
 for(let i=0;i<max;i++){advanceRealm(s,time,[]);if(p())return true;}return false;
};
function arena({night=false,guards=8,store=true,other=false}={}){
 const s=createRealm(209191,5);s.time=night?151:65;
 s.options={worldEvents:0,warTension:0,diplomacy:0,expeditions:0,townGrowth:0,raidFrequency:0,
  hunger:0,thirst:0,hazards:0,visitorRate:0};
 const d=enableDirector(s,{combat:true});
 Object.assign(d,{nextWildSurvey:1e5,nextEvent:1e5,nextStrategy:1e5,nextEvolution:1e5,nextPioneers:1e5,nextCampSeed:1e5});
 Object.assign(s.players[2],{x:-1000,y:1000,offline:true});
 for(let y=-26;y<=26;y++)for(let x=-28;x<=31;x++){
  const k=cellKey(x,y);s.nodes[k]={kind:'clear'};
  if(x===0||y===0||Math.abs(x)===10&&Math.abs(y)<=10||Math.abs(y)===10&&Math.abs(x)<=10){s.roads[k]='dirt';s.roadTypes[k]='town';}
 }
 const t=d.towns.berth={id:'berth',name:'West Berth',kind:'town',faction:'West Berth',
  flag:'flag',x:.5,y:.5,roster:[],generated:true,streetPlan:2,stage:'established'};
 const f=s.buildings.flag={id:'flag',type:'flag',x:.5,y:.5,hp:100,flag:'flag',radius:.5,generated:true,stock:{}};
 if(store)s.buildings.depot={id:'depot',type:'store',x:-3.5,y:3.5,hp:100,flag:'flag',radius:2,stock:{food:100,water:100},generated:true};
 if(other){
  d.towns.other={id:'other',name:'East Berth',kind:'town',flag:'other',x:21.5,y:.5,roster:[],generated:true,streetPlan:2,stage:'established',faction:'East Berth'};
  s.buildings.other={id:'other',type:'flag',x:21.5,y:.5,hp:100,flag:'other',radius:.5,generated:true,stock:{}};
 }
 function resident(id,x,y,armed=false,more={}){
  const p={id,name:id,x,y,x0:x,y0:y,hp:100,maxHp:100,mana:100,stamina:100,nextHit:0,face:1,
    food:100,water:100,stats:{strength:1},flag:'flag',town:t.id,role:null,
    weapon:armed?'quarterstaff':null,watch:armed?{issued:'quarterstaff',post:t.roster.length}:null,buffs:{},pack:{},quality:{},settled:true,mealUntil:s.time+100,...more};
  s.people[id]=p;t.roster.push(id);return p;
 }
 const watch=Array.from({length:guards},(_,i)=>resident('watch'+i,.7+(i>=2?-.25:(i%2)*.07),.32+(i%2)*.38,true));
 function invader(id,x,y){return s.foes[id]={id,x,y,x0:x,y0:y,hp:70,maxHp:70,mana:100,stamina:90,
  food:90,water:90,pack:{},stats:{},buffs:{},quality:{},creature:'Hill raider',tier:1,event:'stationary enemy formation'};}
 return {s,d,t,f,watch,resident,invader};
}
const securityEvents=d=>Object.values(d.events).filter(e=>e.securityTargets);
const alarmFx=s=>s.fx.filter(e=>e.k==='townAlarm');
for(const night of [false,true]){
 const {s,d,watch}=arena({night,guards:2});
 const start={x:watch[0].x,y:watch[0].y};
 let maxGap=0,farthest=0,total=0,min=Infinity,maxStep=0,path=[];
 for(let k=0;k<150;k++){
  const previous={x:watch[0].x,y:watch[0].y};
  advanceRealm(s,.13,[]);
  const step=distance(previous,watch[0]);maxStep=Math.max(maxStep,step);
  total+=step;
  const gap=distance(watch[0],watch[1]);maxGap=Math.max(maxGap,gap);if(k>20)min=Math.min(min,gap);
  farthest=Math.max(farthest,distance(start,watch[0]));
  if(k%12===0)path.push([watch[0].x,watch[0].y].map(x=>Math.round(x)));
 }
 assert(maxGap<4.8,'patrol wing should not depart the course or wander alone');
 assert(maxStep<.8,'patrol moves by ordinary walking, not warping');
 assert(min>.16,'guards should trail and not stack directly on top of each other');
 assert(farthest>8.5&&total>13&&new Set(path.map(v=>v.join())).size>=4,'the patrol traverses multiple beats away from its banner');
 assert.equal(isNight(s),night);assert.equal(securityEvents(d).length,0);
}
{
 const {s,d,t,watch,resident,invader}=arena({night:true,guards:2,store:false,other:true});
 const citizen=resident('lookout',7.7,.5);const hostile=invader('prowler',13.6,.5);
 const rival=resident('foreign guard',6.5,1.1,true,{town:'other',flag:'other'});
 Object.assign(s.buildings.other,{x:8,y:1.5});
 const base={x:watch[0].x,y:watch[0].y};
 advanceRealm(s,.15,[]);
 assert.equal(alarmFx(s).filter(f=>f.contact==='resident').length,1);
 assert(alarmFx(s).some(f=>f.contact==='resident'));assert.equal(t.security.alarm.source,citizen.id);
 assert.equal(t.security.alarm.target,hostile.id);assert.equal(securityEvents(d).length,0,'two guards stay on watch and cannot form a company');
 assert(d.journal.some(j=>j.type==='watch.alarm'&&j.responders===2),'only the two local guards answer the resident');
 assert.notEqual(d.towns.other.security?.alarm?.source,citizen.id,'alert does not post into another settlement');
 assert(distance(base,watch[0])<1&&watch[0].x>base.x,'the local response begins on foot');
 for(let i=0;i<10;i++)advanceRealm(s,.16,[]);
 assert(watch[0].x>2.6&&watch[1].x>2.5,'both local guards walk physically toward the reported location');
 assert(d.journal.filter(j=>j.type==='watch.alarm'&&j.town===t.id).length===1,'same local contact does not echo');
 assert(rival.x>4.5);
}
{
 const {s,d,invader}=arena({guards:8});
 const target=invader('hidden',6.7,.5);
 for(const w of wallRun({x:4,y:-16},{x:4,y:16}))s.walls[w.id]={...w,kind:'stone',hp:100};
 advanceRealm(s,.45,[]);
 assert(!d.journal.some(j=>j.type==='watch.alarm'),'standing behind an intact wall is not a genuine sighting');
 assert(!securityEvents(d).length);
 // Opening the gate on the crossing gives the same guards a real sight ray.
 for(const [id,w] of Object.entries(s.walls))if(id.startsWith('v:4,0'))delete s.walls[id];
 s.mapRevision++;
 assert(spin(s,()=>d.journal.some(j=>j.type==='watch.alarm'),28));
 assert(spin(s,()=>securityEvents(d).length===1,20),'opening the route eventually queues the sortie');
 const e=securityEvents(d)[0];assert.equal(e.securityKind,'sortie');assert(e.plan.participants.length>=2&&e.plan.participants.length<=3);assert.deepEqual(e.securityTargets,[target.id]);
 assert(e.plan.cargo.water&&e.stage==='assemble');
 const stored=structuredClone(s);advanceRealm(stored,.25,[]);
 assert.equal(securityEvents(stored.director).length,1,'save/reload does not duplicate the response');
}
{
 const {s,t,d,watch,invader}=arena({guards:10});
 const intruders=Array.from({length:7},(_,i)=>invader('army'+i,6.7+Math.floor(i/3)*.8,.5+(i%3-1)*.65));
 assert(spin(s,()=>securityEvents(d).some(e=>e.securityKind==='muster'),28),'a large observed host gets a captain-led muster');
 const e=securityEvents(d)[0],warn=d.journal.find(j=>j.type==='watch.muster');
 assert.equal(e.plan.participants[0],t.captain);
 assert.equal(warn.count,8);assert.equal(warn.reserve,2);assert(warn.threat>=6);
 assert(e.securityTargets.length>=6);
 const reserved=watch.filter(n=>!e.plan.participants.includes(n.id));
 assert.equal(reserved.length,2);assert(reserved.every(n=>n.watch&&!n.event),'reserve does not leave with the captain');
 assert(deepLive(intruders));
 const p=watch.find(n=>n.id===t.captain),origin={x:p.x,y:p.y};
 assert(spin(s,()=>distance(origin,p)>1,60),'captain walks to join company rather than being staged');
 assert(d.journal.some(j=>j.type==='watch.alarm'));
 assert(spin(s,()=>e.stage==='outbound',350),'actual depot assembly and supply loading complete');
 assert(spin(s,()=>intruders.every(o=>o.hp<=0),600),'the assembled force marches to and fights the real enemy units');
 assert(spin(s,()=>e.finished,600),'surviving guards return and unload their supplies');
 assert.deepEqual(e.phaseHistory,['assemble','load','outbound','resolve','return','unload']);
}
{
 const {s,t,d,invader}=arena({guards:14});
 invader('vanguard',7,.5);
 assert(spin(s,()=>securityEvents(d).some(e=>e.securityKind==='sortie'),15));
 const first=securityEvents(d)[0];assert(!first.plan.participants.includes(t.captain),'captain stays back from small scouting parties when enough guards are available');
 for(let i=0;i<7;i++)invader('column'+i,7.5+Math.floor(i/3)*.7,.5+(i%3-1)*.7);
 assert(spin(s,()=>securityEvents(d).some(e=>e.securityKind==='muster'),24),'a separate large sighting can escalate without cancelling an existing patrol');
 const muster=securityEvents(d).find(e=>e.securityKind==='muster');
 assert(!muster.plan.participants.some(id=>first.plan.participants.includes(id)));
}
// Hosted SQL/worker saves parse a fresh object every simulation request.
{
 const init=arena({night:true,guards:2,store:false});
 const {watch,resident,invader}=init;let s=init.s;
 resident('witness',7.7,.5);invader('afterSave',13.6,.5);
 const origin=s.people[watch[0].id].x;
 const request=()=>{
  s=JSON.parse(JSON.stringify(s));
  advanceRealm(s,.15,[]);
 };
 request();
 const storedOrder=s.director.securityWatch.orders[watch[0].id];
 assert(storedOrder&&storedOrder.target==='afterSave',
  'a heard alarm persists on the host between serialized requests');
 for(let i=0;i<12;i++)request();
 assert(s.people[watch[0].id].x-origin>2,
  'the watch walks toward the last seen point between fresh objects');
 assert.equal(s.director.journal.filter(j=>j.type==='watch.alarm').length,1);
 delete s.foes.afterSave;
 const pair=Object.values(s.director.securityWatch.pairs)[0],visited=new Set();
 for(let i=0;i<188;i++){
  request();
  const p=s.director.securityWatch.pairs[[pair.lead,pair.wing].join('|')];
  if(p)visited.add(p.index);
 }
 assert(visited.size>=3,'saved patrolling progresses through the street and perimeter beats');
}
function deepLive(a){return a.every(n=>n.hp>0);}
console.log('PASS: paired streets/perimeter day and night, road movement, real resident alarms, local bounded same-town response, sealed-wall sight, small sortie, captain muster, patrol reserves and save continuity.');
