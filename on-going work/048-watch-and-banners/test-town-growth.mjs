import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const root=resolve(process.argv[2]??new URL('./realms/',import.meta.url).pathname);
const load=name=>import(pathToFileURL(resolve(root,name+'.mjs')));
const {createRealm,enableDirector,advanceRealm,enableHostileFrontier,enableSlowerClock,enableLivingFrontier,enableRetribution,workSite,constructionCarriers,applyRealm}=await load('sim');
const {enableWildernessGrowth,enableFloatObjects,enableBountifulResources,setRealmOptions}=await load('world');
const {planEvent}=await load('campaign');
const step=(s,seconds,active=[])=>{for(let left=seconds;left>1e-8;left-=.2)advanceRealm(s,Math.min(.2,left),active);};
function realm(seed=1234){
 const s=createRealm(seed,5),d=enableDirector(s,{combat:true});s.localDialogue=true;
 enableSlowerClock(s);enableLivingFrontier(s);enableRetribution(s);enableWildernessGrowth?.(s);enableFloatObjects?.(s);enableBountifulResources?.(s);
 setRealmOptions(s,{worldEvents:0,warTension:0,workSpeed:3,raidFrequency:0,expeditions:0,diplomacy:0,visitorRate:0,hunger:0,thirst:0});
 d.nextPioneers=d.nextStrategy=d.nextWildSurvey=1e9;d.nextRegionalSurvey=0;
 step(s,12,[2]);
 const t=Object.values(d.towns).find(x=>x.name==='Foxbridge');assert(t,'chosen seed naturally generates Foxbridge');
 d.nextRegionalSurvey=1e9;
 for(const a of Object.values(d.towns))a.nextGrowth=1e9;
 Object.assign(s.players[2],{x:t.x,y:t.y});d.nextEvolution=1e9;
 for(const n of Object.values(s.people))n.mealUntil=s.time+1e6;
 return {s,d,t};
}
const stores=(s,t)=>Object.values(s.buildings).filter(b=>b.flag===t.flag&&b.type==='store');
const own=(s,t)=>Object.values(s.people).filter(n=>n.flag===t.flag&&n.hp>0);
const jobFor=(s,t)=>Object.values(s.construction??{}).find(job=>job.flag===t.flag&&job.autonomous);
const armTotal=(s,t)=>own(s,t).filter(n=>n.watch?.issued);
{
 const {s,d,t}=realm(),depot=stores(s,t)[0];
 s.nextWatchAt=1e9;Object.assign(depot.stock,{wood:90,stone:90,fiber:20,food:90,water:90});
 const footprints=Object.keys(s.buildings).length;
 d.nextEvolution=t.nextGrowth=0;
 step(s,.2);
 const site=jobFor(s,t),e=d.events[site?.campaign];assert(site&&e,'a visible plot is staked as soon as needs trigger a build');
 assert(['builder','house','tent','barracks'].includes(site.type),site.type);
 assert.equal(Object.keys(s.buildings).length,footprints,'planning does not place a finished building');
 assert.equal(site.work,0);assert.equal(Object.keys(site.materials).length,0);
 assert(workSite(s,site.id)?.required.wood>0);
 assert.equal(own(s,t).filter(n=>n.event===e.plan.id).length,2);
 assert(!applyRealm(s,2,{action:'cancelConstruction',id:site.id}).ok,'visitors cannot cancel a town project');
 assert(!applyRealm(s,2,{action:'deliverConstruction',id:site.id}).ok,'visitors cannot unload into a town project');
 d.nextEvolution=1e9;
 let carried=false,delivered=false,spent=false,advanced=false,firstPoint,interrupted;
 for(let i=0;i<1050&&!e.finished;i++){
  step(s,.2);
  const j=jobFor(s,t);
  if(e.stage==='outbound'){
   carried||=constructionCarriers(s).has(e.plan.participants[0]);
   const n=s.people[e.plan.participants[0]];
   if(!firstPoint)firstPoint={x:n.x,y:n.y};
   else advanced||=Math.hypot(firstPoint.x-n.x,firstPoint.y-n.y)>1;
  }
  if(j&&j.work>0){
   assert(Object.entries(j.required).every(([k,n])=>j.materials[k]>=n),'no useful labor before materials delivered');
   delivered=true;interrupted??=structuredClone(s);
  }
  if(!j&&e.outcome?.includes('constructed')){
   assert.equal(Object.keys(s.buildings).length,footprints+1);spent=true;break;
  }
 }
 assert(carried&&advanced&&delivered&&spent,'crew must move real cargo, work at the stakes, and build once');
 assert(!jobFor(s,t));assert(d.journal.some(j=>j.type==='construction.finished'&&j.site===site.id));
 const w=interrupted,u=w.director.towns[t.id],staked=jobFor(w,u),parked={...staked.materials};
 for(const id of e.plan.participants)w.people[id].hp=0;
 step(w,.2);
 assert(!jobFor(w,u),'a vanished crew leaves the site instead of instantly finishing it');
 assert(Object.values(w.drops).some(q=>q.flag===u.flag&&q.x===staked.x&&q.y===staked.y&&Object.entries(parked).every(([k,n])=>q.pack[k]===n)),'lost project makes an exactly accounted material pile on the site');
 console.log('construction:',site.type,site.need,e.outcome,JSON.stringify(site.required));
}
{
 const {s,d,t}=realm(),depot=stores(s,t)[0];
 s.nextWatchAt=1e9;
 for(const b of stores(s,t))Object.assign(b.stock,{wood:56,stone:56,food:0,water:0});
 d.nextEvolution=t.nextGrowth=0;
 step(s,.2);
 const essential=jobFor(s,t);
 assert(!essential||['gatherer','lumber','mine'].includes(essential.type),'low staple stock blocks military and non-essential projects');
 if(essential)assert.equal(essential.type,'gatherer','the next project addresses the depleted staples');
 assert.equal(depot.stock.food,0);
 console.log('needs: subsistence before unnecessary projects');
}
{
 const {s,d,t}=realm();for(const b of stores(s,t))Object.assign(b.stock,{wood:100,fiber:45,crystal:12,food:100,water:100});
 const seed=own(s,t).length;
 s.nextWatchAt=0;
 step(s,7);
 assert(own(s,t).some(n=>n.watchRecruit||n.watch),'town hires a local recruit');
 assert(armTotal(s,t).length<=1,'town must not conjure an army in one tick');
 step(s,86);
 const fighters=armTotal(s,t),roles=fighters.map(n=>n.watch.kind);
 assert(fighters.length>=2&&fighters.length<seed*.5,'town grows a viable guard while retaining a civilian majority');
 assert(roles.filter(k=>k==='melee').length>=2);
 assert(d.journal.filter(j=>j.type==='army.recruited'&&j.town===t.id).length>=2);
 console.log('military:',seed,'residents',fighters.length,'armed guards',roles);
 const snapshot=JSON.parse(JSON.stringify(s)),ds=snapshot.director,ts=ds.towns[t.id];
 for(const b of stores(snapshot,ts))Object.assign(b.stock,{food:0,water:0});
 const prior=armTotal(snapshot,ts).length;step(snapshot,48);
 assert.equal(armTotal(snapshot,ts).length,prior,'no more troops when town lacks staples');
}
console.log('PASS: bounded material/physical labor workflow, needs-led expansion and sustainable military recruitment.');
