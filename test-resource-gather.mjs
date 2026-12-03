import assert from 'node:assert/strict';
import {createRealm,enableDirector,applyRealm,advanceRealm} from './public/realms/sim.mjs';
import {cellKey,chunkAt,resourceNodeAt,nodeAt,distance,setRealmOptions,waterAt} from './public/realms/world.mjs';

function fixture(){
 const s=createRealm(123,3),d=enableDirector(s);
 s.localDialogue=true;
 setRealmOptions(s,{worldEvents:0,raidFrequency:0,townGrowth:0,diplomacy:0,expeditions:0,visitorRate:0,hazards:0,rainfall:0,seasonalGrowth:0});
 d.lastSurvey=d.nextEvolution=d.nextCampSeed=d.nextPioneers=1e8;
 const p=s.players[2];Object.assign(p,{x:5.5,y:1.5,inside:null,pack:{}});
 for(let y=-25;y<=27;y++)for(let x=-25;x<=27;x++)s.nodes[cellKey(x,y)]={kind:'clear',ready:0};
 return [s,p];
}
function ok(s,a){const r=applyRealm(s,2,a);assert(r.ok,r.message);return r;}
const gather=(s,target,mode)=>ok(s,{action:'gather',target,mode});
const clone=x=>JSON.parse(JSON.stringify(x));
const node=(kind,amount,cap=amount)=>({kind,cap,amount,ready:0,growAt:200,growEvery:32});
const elapsed=(s,n)=>advanceRealm(s,n,[],true);
function building(s,id,type,x,y){
 const b=s.buildings[id]={id,flag:'flag',type,x,y,hp:100,radius:.8,stock:{},qualities:{},queue:[],nextVisitor:1e8};
 if(type==='flag')b.owner=2;
 return b;
}
function citizen(s,id,x,y,job=null){
 return s.people[id]={id,name:id,x,y,flag:'flag',job,settled:true,hp:100,pack:{},quality:{},buffs:{},mealUntil:1e8};
}
{
 const [s,p]=fixture();
 const key='4,1',revision=s.mapRevision;
 s.nodes[key]=node('bush',6);
 const fruit=resourceNodeAt(s,4,1);assert.equal(fruit.food,4);assert.equal(fruit.fiber,2);
 assert(!applyRealm(s,2,{action:'gather',target:key,mode:'seed'}).ok,'no legacy shortcut skips bush stages');
 for(let i=1;i<=4;i++){
  gather(s,key,i===1?'fiber':undefined);
  assert.equal(p.pack.food,i,'even a legacy fiber action picks fruit first');
  assert.equal(p.pack.fiber??0,0);
 }
 assert.equal(s.mapRevision,revision,'stripped bushes remain standing');
 const reloaded=clone(s),hero=reloaded.players[2];
 reloaded.time+=1000;
 const stripped=resourceNodeAt(reloaded,4,1);
 assert.equal(stripped.food,0,'bare stems cannot regrow berries across reload');
 assert.equal(stripped.fiber,2);
 const noFruit=applyRealm(reloaded,2,{action:'gather',target:key,mode:'food'});
 assert(!noFruit.ok,'a food worker does not spend time harvesting empty stems');
 assert.equal(resourceNodeAt(reloaded,4,1).amount,2);
 gather(reloaded,key);
 assert.equal(hero.pack.fiber,1);assert.equal(nodeAt(reloaded,4,1),'bush');
 gather(reloaded,key);
 assert.equal(hero.pack.fiber,2);assert.equal(nodeAt(reloaded,4,1),'clear');
 assert.equal(reloaded.mapRevision,revision+1);
}
{
 const [s,p]=fixture();
 s.nodes['3,1']={kind:'spring',ready:0};
 p.x=4.5;const water=waterAt(s,3,1);gather(s,'3,1','scoop');
 assert.equal(waterAt(s,3,1),water-1);assert.equal(p.pack.water,1);p.pack={};p.x=5.5;
 s.nodes['4,1']=node('tree',3,5);
 const revision=s.mapRevision??0;
 gather(s,'4,1','cut');assert.deepEqual(p.pack,{wood:1});
 assert.equal(resourceNodeAt(s,4,1).amount,2);
 assert.equal(s.nodes['4,1'].growAt,200);
 assert.equal(s.mapRevision??0,revision,'harvesting one unit does not invalidate terrain');
 gather(s,'4,1');gather(s,'4,1','cut');
 const stump=s.nodes['4,1'];assert.deepEqual(p.pack,{wood:3});
 assert(stump.regrows&&stump.fellAt===s.time&&stump.fallX<0);
 assert.equal(nodeAt(s,4,1),'stump');assert.equal(s.mapRevision,revision+1);
 assert(!applyRealm(s,2,{action:'gather',target:'4,1',mode:'uproot'}).ok);
 const kept=clone(s);kept.time=stump.ready+.1;elapsed(kept,.7);
 assert.equal(kept.nodes['4,1'].kind,'tree');
 assert.equal(resourceNodeAt(kept,4,1).amount,1);
 assert.equal(resourceNodeAt({...kept,time:kept.time+60},4,1).amount,2);
 s.time=stump.fellAt+1.8;gather(s,'4,1','uproot');
 s.time=stump.ready+100;assert.equal(nodeAt(s,4,1),'clear','uprooted tree cannot return after reload');
 assert.equal(nodeAt(clone(s),4,1),'clear');
 s.nodes['4,1']={...node('bush',2,4),growAt:s.time+32};s.nodes['4,2']=node('stone',3,3);
 gather(s,'4,1');gather(s,'4,1','fiber');assert.equal(p.pack.food,1);assert.equal(p.pack.fiber,1);
 assert.equal(nodeAt(s,4,1),'clear');
 for(let i=1;i<=3;i++){gather(s,'4,2','haul');assert.equal(p.pack.stone,i);}
 assert.equal(nodeAt(s,4,2),'clear');
 assert(!applyRealm(s,2,{action:'gather',target:'4,1'}).ok);
}
{
 const [s,p]=fixture();
 building(s,'flag','flag',.5,.5);
 const hut=building(s,'hut','gatherer',.5,5.5),wood=building(s,'wood','lumber',.5,-4.5);
 const n=citizen(s,'gatherer',1.5,5.5,hut.id),forester=citizen(s,'forester',1.5,-4.5,wood.id);
 s.nodes['3,5']={kind:'spring',ready:0};
 s.nodes['2,7']=node('bush',6,6);
 s.nodes['4,-5']=node('tree',4,5);
 s.nodes['3,-4']={kind:'stump',ready:0};
 for(const [x,y] of [[3,5],[2,7],[4,-5]])s.claims[cellKey(...chunkAt(x,y))]='flag';
 const total=waterAt(s,3,5);
 for(let i=0;i<240&&!Object.values(s.drops).some(d=>d.pack.food&&d.pack.water);i++)elapsed(s,.25);
 const supply=Object.values(s.drops).find(d=>d.pack.food&&d.pack.water);
 assert(supply&&distance(supply,hut)<2,'gatherer carries both food and finite water back to the hut');
 assert(supply.pack.water<=total,'gatherers do not mint extra water');
 assert.equal(n.civic.payDue,supply.pack.water+supply.pack.food);
 assert.equal(resourceNodeAt(s,2,7)?.food,0);
 for(let i=0;i<80;i++)elapsed(s,.25);
 assert.equal(resourceNodeAt(s,2,7)?.fiber,2,'provisioners avoid fiber-only bushes');
 assert(!Object.values(s.drops).some(d=>d.pack.fiber));
 assert.equal(s.nodes['4,-5'].kind,'stump');assert.equal(s.nodes['3,-4'].kind,'stump','forester does not uproot existing stump');
 assert(!Object.values(s.nodes).some(q=>q.kind==='sapling'),'foresters no longer plant saplings');
 assert(Object.values(s.drops).some(d=>d.pack.wood===4&&distance(d,wood)<2));
}
{
 const [s,p]=fixture();
 building(s,'flag','flag',.5,.5);
 const n=citizen(s,'citizen',4.4,1.5);
 const pt={x:n.x,y:n.y};
 ok(s,{action:'speak',id:n.id});
 elapsed(s,1);assert.deepEqual({x:n.x,y:n.y},pt);assert(n.aimX>.99);
 p.x=n.x;p.y=n.y+1.4;
 elapsed(s,.4);assert(n.aimY>.99,'citizen follows the speaker with their eyes without walking');
 assert(n.talking?.role===2);
 ok(s,{action:'endSpeak',id:n.id});
 elapsed(s,1);assert(distance(n,pt)>.2,'closing the conversation returns worker movement');
}
console.log('PASS: staged food then fiber and permanent depletion, renewable stock timers, regrowing/uprooted stumps, finite food/water runs, forester felling and conversation holds.');
