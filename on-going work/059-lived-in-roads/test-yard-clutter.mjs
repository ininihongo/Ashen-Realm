import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=name=>import(pathToFileURL(resolve(process.argv[2]??'docs/realms',name+'.mjs')));
const {createRealm,enableDirector,enableRetribution,advanceRealm,yardPropAt}=await load('sim');
const {setRealmOptions,cellKey,chunkAt,roadAt,wetPlacementTile}=await load('world');
const {addYardProp,drawYardProp}=await load('assets3d'),{RealmMesh}=await load('render3d');
function fixture(stock={}){
 const s=createRealm(6159,6),d=enableDirector(s,{combat:true});
 s.localDialogue=true;enableRetribution(s);
 for(const key of ['nextEvent','nextPioneers','nextWildSurvey','nextCampSeed','nextStrategy'])d[key]=1e6;
 assert(setRealmOptions(s,{visitorRate:0,worldEvents:0,hazards:0,hunger:0,thirst:0}).ok);
 const add=(id,type,flag,x,y,extras={})=>s.buildings[id]={id,type,flag,owner:2,x,y,radius:type==='flag'?.35:1,hp:100,stock:{},qualities:{},queue:[],...extras};
 const f=add('f','flag','f',6.5,4.5),foreign=add('r','flag','r',30.5,4.5),
  store=add('store','store','f',4.5,7,{stock:{food:6,water:6,...stock}}),
  external=add('ext','store','r',30.5,7,{stock:{food:6,water:6,wood:30,stone:30,fiber:30}}),
  tavern=add('tav','tavern','f',9.5,7.2),
  market=add('market','market','f',10.5,3.1),
  worker=s.people.worker={id:'worker',name:'Ash',x:9.5,y:3.5,flag:f.id,job:'store',settled:true,mode:'resident',hp:100,maxHp:100,food:100,water:100,stamina:100,mana:100,pack:{},quality:{},buffs:{},inside:null,bed:false,mealUntil:1e5,nextHit:0};
 s.claims[cellKey(...chunkAt(f.x,f.y))]=f.id;
 for(let y=-8;y<25;y++)for(let x=-8;x<25;x++)s.nodes[cellKey(x,y)]={kind:'clear'};
 return {s,f,store,external,tavern,market,worker};
}
const wait=(s,n,p=()=>false)=>{for(let i=0;i<n*5&&!p();i++)advanceRealm(s,.2,[]);return p();};
{
 const {s,store,worker}=fixture({wood:3,fiber:1});
 delete s.people[worker.id];delete s.buildings.tav;delete s.buildings.market;
 wait(s,12);
 assert(!store.yardClutter&&!s.yardWorks.store,'no labor, no furnishings');
 assert.equal(store.stock.wood,3);assert.equal(store.stock.fiber,1);
 // Roads reserve the four possible placement tiles; no furnishing may
 // occupy the town's street or silently consume its supplies.
 s.people[worker.id]=worker;
 for(let x=2;x<=6;x++)for(let y=5;y<=8;y++)s.roads[cellKey(x,y)]='stone';
 wait(s,12);
 assert(!store.yardClutter&&!s.yardWorks.store);
 assert.equal(store.stock.wood,3);assert.equal(store.stock.fiber,1);
}
{
 const {s,store,external,tavern}=fixture({wood:6,stone:3});
 wait(s,25,()=>!!tavern.yardClutter);
 assert(!store.yardClutter,'no fibre for a cart: foreign stock cannot fund the cart');
 assert.equal(external.stock.fiber,30);
 assert.equal(tavern.yardClutter?.kind,'cookware');
 assert.equal(store.stock.wood,5);assert.equal(store.stock.stone,2);
}
{
 const {s,store,tavern,market,worker}=fixture({wood:8,fiber:3,stone:2});
 wait(s,.2);assert(!store.yardClutter,'does not instantly spawn a cart');
 const job=s.yardWorks.store;assert(job);assert.deepEqual(job.required,{wood:3,fiber:1});
 assert(wait(s,25,()=>!!job.haul),'resident carries materials before assembly');
 assert.equal(store.stock.wood,5);assert.equal(store.stock.fiber,2);
 assert(!store.yardClutter);
 const saved=JSON.parse(JSON.stringify(s)),a=saved.buildings.store;
 assert(wait(saved,60,()=>!!a.yardClutter&&!!saved.buildings.market.yardClutter),'in-progress work reloads and finishes even with no active client');
 const yard=yardPropAt(a);
 assert.equal(yard.kind,'handcart');assert.equal(saved.buildings.tav.yardClutter?.kind,'cookware');
 assert.equal(saved.buildings.market.yardClutter?.kind,'wares');
 assert(!roadAt(saved,Math.floor(yard.x),Math.floor(yard.y)));assert(!wetPlacementTile(saved,yard.x,yard.y));
 assert.equal(saved.buildings.store.stock.wood,2);assert.equal(saved.buildings.store.stock.fiber,1);
 const replica=JSON.parse(JSON.stringify(saved)),b=replica.buildings.store;
 assert.deepEqual(yardPropAt(b),yard);
 b.x+=1.25;b.y-=.25;
 assert(Math.abs(yardPropAt(b).x-yard.x-1.25)<1e-10);
 assert(Math.abs(yardPropAt(b).y-yard.y+.25)<1e-10);
}
{
 const {s,store,worker}=fixture({wood:3,fiber:1});
 assert(wait(s,25,()=>!!s.yardWorks?.store?.haul),'worker picked up full cargo');
 worker.hp=0;
 wait(s,1);
 const packed=Object.values(s.drops).reduce((q,d)=>[q[0]+(d.pack?.wood??0),q[1]+(d.pack?.fiber??0)],[0,0]);
 assert.deepEqual(packed,[3,1],'a canceled yard job recovers exactly the hauled materials without a completed prop');
 assert(!store.yardClutter);assert(!s.yardWorks.store);
}
for(const kind of ['handcart','cookware','wares','ceramics','toolrack','baskets','timber','firewood']){
 const p={x:10.3,y:11.4,angle:.8,kind,variant:.61},mesh=new RealmMesh();
 addYardProp(mesh,p,2.5);
 assert(mesh.values.length>100&&mesh.values.every(Number.isFinite),'valid visible 3D mesh for '+kind);
 const called=new Set(),canvas=new Proxy({}, {get(_target,c){return (...args)=>{assert(args.every(Number.isFinite));called.add(c);};}});
 drawYardProp(canvas,p,80,60,14);
 assert(called.has('save')&&called.has('restore')&&(called.has('fillRect')||called.has('arc')),'valid Classic 2D visual for '+kind);
}
console.log('PASS town clutter: resident supply hauling and timed labor, no foreign/insufficient stock, save/reload and offscreen progression, cancellation conservation, persistent relative offset, valid 2D and 3D visuals');
