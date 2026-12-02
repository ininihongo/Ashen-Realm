import {cellKey,chunkAt,distance,hash,nearSites,sitesFor,terrain,waterTile} from './world.mjs';

export const REPORT_RANGE=12;
const personalities=[
 ['frank','I’ll be straight with you.','supplies'],
 ['curious','That reminds me of an odd thing I saw.','scout'],
 ['bold','If no one else will go, I’ll point the way.','hunt'],
 ['patient','Come, take a moment.','supplies'],
 ['wry','If you’re after good news, try the baker.','scout'],
 ['careful','Keep your voice down a little.','hunt']
];
export function stewardData(s){
 return s.director??={reports:[],serial:0,events:{},journal:[],towns:{},lastSurvey:0,nextEvent:85,lastReport:0,regional:{},version:1};
}
export function noteWorld(s,type,data={}){
 const d=stewardData(s),entry={id:'j'+(++d.serial),type,t:Math.floor(s.time),...data};
 d.journal.push(entry);
 return entry;
}
export function persona(s,n){
 if(n.persona)return n.persona;
 const digits=[...String(n.id)].reduce((v,c)=>Math.imul(v,31)+c.charCodeAt(0)|0,1);
 const [manner,voice,quest]=personalities[Math.floor(hash(s.seed,digits,0,114)*personalities.length)];
 return n.persona={manner,voice,quest,trade:hash(s.seed,digits,7,115)>.5?'food':'wood'};
}
export function pushReport(s,speaker,text,kind='report',extra={}){
 const d=stewardData(s),r={id:'r'+(++d.serial),t:Math.floor(s.time),speaker,text,kind,...extra};
 d.reports.push(r);if(d.reports.length>80)d.reports.shift();return r;
}
export function reportNearSteward(s){
 const d=stewardData(s),npc=s.players[1],hero=s.players[2];
 const local=o=>distance(o,npc)<=REPORT_RANGE&&(o.inside??null)===(npc.inside??null);
 const people=Object.values(s.people).filter(o=>o.hp>0&&local(o)).slice(0,18)
  .map(n=>({id:n.id,name:n.name,job:n.job,home:n.home,persona:persona(s,n),indoors:n.inside??null}));
 const buildings=Object.values(s.buildings).filter(b=>distance(b,npc)<=REPORT_RANGE)
  .map(b=>({id:b.id,type:b.type,x:b.x,y:b.y,hp:b.hp,town:b.flag})).slice(0,24);
 const hazards=Object.values(s.foes).filter(e=>!e.dead&&local(e)).map(e=>e.creature);
 return {at:{x:npc.x,y:npc.y},task:npc.duty??'watch',hero:local(hero)?{nearby:true,hp:hero.hp}:null,people,buildings,hazards,
  reports:d.reports.filter(r=>!r.privateTo||r.privateTo===2).slice(-24).map(({privateTo,...r})=>r)};
}
export function stewardTick(s,dt,api){
 const npc=s.players[1],hero=s.players[2],d=stewardData(s);
 npc.hp=Math.max(1,npc.hp);npc.task=null;npc.goal=null;npc.autonomous=true;
 const places=Object.values(s.buildings).filter(b=>b.hp>0&&!b.generated);
 const home=npc.base&&s.buildings[npc.base]||places.find(b=>b.type==='flag');
 if(home)npc.base=home.id;
 const origin=home??{x:0,y:0};
 const depot=places.find(b=>b.type==='store'&&(!home||b.flag===home.id));
 const load=(npc.pack.water??0)+(npc.pack.food??0);
 if(!npc.duty||npc.nextDuty<=s.time||npc.duty==='deliver'&&!depot){
  npc.duty=load>=6&&depot?'deliver':(npc.pack.water??0)<3?'water':(npc.pack.food??0)<5?'food':'patrol';
  npc.taskPoint=null;npc.nextDuty=s.time+15;
 }
 if(npc.duty==='deliver'&&depot){
  if(api.walk(npc,api.door(depot),dt,3.3)){
   for(const k of ['food','water'])api.shift(npc.pack,depot.stock,k,npc.pack[k]??0);
   pushReport(s,'Daedalus','I stocked the storehouse with food and water.');
   npc.nextDuty=0;
  }
 }else if(npc.duty==='water'||npc.duty==='food'){
  const kind=npc.duty==='water'?'spring':'bush';
  npc.taskPoint??=api.nearNode(origin,kind,8);
  if(!npc.taskPoint)npc.nextDuty=0;
  else{
   const dest=npc.taskPoint;
   if(distance(npc,dest)>1.18)api.walk(npc,dest,dt,3.3);
   else if((npc.workAt??0)<=s.time){
    const result=api.harvest(npc,cellKey(Math.floor(dest.x),Math.floor(dest.y)));
    npc.workAt=s.time+3;
    if(!result)npc.nextDuty=0;else npc.taskPoint=null;
   }
  }
 }else{
  const a=Math.floor(s.time/14)%4,coords=[[-3,-1],[1,-3],[3,2],[-1,3]][a];
  api.walk(npc,{x:origin.x+coords[0],y:origin.y+coords[1]},dt,3.3);
 }
 const close=distance(npc,hero)<=REPORT_RANGE&&(hero.inside??null)===(npc.inside??null);
 if(d.heroNearby!==close){
  d.heroNearby=close;
  if(close)pushReport(s,'Daedalus','I can see you nearby. I’m '+(npc.duty==='water'?'collecting water':npc.duty==='food'?'foraging for food':npc.duty==='deliver'?'stocking supplies':'on patrol')+'.');
  else pushReport(s,'Daedalus','You’re out of sight. I’ll carry on with my own work.');
 }
 else if(close&&s.time-d.lastReport>=45){
  d.lastReport=s.time;
  const people=Object.values(s.people).filter(r=>distance(r,npc)<REPORT_RANGE);
  pushReport(s,'Daedalus',people.length?'I can see '+people.length+' townspeople near me. I’m still on '+npc.duty+' duty.':'The area around me is quiet. I’m on '+npc.duty+' duty.');
 }
}
export const EVENT_PLANS={
 fair:{minimum:3,staging:12,work:30,goods:{food:3},title:'A gathering in the square'},
 survey:{minimum:2,staging:14,work:16,goods:{food:2,water:2},title:'A frontier expedition'},
 build:{minimum:2,staging:12,work:24,goods:{wood:5,stone:3},title:'A new workshop'},
 raid:{minimum:3,staging:15,work:32,goods:{food:3,water:3},title:'An orc raid'}
};
export function planEvent(s,town,kind,workers,target){
 const d=stewardData(s),p=EVENT_PLANS[kind];
 if(!p||!town||workers.length<p.minimum||!Number.isFinite(target.x+target.y)||workers.some(n=>n.event))return null;
 const id='e'+(++d.serial);
 // The plan records exact participants, cargo, destination and the ordered execution phases before it can run.
 const themes=d.catalog?.hooks?.filter(h=>h.kind===kind)??[];
 const theme=themes[Math.floor(hash(s.seed,d.serial,workers.length,287)*themes.length)];
 const plan={id,version:1,kind,title:theme?.title??p.title,premise:theme?.premise??null,source:d.catalog?.revision??null,origin:town.id,participants:workers.map(n=>n.id),
  destination:{x:target.x,y:target.y,...(target.town?{town:target.town}:{})},cargo:{...p.goods},
  script:['assemble','load','outbound','resolve','return','unload'],...(kind==='raid'?{alternate:{capture:['occupy']}}:{}),plannedAt:s.time};
 d.events[id]={plan,stage:'assemble',cargo:{},finished:false,at:s.time,phaseHistory:['assemble'],arrived:[],outcome:null};
 for(const n of workers)n.event=id;
 noteWorld(s,'event.planned',{plan});return d.events[id];
}
export function finishEvent(s,e,outcome){
 if(e.finished)return;
 e.finished=true;e.outcome=outcome;e.finishedAt=s.time;
 noteWorld(s,'event.resolved',{event:e.plan.id,outcome,origin:e.plan.origin,kind:e.plan.kind});
}
export function eventStage(e,stage,time){e.stage=stage;e.at=time;e.phaseHistory.push(stage);}
export function visibleTownSeeds(s,p,r=1){
 const [cx,cy]=chunkAt(p.x,p.y),out=[];
 for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++){
  const q=sitesFor(s.seed,x,y);if(q&&distance(p,q)<20)out.push(q);
 }return out;
}
