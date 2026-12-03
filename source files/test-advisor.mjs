import assert from 'node:assert/strict';
import {createRealm,enableDirector,applyRealm,advanceRealm} from './public/realms/sim.mjs';
import {DAY,distance,setRealmOptions} from './public/realms/world.mjs';
import {MILITARY,BUILD,HOUSING} from './public/realms/rules.mjs';
import {designateAdvisor,revokeAdvisor,advisorWelcomes,advisorTick,royalCounsel,resolveRoyalFavor} from './public/realms/advisor.mjs';

const lot=(id,type,x,y,more={})=>({id,type,x,y,hp:100,stock:{},flag:'claim',radius:1,...more});
const citizen=(id,x,y,more={})=>({id,name:id,x,y,flag:'claim',hp:100,home:'house',settled:true,pack:{},mealUntil:900,...more});
const scenario=(time=44)=>{
 const p={id:'p2',role:2,x:0,y:0,hp:100,pack:{wood:6,water:6,food:6,fiber:6}};
 const flag=lot('claim','flag',0,0,{owner:2}),h=lot('house','house',4,1),advisor=citizen('Iona',3,0);
 return {time,seed:22,localDialogue:true,players:{2:p},buildings:{claim:flag,house:h},people:{Iona:advisor},
  director:{towns:{claim:{id:'claim',flag:'claim',roster:[]}},wars:{},journal:[],reports:[]},markets:{},foes:{},formations:{}};
};
const api={
 walk(_s,n,goal,dt,speed){
  const d=distance(n,goal),step=Math.min(d,dt*speed);
  if(d){n.x+=(goal.x-n.x)*step/d;n.y+=(goal.y-n.y)*step/d;}
  return d<=step;
 },
 buildingsOf(s,type,flag){return Object.values(s.buildings).filter(b=>b.hp>0&&(!type||b.type===type)&&b.flag===flag);},
 atBuilding:b=>({x:b.x+1,y:b.y}),
 chooseHousing(s,n){return this.buildingsOf(s,null,n.flag).find(b=>HOUSING.includes(b.type)&&Object.values(s.people).filter(a=>a.home===b.id).length<BUILD[b.type][3]);},
 chooseWork(s,n){return this.buildingsOf(s,null,n.flag).filter(b=>['store','gatherer','bank','market'].includes(b.type))
  .sort((a,b)=>Object.values(s.people).filter(v=>v.job===a.id).length-Object.values(s.people).filter(v=>v.job===b.id).length)[0];},
 releaseDuty(s,n){revokeAdvisor(s,n);n.task=null;n.job=null;},
 dropBag(s,n){(s.crates??=[]).push({...n.pack});n.pack={};},
 feed(s,n){if(!s.buildings.store?.stock.food)return false;s.buildings.store.stock.food--;n.mealUntil=s.time+DAY;return true;},
 recruit(s,_p,h,id){const subject=s.people[id];this.releaseDuty(s,subject);subject.unit={kind:MILITARY[h.type].line,base:h.id};return null;},
 noteWorld(s,kind,data){s.director.journal.push({kind,...data,t:s.time});},
 pushReport(s,name,text,kind,data){s.director.reports.push({name,text,kind,...data});},
 isNight(s){return s.time%DAY<10||s.time%DAY>=140;},
 civicWork(_s,n,count){n.accrued=(n.accrued??0)+count;}
};
const simulate=(s,id,seconds)=>{
 const dt=.25;
 for(let t=0;t<seconds-1e-7;t+=dt){
  s.time+=dt;
  advisorTick(s,s.people[id],s.buildings.claim,dt,api);
 }
 return s;
};
{
 const s=scenario(11),p=s.players[2],a=s.people.Iona,f=s.buildings.claim;
 // Advisor takes office without needing a workplace, only in their king's town.
 assert(!designateAdvisor(s,{...p,role:3},a,api).ok);
 assert(designateAdvisor(s,p,a,api).ok);
 assert.equal(f.advisor,a.id);
 assert(a.advisor);assert.equal(a.job,null);
 const another=s.people.Aster=citizen('Aster',2,0);
 assert.match(designateAdvisor(s,p,another,api).message,/current advisor/);
 simulate(s,a.id,.25);assert(!s.director.reports.length);assert(a.x<3&&a.x>0,'the advisor physically approaches early in the morning');
 const copy=JSON.parse(JSON.stringify(s));
 simulate(s,a.id,6);simulate(copy,a.id,6);
 assert.deepEqual(copy,s);assert.equal(s.director.reports.length,1);
 assert.deepEqual(s.director.reports[0],{name:a.name,text:royalCounsel(s,a,f,api),kind:'counsel',person:a.id,town:f.id,privateTo:2});
 assert.match(a.counsel.text,/storehouse/i);assert.equal(a.accrued,undefined);
 simulate(s,a.id,3);assert.equal(s.director.reports.length,1,'no repeated same-day counsel');
 s.time=DAY+10;simulate(s,a.id,7);assert.equal(s.director.reports.length,2);
 revokeAdvisor(s,a);assert(!a.advisor&&!f.advisor&&!a.counsel);
 assert(designateAdvisor(s,p,another,api).ok);
}
{
 const s=scenario(),p=s.players[2],a=s.people.Iona,f=s.buildings.claim;
 s.buildings.store=lot('store','store',1,3,{stock:{food:8}});
 const v=s.people.visitor=citizen('visitor',11,0,{home:null,settled:false,mode:'visiting'});
 assert(designateAdvisor(s,p,a,api).ok);
 assert(advisorWelcomes(s,v,f));
 simulate(s,a.id,.5);assert(distance(a,v)>2&&!v.settled,'housing does not occur from across town');
 simulate(s,a.id,11);
 assert.equal(v.home,'house');assert(v.settled);assert.equal(v.job,'store');
 assert.equal(a.accrued,1,'housing welcome is not a paid job; actual assignment is');
 assert(s.director.journal.some(j=>j.kind==='resident.welcomed'&&j.person===v.id));
}
{
 const s=scenario(),p=s.players[2],a=s.people.Iona;
 s.buildings.store=lot('store','store',1,3,{stock:{food:8}});
 s.buildings.smith=lot('smith','store',2,3); // vacant place for work rotation
 s.buildings.barracks=lot('barracks','barracks',2,4);
 // Six working-age residents. One idle recruit can train while other
 // workplaces remain staffed; another existing soldier is mustered away.
 for(let i=0;i<6;i++)s.people['C'+i]=citizen('C'+i,4+i*.2,1,{job:i?'store':null});
 const company=s.people.C5;company.unit={kind:'melee',base:'barracks',camp:'line'};company.job=null;
 s.formations.line={id:'line',members:[company.id]};
 s.foes.raid={id:'raid',x:8,y:0,hp:100};
 assert(designateAdvisor(s,p,a,api).ok);
 simulate(s,a.id,9);
 assert(s.people.C0.unit||s.director.journal.some(j=>j.kind==='advisor.recruited'));assert(a.accrued>=1);
 delete s.foes.raid;
 simulate(s,a.id,12);
 assert(company.unit,'advisor never pulls a mustered soldier out of formation');
 assert(s.director.journal.some(j=>j.kind==='advisor.demobilized'));
}
{
 const s=scenario(),p=s.players[2],f=s.buildings.claim,r=s.people.Fen=citizen('Fen',8,0,{job:'store'});
 s.buildings.store=lot('store','store',1,3);
 f.nextRoyalFavor=0;
 simulate(s,r.id,.25);assert(r.royalFavor&&!r.royalFavor.offered);
 simulate(s,r.id,5);assert(r.royalFavor.offered);
 const ask=r.royalFavor,stock=p.pack[ask.item];assert.equal(s.director.reports.filter(r=>r.kind==='favor').length,1);
 assert(!resolveRoyalFavor(s,{...p,role:3},r,'royalFavorHelp',api).ok);
 assert(resolveRoyalFavor(s,p,r,'royalFavorHelp',api).ok);
 assert.equal(p.pack[ask.item],stock-ask.qty);assert.equal(r.householdGoods[ask.item],ask.qty);
 assert(!resolveRoyalFavor(s,p,r,'royalFavorHelp',api).ok,'one-shot request cannot charge twice');
 assert.equal(r.accrued,undefined,'a royal favor does not mint wages');
}
{
 const s=scenario(),p=s.players[2],a=s.people.Iona,f=s.buildings.claim;
 f.marketZone={slots:[{x:4,y:3}]};
 s.buildings.store=lot('store','store',1,3,{stock:{food:8}});
 s.buildings.bank=lot('bank','bank',1,-3);
 s.people.porter=citizen('porter',3,1,{job:'store'});
 s.people.banker=citizen('banker',3,2,{job:'bank'});
 const wouldBe=s.people.wouldBe=citizen('wouldBe',6,1);
 assert(designateAdvisor(s,p,a,api).ok);
 simulate(s,a.id,9);
 assert.equal(wouldBe.civicVocation,'merchant','an advisor can staff a market zone before there is a market building');
 assert.equal(wouldBe.job,null);assert.equal(a.accrued,1);
 assert(!/mark out a market zone/i.test(royalCounsel(s,a,f,api)));
}
{
 // Exercise the same button and running realm as the browser, not just a
 // direct call into the advisor module's isolated behavior.
 const s=createRealm(123,3);enableDirector(s);s.localDialogue=true;s.time=12;
 assert(setRealmOptions(s,{hazards:0,worldEvents:0,visitorRate:0,weatherIntensity:0,voxelDynamics:0}).ok);
 const p=s.players[2];Object.assign(p,{x:0,y:0});
 const f=s.buildings.claim=lot('claim','flag',0,-1,{owner:2});
 s.buildings.house=lot('house','house',-4,0);
 const a=s.people.advisor=citizen('advisor',1.8,0,{quality:{},buffs:{},stats:{},mode:'resident'});
 const assign=applyRealm(s,2,{action:'dialogue',id:a.id,choice:'job',job:'advisor'});
 assert(assign.ok,JSON.stringify(assign));assert.equal(f.advisor,a.id);
 p.x=5.6;p.y=1.25;
 advanceRealm(s,.25,[]);
 assert(distance(a,p)>1.65&&!s.director.reports.some(r=>r.kind==='counsel'));
 advanceRealm(s,6,[]);
 const report=s.director.reports.find(r=>r.kind==='counsel');
 assert(report&&report.privateTo===2,JSON.stringify(s.director.reports));
 assert(distance(a,p)<=1.65,'the notice arrives only when the actor reaches the king in the actual realm');
 const choice=applyRealm(s,2,{action:'dialogue',id:a.id,choice:'royalCounsel'});
 assert(choice.ok,choice.message);assert.match(choice.message,/storehouse/);
}
console.log('PASS: king-owned advisor, physical dawn counsel, deterministic reload, separate welcome and jobs, paid volunteer/demobilize tasks, marches untouched, physical royal favors and one-time gifts.');
