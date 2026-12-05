import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const from=p=>import(pathToFileURL(resolve(process.argv[2]??'pages/realms',p+'.mjs')));
const {createRealm,enableDirector,applyRealm}=await from('sim');
const {enableOceanCycle}=await from('hydrology');
const {baseNode,resourceNodeAt,enableBountifulResources,terrain,hash,waterAt,waterCapacity,oceanWaterAvailable,drawOceanWater,annexWorld}=await from('world');
const {resourceVisualScale}=await from('assets3d');
const original=createRealm(59123,5);enableDirector(original);enableOceanCycle(original);
const rich=structuredClone(original);
assert(enableBountifulResources(rich));assert(!enableBountifulResources(rich));
assert.deepEqual(rich.nodes,original.nodes);
let forest=0,old=0,now=0;
const sizes={},remaining={};
for(let i=0;i<26000;i++){
 const x=Math.floor(hash(891,i,14,78)*6000)-3000,y=Math.floor(hash(189,i,15,79)*6000)-3000;
 const a=baseNode(original,x,y),b=baseNode(rich,x,y);
 if(terrain(original,x,y)==='forest'){forest++;old+=Number(a==='tree');now+=Number(b==='tree');}
 else assert.equal(a,b);
 if(a)assert.equal(a,b);
 if(!a||a==='spring')continue;
 const stock=resourceNodeAt(rich,x,y,{raw:true}),baseline=resourceNodeAt(original,x,y,{raw:true});
 assert(stock.cap>=2*baseline.cap);assert(stock.amount>0&&stock.amount<stock.cap);
 (sizes[a]??=new Set()).add(stock.cap);(remaining[a]??=new Set()).add(stock.amount);
 if(a==='bush')assert(stock.food>0&&stock.fiber>0);
}
assert(now>old*1.3);
for(const k of ['tree','bush','stone'])assert(sizes[k].size>1&&remaining[k].size>1,k);
{
 const s=structuredClone(original),p=s.players[2];
 s.nodes['4,1']={kind:'tree',cap:5,amount:2,ready:0,growAt:s.time+9,growEvery:12};
 s.nodes['4,2']={kind:'bush',cap:5,amount:2,fiberReserve:2,ready:0,growAt:s.time+9,growEvery:12};
 s.nodes['4,3']={kind:'stone',cap:3,amount:1};s.nodes['4,4']={kind:'clear'};
 s.nodes['3,4']={kind:'stump',cap:6,regrows:true,ready:s.time+95};
 s.nodes['3,5']={kind:'stump',cap:6,regrows:true,ready:s.time-100};
 s.nodes['2,4']={kind:'spring'};
 assert(drawOceanWater(s,7));s.waterFeeds['2,4']=7;
 const read=(x,y)=>resourceNodeAt(s,x,y,{raw:true});
 const rows=[[4,1],[4,2],[4,3],[3,4],[3,5]];
 const before=rows.map(q=>read(...q)),reserve=oceanWaterAvailable(s);assert(enableBountifulResources(s));
 for(const [i,k] of rows.entries()){const q=read(...k);assert(q.cap>=2*before[i].cap);assert.equal(q.amount,before[i].amount);}
 assert.equal(read(3,4).ready,before[3].ready);assert.equal(read(4,4),null);
 assert.equal(read(4,2).food,0);assert.equal(read(4,1).growAt,before[0].growAt);
 assert.equal(waterAt(s,2,4),7);assert(waterCapacity(s,2,4)>=42);assert.equal(oceanWaterAvailable(s),reserve);
 assert.equal(waterAt(s,2,5),0);
 const clone=structuredClone(s);assert(!enableBountifulResources(clone));assert.deepEqual(resourceNodeAt(clone,4,1,{raw:true}),read(4,1));
 Object.assign(p,{x:4.5,y:1.5,pack:{}});
 const result=applyRealm(s,2,{action:'gather',target:'4,1'});
 assert(result.ok,result.message);assert.equal(p.pack.wood,1);
 s.time+=10000;assert.equal(read(4,1).amount,read(4,1).cap);assert.equal(read(4,2).food,0);
 assert.equal(read(4,3).amount,1);assert(resourceVisualScale(read(4,1))>resourceVisualScale(before[0]));
}
{
 const source=createRealm(925,5);source.nodes['4,1']={kind:'tree',cap:6,amount:2,ready:0,growAt:400,growEvery:80};
 source.nodes['4,3']={kind:'stone',cap:3,amount:1};
 const host=structuredClone(rich);const outcome=annexWorld(host,source);assert(outcome.ok,outcome.message);
 const {dx,dy}=host.atlas[0];
 for(const [y,cap,n] of [[1,6,2],[3,3,1]]){
  const q=resourceNodeAt(host,4+dx,y+dy,{raw:true});assert(q.cap>=2*cap);assert.equal(q.amount,n);
 }
 assert.equal(source.nodes['4,1'].cap,6);
}
console.log(`PASS: browser edition's seeded capacity, ${old}→${now} trees across ${forest} forest tiles, stock timing, depleted records, annexes and finite springs.`);
