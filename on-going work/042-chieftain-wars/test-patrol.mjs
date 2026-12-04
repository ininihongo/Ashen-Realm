import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const dir=resolve(process.argv[2]),load=f=>import(pathToFileURL(resolve(dir,f)));
const {createRealm,enableDirector,advanceRealm}=await load('sim.mjs');
const {planEvent}=await load('campaign.mjs');
const {wallRun}=await load('world.mjs');
function setup({end={x:23,y:2},pace=1}={}){
 const s=createRealm(209191,5),d=enableDirector(s,{combat:true});
 s.options={worldEvents:0,raidFrequency:0,warTension:0,expeditions:0,townGrowth:0,diplomacy:0,meleeDamage:pace};
 Object.assign(d,{nextWildSurvey:1e6,nextEvent:1e6,nextStrategy:1e6,nextEvolution:1e6,nextPioneers:1e6,nextCampSeed:1e6});
 const p=s.players[2];p.offline=true;p.x=-1000;p.y=1000;
 for(let y=-20;y<=20;y++)for(let x=-24;x<=37;x++)s.nodes[x+','+y]={kind:'clear'};
 const town=d.towns.t={id:'t',name:'Waywatch',x:-3,y:2,kind:'town',streetPlan:2,stage:'established',flag:'flag',faction:'Waywatch'};
 s.buildings.flag={id:'flag',type:'flag',x:-4.5,y:2,flag:'flag',stock:{},hp:100,radius:.5};
 s.buildings.store={id:'store',type:'store',x:-7.5,y:2,flag:'flag',stock:{food:40,water:40},hp:100,radius:.8};
 const roster=[0,1,2].map((i)=>({
  id:'guard'+i,name:'Guard '+i,x:-2.5,y:2+(i===1?-.65:i===2?.65:0),hp:100,maxHp:100,mana:100,stamina:100,nextHit:0,face:1,
  food:100,water:100,stats:{strength:1},flag:'flag',role:null,watch:{issued:'quarterstaff'},weapon:'quarterstaff',buffs:{},pack:{},quality:{},settled:true
 }));
 roster.forEach(n=>s.people[n.id]=n);
 return {s,d,town,roster,end};
}
function stationaryFoe(s,id,x,y,hp=35){
 return s.foes[id]={id,x,y,x0:x,y0:y,hp,maxHp:hp,creature:'Test brigand',tier:1,stats:{},food:100,water:100,mana:100,stamina:100,buffs:{},pack:{},quality:{},event:'fixture keeps the target at its post'};
}
function launch(q,target,stage='outbound',kind='patrol'){
 const e=planEvent(q.s,q.town,kind,q.roster,{...q.end,...target});
 assert(e);e.stage=stage;e.at=q.s.time;
 return e;
}
const spin=(s,fn,steps=650)=>{
 for(let i=0;i<steps;i++){advanceRealm(s,.2,[]);if(fn())return true;}
 return false;
};
{
 const q=setup(),{s,roster,d,end}=q;
 const road=stationaryFoe(s,'road-hostile',8,2,40),objective=stationaryFoe(s,'watch-target',end.x,end.y);
 const e=launch(q,{foe:objective.id});
 assert(spin(s,()=>roster[0].x>1&&roster[0].x<4,70),'leader travels before reaching roadside threat');
 assert.equal(e.stage,'outbound');assert(e.march&&!e.march.narrow,'open travel uses ranks');
 assert(Math.abs(roster[1].y-roster[2].y)>1.35,'soldiers hold separate lanes while moving');
 assert(spin(s,()=>road.dead),'off-route hostile is fought and defeated before arrival');
 assert.equal(e.stage,'outbound');
 assert.equal(objective.hp,objective.maxHp);
 assert(roster.every(n=>n.hp===100),'same-side melee does not hurt friendly ranks');
 assert(d.journal.some(n=>n.type==='patrol.road_contact'&&n.event===e.plan.id));
 assert(spin(s,()=>d.journal.some(n=>n.type==='patrol.road_result'&&n.event===e.plan.id),20));
 assert(spin(s,()=>objective.dead,450),'their declared objective eventually falls');
 assert(spin(s,()=>e.finished,450),'after victory, the patrol heads home and unloads');
 assert.equal(e.outcome,'the party cleared its objective');
}
{
 const q=setup({pace:.1,end:{x:3.3,y:2}}),{s,roster}=q;
 roster.forEach((n,i)=>{n.x=2.5;n.y=2+i*.05;});
 const foe=stationaryFoe(s,'sustained-foe',3.3,2,220);
 const e=launch(q,{foe:foe.id},'resolve');
 e.at-=100; // The old work+35 timeout had already elapsed.
 advanceRealm(s,2,[]);
 assert.equal(e.stage,'resolve');
 assert(foe.hp<220&&foe.hp>0,'slow ongoing contact is already doing damage');
 assert(spin(s,()=>foe.dead,1600));
 assert(spin(s,()=>e.stage==='return'||e.stage==='unload'||e.finished,150));
 assert.equal(e.outcome,'the party cleared its objective');
}
{
 const q=setup({end:{x:15,y:1}}),{s,roster}=q;
 roster.forEach(n=>n.y=1);const e=launch(q,{});
 for(const y of [0,2])for(const wall of wallRun({x:0,y},{x:7,y})){
  s.walls[wall.id]={...wall,kind:'wood',hp:100};
 }
 assert(spin(s,()=>e.march?.narrow,250),'closed flanks shrink the ranks at a narrow lane');
 assert(spin(s,()=>roster[0].x>8.85&&!e.march?.narrow,350),'ranks reform beyond the lane');
 assert(spin(s,()=>roster[1].x>9.5&&Math.abs(roster[1].y-roster[2].y)>1.25,300),'followers clear the corridor and regain separate lanes');
}
console.log('PASS: NPC expedition marched in ranks, squeezed through and reformed, cleared roadside foes before its objective, spared friendlies, and fought beyond the old work timer.');
