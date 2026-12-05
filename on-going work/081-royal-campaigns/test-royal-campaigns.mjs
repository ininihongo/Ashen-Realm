import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const base=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../docs/realms/',import.meta.url);
const {advanceRoyalCampaigns,requestRoyalCampaign,cancelRoyalCampaign,syncRoyalCrowns,royalCampaignActive}=await import(new URL('royal-campaigns.mjs',base));
const {advanceRoyalRegiments}=await import(new URL('royal-regiments.mjs',base));
const step=.2;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function fixture(){
 const towns={seat:{id:'seat',generated:true,faction:'oak',flag:'seat-flag',kind:'city',leader:'king',x:0,y:0},
 quarter:{id:'quarter',generated:true,faction:'oak',flag:'out-flag',kind:'village',leader:'reeve',x:-14,y:-8},
 enemy:{id:'enemy',generated:true,faction:'iron',flag:'iron-flag',kind:'town',leader:'iron-chief',x:43,y:0}};
 const s={time:0,director:{towns,serial:0,royalRegiments:{},events:{}},claims:{},people:{},foes:{},players:{},buildings:{},formations:{}};
 const placed=(id,type,t,x=t.x,y=t.y,extra={})=>s.buildings[id]={id,type,flag:t.flag,x,y,hp:100,...extra};
 const person=(id,t,x,y,extra={})=>s.people[id]={id,flag:t.flag,x,y,hp:100,settled:true,...extra};
 for(const t of Object.values(towns)){
  placed(t.flag,'flag',t);placed(t.id+'-depot','store',t,t.x-1,t.y-1,{stock:{}});
  person(t.leader,t,t.x,t.y);
 }
 const palace=placed('home','home',towns.seat,1,1);s.people.king.home=palace.id;
 for(let i=0;i<6;i++)person('local'+i,towns.seat,-1,1);
 for(const [index,t] of [towns.seat,towns.quarter].entries()){
  const id='regiment'+index,captain=id+'-Captain',members=[captain,id+'-line1',id+'-line2'];
  for(const name of members)person(name,t,t.x-3,t.y+4,{royalRegiment:id,unit:{line:'melee'},weapon:'sword',militaryRank:name===captain?'captain':'soldier'});
  s.director.royalRegiments[id]={id,flag:t.flag,captain,members,hold:true};
 }
 let delays=new Set(),hits=[],notes=[];
 const move=(s,n,p,dt,speed)=>{
  if(delays.has(n.id))return false;
  const d=dist(n,p),travel=Math.min(d,dt*speed);
  if(d>.000001){n.x+=(p.x-n.x)*travel/d;n.y+=(p.y-n.y)*travel/d;}
  return dist(n,p)<.19;
 };
 const reg={buildingsOf:(s,type,flag)=>Object.values(s.buildings).filter(b=>b.type===type&&b.flag===flag),
  atBuilding:b=>({x:b.x+.6,y:b.y}),sameRealmLand:()=>true,walk:move,noteWorld:(s,kind,data)=>notes.push({kind,data,t:s.time})};
 const h={regimentHooks:reg,move,clear:()=>true,sameLand:()=>true,record:(s,kind,data)=>notes.push({kind,data,t:s.time}),
  capture:(s,c,q,a,b)=>{b.faction=a.faction;return true;},
  foes:(s,c,q,t)=>Object.values(s.foes).filter(n=>n.hp>0),
  engageArmy:(s,crew,targets,fallback,dt)=>{
   for(const n of crew){
    hits.push({actor:n.id,targets:targets.map(o=>o.id),phase:s.crowns.oak.campaign.phase});
    const o=targets[0];
    if(o&&dist(n,o)<1.5)o.hp=0;else move(s,n,o??fallback,dt,2.8);
   }
  }
 };
 return {s,towns,h,reg,notes,hits,delays};
}
function tick(o){
 const {s,h,reg}=o;s.time+=step;
 advanceRoyalCampaigns(s,step,h);
 advanceRoyalRegiments(s,step,reg);
 return royalCampaignActive(s,'oak');
}
function until(o,condition,limit=1450){
 for(let i=0;i<limit;i++){const c=tick(o);if(condition(c))return c;}
 assert.fail('The campaign did not advance from '+JSON.stringify(o.s.crowns.oak?.campaign));
}
{
 const f=fixture(),{s,towns,h,delays,notes,hits}=f;
 syncRoyalCrowns(s,h);
 assert.equal(s.crowns.oak.town,'seat');
 assert.equal(s.crowns.oak.king,'king');
 for(let i=0;i<50;i++)assert.equal(tick(f),null);
 assert(dist(s.people.king,s.buildings.home)<.80,'peaceful King physically returns to the capital residence');
 assert(!requestRoyalCampaign(s,towns.seat,towns.enemy,{cause:'routine'},h));
 assert(requestRoyalCampaign(s,towns.quarter,towns.enemy,{cause:'threat',war:'oak|iron'},h));
 assert(!requestRoyalCampaign(s,towns.quarter,towns.enemy,{cause:'war'},h),'the same king cannot launch a second host');
 delays.add('regiment1-line2');
 for(let i=0;i<100;i++){
  const c=tick(f);assert.equal(c.phase,'muster');
  assert(s.people.king.x<4,'the King stays in the capital until every required group arrives');
 }
 const pending=royalCampaignActive(s,'oak');
 assert(pending.regiments.some(x=>x.id==='regiment0'&&x.arrivedAt!=null));
 assert(pending.regiments.some(x=>x.id==='regiment1'&&x.arrivedAt==null));
 delays.clear();
 const marching=until(f,c=>c?.phase==='march');
 assert(marching.regiments.every(r=>r.assembledAt<=r.arrivedAt));
 assert(marching.units.length===6);
 assert(notes.filter(x=>x.kind==='royal_campaign.regiment_arrived').length===2);
 for(let i=0;i<60&&royalCampaignActive(s,'oak')?.phase==='march';i++)tick(f);
 assert(s.people.king.x>4);
 assert(marching.units.every(id=>s.people[id].x<s.people.king.x+1),'the king leads the file on the actual path');
 assert.equal(hits.length,0,'march is not a charge');
 until(f,c=>c?.phase==='deploy');
 delays.add('regiment0-line2');
 for(let i=0;i<20;i++)assert.equal(tick(f).phase,'deploy');
 assert.equal(hits.length,0,'no soldier or captain launches an attack before the whole wall takes its positions');
 delays.clear();
 until(f,c=>c?.phase==='charge');
 const king=s.people.king;
 s.foes.flanker={id:'flanker',x:king.x-.30,y:king.y+.38,hp:100};
 tick(f);
 assert(hits.some(q=>q.actor.endsWith('Captain')&&q.targets.includes('flanker')),'captains protect the king when the line is attacked');
 assert(hits.every(q=>q.phase==='charge'&&q.actor!=='king'));
 until(f,c=>c?.phase==='return');
 assert.equal(towns.enemy.faction,'oak','ownership changes only after the army physically holds the banner');
 until(f,c=>!c);
 assert.equal(s.crowns.oak.campaign.phase,'resolved');
 assert(s.people.king.x<7&&!s.people.king.royalDuty,'king came back instead of vanishing on campaign completion');
 assert(Object.values(s.director.royalRegiments).every(r=>!r.mission||r.mission.stage==='return'));
}
{
 const f=fixture(),{s,towns,h}=f;syncRoyalCrowns(s,h);
 assert(requestRoyalCampaign(s,towns.seat,towns.enemy,{cause:'war'},h));
 until(f,c=>c?.phase==='march');
 s.people.king.hp=0;s.people.heir={...s.people.reeve,id:'heir',child:true};
 s.crowns.oak.king='heir';
 assert(cancelRoyalCampaign(s,'oak','The ruler died.',h));
 assert(!cancelRoyalCampaign(s,'oak','Duplicate',h));
 until(f,c=>!c);
 assert.equal(s.crowns.oak.king,'heir');
 assert(!requestRoyalCampaign(s,towns.seat,towns.enemy,{cause:'war'},h));
}
{
 const f=fixture(),{s,towns,h}=f;syncRoyalCrowns(s,h);
 towns.enemy.kind='warcamp';towns.enemy.warKind='Orc';
 const raid=id=>({plan:{id,kind:'raid',plannedAt:0,origin:'enemy',destination:{town:'quarter'}},stage:'resolve',phaseHistory:['assemble','resolve'],at:0});
 s.director.events.r1=raid('r1');
 for(let i=0;i<95;i++)assert.equal(tick(f),null);
 assert.equal(s.crowns.oak.raidPressure.length,1,'repeated scans of one raid do not multiply pressure');
 s.director.events.r2=raid('r2');s.director.events.r2.stage='outbound';s.director.events.r2.phaseHistory=['assemble','outbound'];
 for(let i=0;i<95;i++)assert.equal(tick(f),null);
 s.director.events.r2.stage='resolve';s.director.events.r2.phaseHistory.push('resolve');
 const c=until(f,c=>c?.phase==='muster');
 assert.equal(c.cause,'raid');
 assert.equal(c.target,'enemy','the king responds to the real attacking camp');
 assert(s.crowns.oak.raidPressure.every(r=>r.used));
}
{
 const f=fixture(),{s,towns,h}=f;syncRoyalCrowns(s,h);
 const t=towns.quarter;
 h.capture=()=>assert.fail('defending against a local horde never captures a banner');
 // Two groups totaling eight, but not close enough to be one field army.
 for(let i=0;i<8;i++)s.foes['stray'+i]={id:'stray'+i,x:t.x-(i===7?19:8+i*.19),y:t.y+2,hp:100};
 for(let i=0;i<85;i++)assert.equal(tick(f),null);
 s.foes.stray7.x=t.x-8.8;
 const c=until(f,c=>c?.phase==='muster');
 assert(c.field&&c.threats.length===8&&c.target==='quarter');
 assert(c.objective.x>t.x-10&&c.objective.x<t.x-7&&c.objective.y===t.y+2);
 until(f,c=>c?.phase==='return');
 assert.match(c.outcome,/cleared the threatened ground/);
 assert.equal(t.faction,'oak');
}
console.log('PASS: capital residence, distinct Orc raids, unaffiliated hostile pressure, all physical regiment arrivals, single-file march, full deployment gate, captain protection, actual banner hold, return, and ruler-death cancellation.');
