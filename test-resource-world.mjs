import assert from 'node:assert/strict';
import {annexWorld,baseNode,cellKey,nodeAt,resourceAt,resourceNodeAt,SIDE} from './public/realms/world.mjs';
import {createRealm,enableDirector} from './public/realms/sim.mjs';
const realm=(seed,time=0)=>{const s=createRealm(seed,3);enableDirector(s);s.time=time;return s;};
const types=['tree','bush','stone'];
for(const seed of [123,456,789]){
 const s=realm(seed),counts={},near={},seam={},caps={};
 for(let y=-48;y<48;y++)for(let x=-48;x<48;x++){
  const kind=baseNode(s,x,y);
  if(!types.includes(kind))continue;
  counts[kind]=(counts[kind]??0)+1;
  const n=resourceNodeAt(s,x,y,{raw:true});
  assert.equal(n.kind,kind);
  (caps[kind]??=new Set()).add(n.cap);
  for(const [dx,dy] of [[1,0],[0,1]])if(baseNode(s,x+dx,y+dy)===kind){
   near[kind]=(near[kind]??0)+1;
   if(dx&&(x+1)%SIDE===0||dy&&(y+1)%SIDE===0)seam[kind]=(seam[kind]??0)+1;
  }
 }
 for(const kind of types){
  assert(near[kind]>=counts[kind]*.85,`most ${kind} appears in substantial bunches`);
  assert(seam[kind]>5,`${kind} does not get cut off by chunk borders`);
  assert(caps[kind].size>=4,`${kind} has varied capacity`);
 }
 assert(!Object.keys(s.nodes).length,'generation and passive growth allocate no save records');
}
{
 const s=realm(123,0),read=(x,y)=>resourceNodeAt(s,x,y,{raw:true});
 const tree=read(3,1),food=read(-3,1),rock=read(4,3);
 assert.equal(tree.kind,'tree');assert.equal(food.kind,'bush');assert.equal(rock.kind,'stone');
 assert(tree.amount<tree.cap||food.amount<food.cap);
 s.nodes['3,1']={kind:'tree',amount:1,cap:5,growAt:30,growEvery:10};
 s.nodes['-3,1']={kind:'bush',amount:2,cap:5,growAt:30,growEvery:6};
 s.nodes['4,3']={...rock,amount:1};
 s.time=29;
 assert.equal(read(3,1).amount,1);assert.equal(read(-3,1).amount,2);
 const same=JSON.parse(JSON.stringify(s));
 assert.deepEqual(read(3,1),resourceNodeAt(same,3,1,{raw:true}));
 s.time=32;
 const next=read(3,1);assert.equal(next.amount,2);assert.equal(next.growAt,40);
 assert.equal(read(-3,1).amount,3);
 s.nodes['3,1']={...next,amount:next.amount-1};
 s.time=40;
 assert.equal(read(3,1).amount,2,'harvesting does not reset already accrued growth time');
 s.time=90;
 assert.equal(read(3,1).amount,5);assert.equal(read(3,1).growAt,100,'full nodes do not bank growth time');
 assert.equal(read(-3,1).amount,5);
 assert.equal(read(4,3).amount,1,'stone never refills');
 s.nodes['4,3']={kind:'clear',ready:0};
 s.nodes['-3,1']={kind:'clear',ready:0};
 s.nodes['3,1']={kind:'stump',cap:5,regrows:true,ready:105,fellAt:90,fallX:1,fallY:0};
 s.nodes['4,-1']={kind:'stump',ready:0}; // legacy clearable stump
 assert.equal(read(3,1).fellAt,90);
 s.time=105;
 assert.equal(resourceAt(s,3,1),'tree');
 assert.equal(nodeAt(s,3,1),'tree');
 assert.equal(read(3,1).amount,1);
 assert.equal(read(3,1).cap,5);
 assert.equal(nodeAt(s,4,-1),'stump');
 s.nodes['3,1']={kind:'clear',ready:0};s.time=1000;
 for(const [x,y] of [[3,1],[4,3],[-3,1]])assert.equal(read(x,y),null,'removed nodes do not reappear');
}
{
 const s=realm(123),key=cellKey(3,1);
 s.roads[key]='dirt';
 assert.equal(resourceNodeAt(s,3,1),null);
 assert.equal(resourceNodeAt(s,3,1,{raw:true}).kind,'tree');
}
{
 const host=realm(456,9),guest=realm(123,100);
 guest.nodes['3,1']={kind:'tree',amount:2,cap:5,growAt:125,growEvery:40};
 guest.nodes['4,3']={kind:'stump',cap:7,regrows:true,ready:140,fellAt:99,fallX:1,fallY:0};
 guest.nodes['4,-1']={kind:'stump',cap:6,regrows:true,ready:93,fellAt:0,fallX:0,fallY:1};
 const merger=annexWorld(host,guest);assert(merger.ok,merger.message);
 const {x,y}=merger.offset,read=(i,j)=>resourceNodeAt(host,x+i,y+j,{raw:true});
 assert.equal(read(3,1).growAt-host.time,25);
 assert.equal(read(3,1).amount,2);
 assert.equal(read(4,3).ready-host.time,40);
 assert.equal(read(4,3).fellAt-host.time,-1);
 assert.equal(host.nodes[cellKey(x+4,y-1)].fellAt-host.time,-100,'zero and negative history also preserve their age');
 assert.equal(read(4,-1).kind,'tree','already mature stump stays mature after atlas transfer');
 assert.equal(read(4,-1).cap,6);
}
console.log('PASS: seeded resource patches cross chunk borders, capacity varies, growth survives harvesting and save reload, stone/static depletion and stump regrowth are respected, and atlas clocks stay aligned.');
