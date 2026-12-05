import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const from=p=>import(pathToFileURL(resolve(process.argv[2]??'public/realms',p+'.mjs')));
const {createRealm,enableDirector,enableSlowerClock,applyRealm}=await from('sim');
const {enableOceanCycle}=await from('hydrology');
const {baseNode,resourceNodeAt,enableBountifulResources,enableWildernessGrowth,enableFloatObjects,wildernessGrowthClock,realmDayLength,terrain,hash,waterAt,waterCapacity,oceanWaterAvailable,drawOceanWater,annexWorld}=await from('world');
const {resourceVisualScale}=await from('assets3d');
function realm(seed){
 const s=createRealm(seed,5);enableDirector(s);enableSlowerClock(s);enableWildernessGrowth(s);enableFloatObjects(s);enableOceanCycle(s);return s;
}
const original=realm(59123),rich=structuredClone(original);
assert(enableBountifulResources(rich));assert(!enableBountifulResources(rich));
assert.deepEqual(rich.nodes,original.nodes,'generation remains implicit instead of materializing a forest');
const caps={},stockRatios={},kinds={};
let seenForest=0,formerTrees=0,currentTrees=0,retainedNonTreeNodes=0;
for(let i=0;i<105000;i++){
 const x=Math.floor(hash(891,i,14,78)*24000)-12000,y=Math.floor(hash(189,i,15,79)*24000)-12000;
 const a=baseNode(original,x,y),b=baseNode(rich,x,y);
 const forest=terrain(original,x,y)==='forest';
 if(forest){
  seenForest++;formerTrees+=Number(a==='tree');currentTrees+=Number(b==='tree');
 }else assert.equal(a,b,'only forest density is changed');
 if(a){assert.equal(b,a,'no old procedural shrub, spring, tree or outcrop is replaced');if(a!=='tree')retainedNonTreeNodes++;}
 if(!a)continue;
 const q=resourceNodeAt(original,x,y,{raw:true}),r=resourceNodeAt(rich,x,y,{raw:true});
 if(!q||!r||q.kind==='spring')continue;
 assert(r.cap>=2*q.cap);assert(r.amount>0&&r.amount<r.cap);assert(r.amount/r.cap>=.39);
 const key=r.deposit??r.kind;
 (caps[key]??=new Set()).add(r.cap);(stockRatios[key]??=new Set()).add(r.amount/r.cap);kinds[key]=(kinds[key]??0)+1;
 assert.equal(r.species,q.species);assert.equal(r.deposit,q.deposit);
 assert.equal(r.x,q.x);assert.equal(r.y,q.y);
 if(r.kind==='bush')assert(r.food>0&&r.fiber>0);
}
assert(seenForest>1000);assert(formerTrees>100&&currentTrees>formerTrees*1.3);assert(retainedNonTreeNodes>200);
for(const k of ['tree','bush','stone','ore','gold','crystal']){
 assert(kinds[k]>0,k+JSON.stringify(kinds));
 assert(caps[k].size>1,k);assert(stockRatios[k].size>1,k);
}
{
 const s=realm(405),p=s.players[2];
 s.nodes['4,1']={kind:'tree',cap:5,amount:2,species:'oak',offsetU:.6,offsetV:.4,...wildernessGrowthClock(s,'tree')};
 s.nodes['4,2']={kind:'bush',cap:5,amount:2,fiberReserve:2,species:'serviceberry',...wildernessGrowthClock(s,'bush')};
 s.nodes['4,3']={kind:'stone',cap:3,amount:1,deposit:'crystal'};
 s.nodes['4,4']={kind:'clear',ready:0};
 s.nodes['3,4']={kind:'stump',cap:6,regrows:true,...wildernessGrowthClock(s,'tree')};
 s.nodes['1,4']={kind:'bushDormant',cap:5,amount:0,fiberReserve:2,...wildernessGrowthClock(s,'bush')};
 s.nodes['2,4']={kind:'spring'};
 assert(drawOceanWater(s,9));s.waterFeeds['2,4']=9;
 s.time+=2*realmDayLength(s);
 const read=(x,y)=>resourceNodeAt(s,x,y,{raw:true});
 const before=[read(4,1),read(4,2),read(4,3),read(3,4),read(1,4)],reserve=oceanWaterAvailable(s);
 assert(enableBountifulResources(s));assert(!enableBountifulResources(s));
 for(const [i,k] of [[4,1],[4,2],[4,3],[3,4],[1,4]].entries()){
  const after=read(...k);assert(after.cap>=2*before[i].cap);assert.equal(after.amount,before[i].amount);
 }
 assert.equal(read(4,2).food,0,'fiber-only bush must not refill with food after migration');
 assert.equal(read(3,4).remainingDays,before[3].remainingDays);assert.equal(read(4,4),null);
 assert.equal(waterAt(s,2,4),9);assert(waterCapacity(s,2,4)>=42);assert.equal(oceanWaterAvailable(s),reserve);
 assert.equal(waterAt(s,2,5),0,'a dry spring does not gain water from a larger capacity');
 const clone=structuredClone(s);assert(!enableBountifulResources(clone));assert.deepEqual(resourceNodeAt(clone,4,1,{raw:true}),read(4,1));
 Object.assign(p,{x:4.6,y:1.4,pack:{}});assert.equal(p.pack.wood,undefined);
 const tree=read(4,1),result=applyRealm(s,2,{action:'gather',target:'4,1'});
 assert(result.ok,result.message);assert.equal(p.pack.wood,1);assert.equal(read(4,1).amount,tree.amount-1);
 s.time+=8*realmDayLength(s);assert.equal(read(4,1).amount,tree.cap);assert.equal(read(3,4).amount,read(3,4).cap);
 assert.equal(read(4,2).food,0);assert.equal(read(4,3).amount,1);assert.equal(read(4,4),null);
 assert(resourceVisualScale(read(4,1))>resourceVisualScale(before[0]));
}
{
 const old=realm(318);old.nodes['4,1']={kind:'tree',cap:6,amount:2,species:'oak',...wildernessGrowthClock(old,'tree')};
 old.nodes['4,3']={kind:'stone',cap:3,amount:1,deposit:'gold'};
 old.nodes['4,4']={kind:'clear'};const host=realm(112);assert(enableBountifulResources(host));
 const received=annexWorld(host,old);assert(received.ok,received.message);
 const {dx,dy}=host.atlas[0];assert.equal(old.nodes['4,1'].cap,6);
 for(const [y,cap,n] of [[1,6,2],[3,3,1]]){
  const q=resourceNodeAt(host,4+dx,y+dy,{raw:true});assert(q.cap>=2*cap);assert.equal(q.amount,n);
 }
 assert.equal(resourceNodeAt(host,4+dx,4+dy,{raw:true}),null);
}
console.log(`PASS: seed-local stock and caps, ${formerTrees}→${currentTrees} trees across ${seenForest} sampled forest tiles, no new stored water, single-unit yields, regrowth, save and annex migration.`);
