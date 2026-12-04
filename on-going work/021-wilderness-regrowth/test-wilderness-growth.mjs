import assert from 'node:assert/strict';
import {createRealm,enableDirector,enableSlowerClock,applyRealm} from './public/realms/sim.mjs';
import {DAY,baseNode,resourceNodeAt,nodeAt,realmDayLength,realmCalendarTime,realmBiomeAt,REALM_BIOMES,enableWildernessGrowth,retimeRealmCalendar,hash} from './public/realms/world.mjs';
import {resourceVisualScale,treeFallPose} from './public/realms/assets3d.mjs';
import {scoutWildPacks} from './public/realms/wildlife.mjs';
function fixture(){
 const s=createRealm(123,5);enableDirector(s);enableSlowerClock(s);enableWildernessGrowth(s);
 const p=s.players[2];Object.assign(p,{x:5.5,y:1.5,pack:{}});
 return [s,p];
}
function ok(s,mode,k='4,1'){const r=applyRealm(s,2,{action:'gather',target:k,mode});assert(r.ok,r.message);}
const read=s=>resourceNodeAt(s,4,1);
{
 const [s,p]=fixture();s.nodes['4,1']={kind:'tree',species:'oak',cap:6,amount:3};
 ok(s,'seed');ok(s,'bark');ok(s,'cut');
 assert.equal(p.pack.seed,1);assert.equal(p.pack.bark,1);assert.equal(p.pack.wood,1);
 const stem=read(s);assert.equal(stem.kind,'stump');assert(treeFallPose(stem,s.time));
 let size=0;
 for(let d=1;d<7;d++){
  s.time+=realmDayLength(s);if(d===3){const before=realmCalendarTime(s);retimeRealmCalendar(s,8);assert.equal(realmCalendarTime(s),before);}
  const q=read(s);assert.equal(q.kind,'stump');assert(q.growth>size);assert(Math.abs(q.growth-d/7)<.00001);size=q.growth;
  assert.deepEqual(q,read(JSON.parse(JSON.stringify(s))));
 }
 s.time+=realmDayLength(s);
 assert.equal(read(s).kind,'tree');assert.equal(read(s).amount,6);assert.equal(read(s).species,'oak');
}
{
 const [s]=fixture();s.nodes['4,1']={kind:'tree',cap:6,amount:1};ok(s,'cut');s.time+=2;ok(s,'uproot');
 s.time+=8*realmDayLength(s);assert.equal(read(s),null);
 const legacy=createRealm(123,5);legacy.nodes['4,1']={kind:'clear'};legacy.nodes['7,1']={kind:'stump',ready:legacy.time+77,fellAt:legacy.time,regrows:true,cap:7};
 assert(enableWildernessGrowth(legacy));assert(!enableWildernessGrowth(legacy));assert.equal(read(legacy),null);
 assert.equal(resourceNodeAt(legacy,7,1).remainingDays,7);
}
{
 const [s,p]=fixture();s.nodes['4,1']={kind:'bush',species:'serviceberry',cap:5,amount:5};const full=resourceVisualScale(read(s));
 for(let i=0;i<3;i++)ok(s);
 assert.equal(p.pack.serviceberry,3);assert.equal(read(s).food,0);
 s.time+=2*realmDayLength(s);assert.equal(read(s).food,0);
 ok(s);ok(s);assert.equal(p.pack.fiber,2);assert.equal(nodeAt(s,4,1),'clear');
 s.time+=.75*realmDayLength(s);assert.equal(read(s),null);
 s.time+=.25*realmDayLength(s);const early=read(s);assert.equal(early.kind,'bush');assert(early.form<1);
 s.time+=2*realmDayLength(s);assert(resourceVisualScale(read(s))>resourceVisualScale(early));assert(read(s).food>0);
 s.time+=realmDayLength(s);assert.equal(resourceVisualScale(read(s)),full);assert.equal(read(s).amount,5);
}
{
 const [s,p]=fixture();s.nodes['4,1']={kind:'stone',deposit:'crystal',cap:3,amount:3};
 ok(s);assert.equal(read(s).cap,3);ok(s);ok(s);assert.equal(p.pack.crystal,3);
 s.time+=8*realmDayLength(s);assert.equal(read(s),null);
}
{
 const [s,p]=fixture();s.nodes['4,1']={kind:'bush',species:'wildgrain',cap:5,amount:5};ok(s);assert.equal(p.pack.grain,1);
 for(let i=0;i<4;i++)ok(s,'cut');s.time+=5*realmDayLength(s);assert.equal(read(s),null);
}
{
 for(const seed of [69,92450,4913]){
  const s=createRealm(seed,5);enableWildernessGrowth(s);const materials=new Set(),plants=new Set();
  for(let i=0;i<22000;i++){
   const x=Math.floor(hash(seed,i,911,25)*24000-12000),y=Math.floor(hash(seed,i,42,25)*24000-12000);
   if(!baseNode(s,x,y))continue;const n=resourceNodeAt(s,x,y,{raw:true});if(!n)continue;
   const biome=realmBiomeAt(s,x,y);
   if(n.deposit){materials.add(n.deposit);if(n.deposit==='gold')assert(['riparian','coast'].includes(biome));if(n.deposit==='crystal')assert(['montane','alpine'].includes(biome));}
   if(n.kind==='tree'&&n.species)assert(REALM_BIOMES[biome].trees.includes(n.species));
   if(n.kind==='bush'&&n.species){plants.add(n.species);assert(n.species==='wildgrain'?biome==='meadow':n.species===REALM_BIOMES[biome].shrub);}
  }
  for(const k of ['stone','ore','crystal','gold'])assert(materials.has(k),seed+' missing '+k);
  for(const k of ['serviceberry','wildgrain','blackberry','salmonberry','huckleberry'])assert(plants.has(k),seed+' missing '+k);
 }
}
{
 const [s,p]=fixture();
 const spawn=(id,q)=>s.foes[id]={id,...q},check=()=>scoutWildPacks(s,p,()=>false,spawn);
 for(let x=2;x<60&&!Object.keys(s.foes).length;x++){
  p.x=x*16+.5;p.y=.5;check();
 }
 const site=Object.values(s.foes)[0]?.packSite;assert(site);
 const prefix='wild:'+site+':';
 const pack=Object.values(s.foes).filter(n=>n.packSite===site);assert(pack.length>=2);
 for(const n of pack){n.dead=true;n.hp=0;n.wildFellDay=realmCalendarTime(s)/DAY;}
 s.time+=5*realmDayLength(s);check();assert(s.foes[prefix+0].dead);
 s.time+=realmDayLength(s)+1;check();assert.notEqual(s.foes[prefix+0],pack[0]);assert(s.foes[prefix+0].hp>0);
}
console.log('PASS: seven-day stump growth, four-day shrubs, clock changes, reload, permanent clearing, one-unit yields, biome distribution, and six-day wildlife return.');
