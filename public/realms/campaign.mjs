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
export function directorOverview(s){
 const d=stewardData(s),hero=s.players[2];
 const reports=d.reports.slice(-30).map(({privateTo,...r})=>r);
 const contacts=new Set(reports.map(r=>r.person));
 const people=Object.values(s.people).filter(n=>n.hp>0&&contacts.has(n.id))
  .map(n=>({id:n.id,name:n.name,job:n.job,home:n.home,persona:persona(s,n),town:n.town,flag:n.flag}));
 const towns=Object.values(d.towns).slice(-50).map(t=>({id:t.id,name:t.name,x:t.x,y:t.y,kind:t.kind,stage:t.stage,leader:t.leader,faction:t.faction,relation:t.relation??0,wallLayers:t.wallLayers??[],army:t.army?.size??0}));
 return {hero:{x:hero.x,y:hero.y,hp:hero.hp,inside:hero.inside??null},towns,people,reports,wars:Object.values(d.wars??{}).slice(-12)};
}
export const EVENT_PLANS={
 fair:{minimum:3,staging:12,work:30,goods:{food:3},title:'A gathering in the square'},
 survey:{minimum:2,staging:14,work:16,goods:{food:2,water:2},title:'A frontier expedition'},
 build:{minimum:2,staging:12,work:24,goods:{wood:5,stone:3},title:'A new workshop'},
 raid:{minimum:3,staging:15,work:32,goods:{food:3,water:3},title:'A frontier raid'},
 envoy:{minimum:1,staging:12,work:9,goods:{food:1,water:1},title:'Envoys seek an alliance'},
 war:{minimum:3,staging:18,work:54,goods:{food:5,water:4},title:'A town war muster'},
 colonize:{minimum:2,staging:13,work:30,goods:{food:6,water:5,wood:5},title:'New goblin outpost'}
};
export function planEvent(s,town,kind,workers,target){
 const d=stewardData(s),p=EVENT_PLANS[kind];
 if(!p||!town||workers.length<p.minimum||!Number.isFinite(target.x+target.y)||workers.some(n=>n.event))return null;
 const id='e'+(++d.serial);
 // The plan records exact participants, cargo, destination and the ordered execution phases before it can run.
 const themes=d.catalog?.hooks?.filter(h=>h.kind===kind)??[];
 const theme=themes[Math.floor(hash(s.seed,d.serial,workers.length,287)*themes.length)];
 const plan={id,version:1,kind,title:theme?.title??p.title,premise:theme?.premise??null,source:d.catalog?.revision??null,origin:town.id,participants:workers.map(n=>n.id),
  destination:{x:target.x,y:target.y,...(target.town?{town:target.town}:{})},
  ...(target.project?{project:target.project}:{}),...(target.conflict?{conflict:target.conflict}:{}),cargo:{...p.goods},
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
  const q=sitesFor(s,x,y,s.settlementGen);if(q&&distance(p,q)<20)out.push(q);
 }return out;
}

export const WORLD_JOBS={
 lumber:{label:'Lumberjack',aliases:['lumberjack','lumberyard','woodcutter','gather wood','chop wood']},
 mine:{label:'Miner',aliases:['miner','mineshaft','mine stone','mine ore']},
 gatherer:{label:'Gatherer',aliases:['gatherer','gather food','gather water','forage']},
 store:{label:'Porter',aliases:['porter','storehouse','haul supplies']},
 bank:{label:'Banker',aliases:['banker','bank','collect gold']},
 market:{label:'Merchant',aliases:['merchant','trader','market']},
 smith:{label:'Blacksmith',aliases:['blacksmith','smith','forge']},
};
export const PLANT_LOOP=['take-seeds','find-woodland','plant-seed','repeat'];
export function validateJob(o){
 if(!o||typeof o.id!=='string'||!(/^[a-z][a-z0-9-]{1,35}$/).test(o.id)||Object.hasOwn(WORLD_JOBS,o.id)||
   typeof o.label!=='string'||!(/^[a-zA-Z][a-zA-Z -]{1,43}$/).test(o.label)||!Array.isArray(o.steps)||
   o.steps.length!==PLANT_LOOP.length||!o.steps.every((v,i)=>v===PLANT_LOOP[i])||
   !Number.isInteger(o.batch)||o.batch<1||o.batch>10)return null;
 return {id:o.id,label:o.label,steps:[...o.steps],batch:o.batch};
}
export function jobFromWords(d,text){
 const phrase=text.toLowerCase().trim().replace(/[^a-z0-9 -]+/g,' ');
 const jobs={...WORLD_JOBS,...Object.fromEntries((d.catalog?.jobs??[]).map(j=>[j.id,j])),...d.jobs};
 for(const [id,job] of Object.entries(jobs)){
  const alias=(job.aliases??[job.label.toLowerCase(),id]).find(k=>(' '+phrase+' ').includes(' '+k+' '));
  if(alias)return id;
 }
 return null;
}
