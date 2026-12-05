import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const locate=name=>import(pathToFileURL(resolve(process.argv[2],name+'.mjs')));
const {createRealm,advanceRealm,enableDirector,enableHostileFrontier,isNight}=await locate('sim');
const {cellKey,distance,wallRun,hash}=await locate('world');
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
function nerve(s,n){
 let code=0;for(const c of n.id)code=(Math.imul(code,31)+c.charCodeAt(0))|0;
 return hash(s.seed,code,0,9137);
}
function smart(id,e,x,y,tier=1){
 return Object.assign(e,{id,x,y,x0:x,y0:y,creature:'Goblin',warKind:'Goblin',tier,
  event:null,bandId:'single-fixture-band'});
}
{
 const {s,watch,invader}=arena({guards:5,store:false});
 const rivals=Array.from({length:5},(_,i)=>smart('goblin'+i,invader('goblin'+i,1,1),8.1,-2.3+i*.99));
 watch.forEach((n,i)=>Object.assign(n,{x:2.5,y:-2.3+i*.99,maxHp:200,hp:200}));
 const impacts=new Set(),maximumStep={value:0};
 let advanceTime=0,spread=0,frontFoes=0;
 for(let i=0;i<145;i++){
  const prior=watch.map(n=>({x:n.x,y:n.y}));
  advanceRealm(s,.08,[]);
  watch.forEach((n,j)=>maximumStep.value=Math.max(maximumStep.value,distance(n,prior[j])));
  if(watch.filter((n,j)=>n.x>prior[j].x+.02).length>=3)advanceTime+=.08;
  const active=watch.filter(n=>n.combat);
  const opposing=rivals.filter(n=>n.combat);
  if(active.length>=3)spread=Math.max(spread,Math.max(...active.map(n=>n.y))-Math.min(...active.map(n=>n.y)));
  frontFoes=Math.max(frontFoes,opposing.length);
  for(const o of rivals)if(o.hp<(o.maxHp??70))impacts.add(o.id);
  if(impacts.size===5&&frontFoes>=3&&spread>1.9)break;
 }
 assert(maximumStep.value<.55,'charge moves using normal timed walking');
 assert(advanceTime>.15,'the line advances together');
 assert(frontFoes>=3,'smart hostiles fight across multiple lanes');
 assert(spread>1.9&&impacts.size>=4,'guards press the fight across the front against distinct targets');
}
{
 const {s,watch,invader}=arena({guards:3,store:false});
 for(const [i,n] of watch.entries())Object.assign(n,{weapon:'bow',watch:{issued:'bow',post:i},x:1.2,y:2.5+(i-1)*.95});
 for(let i=0;i<3;i++)invader('archery-target'+i,7.3,2.5+(i-1)*.95);
 let synchronized=false, projectiles=false;
 for(let i=0;i<100;i++){
  advanceRealm(s,.07,[]);
  const pts=watch.map(n=>n.combatCue).filter(c=>c?.kind==='ranged'&&s.time-c.start<.25);
  synchronized||=pts.length>=2&&Math.max(...watch.map(p=>p.x))-Math.min(...watch.map(p=>p.x))<1.4;
  projectiles||=s.shots.some(q=>q.free);
 }
 assert(synchronized&&projectiles,'grouped bowmen fire together using the existing projectile solver');
}
{
 const {s,watch,invader,resident}=arena({guards:0,store:false});
 function add(name,w,x,y,hp=100){
  return resident(name,x,y,true,{weapon:w,hp,watch:{issued:w,post:Object.keys(s.people).length}});
 }
 const name=(prefix,wants)=>Array.from({length:100},(_,i)=>prefix+i).find(id=>(nerve(s,{id})>.22)===wants);
 const timid=add(name('timid',true),'quarterstaff',5.5,3.0,15);
 const stalwart=add(name('stalwart',false),'quarterstaff',5.5,5.25,15);
 const healer=add('medic','wand',1.7,3.0);
 const rival=invader('wound-fixture',7.3,4.0);
 advanceRealm(s,.12,[]);
 assert(timid.battleRetreat&&!stalwart.battleRetreat,'courage differs by individual');
 assert(timid.x<5.5&&stalwart.x>=5.5,'a wounded fighter steps back while a steadfast fighter stays engaged');
 let saved=JSON.parse(JSON.stringify(s));
 assert(saved.people[timid.id].battleRetreat,'withdrawal survives the hosted save path');
 const before=saved.people[healer.id].mana;
 assert(spin(saved,()=>saved.people[timid.id].hp>=73,230,.12),'healer aids the wounded soldier before they rally');
 assert(saved.people[healer.id].mana<before,'recovery near a healer uses real mana');
 advanceRealm(saved,.12,[]);
 assert.equal(saved.people[timid.id].battleRetreat,undefined);
 assert(rival.hp>0,'the scenario does not require removing the threat');
}
{
 const {s,invader,resident}=arena({guards:0,store:false});
 const id=Array.from({length:100},(_,i)=>'alone'+i).find(id=>nerve(s,{id})>.22);
 const wounded=resident(id,4.5,-2.8,true,{hp:12});
 const rival=invader('danger',6.1,-2.8);
 advanceRealm(s,.12,[]);
 assert(wounded.battleRetreat);
 const at={x:wounded.x,y:wounded.y};
 assert(spin(s,()=>distance(wounded,rival)>=5.6,100,.12),'walk to safety when nobody can heal');
 assert(distance(wounded,at)>3);
 assert(spin(s,()=>wounded.hp>25,140,.12),'safe recovery is gradual');
}
console.log('PASS: both sides clash across distinct lanes, grouped arrows, wounded withdrawal after save/reload, healer mana, slow safe recovery, and fight-to-the-end morale.');
