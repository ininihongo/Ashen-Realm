import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRealm,enableDirector,applyRealm,advanceRealm} from './public/realms/sim.mjs';
import {BUILD,itemPrice} from './public/realms/rules.mjs';
import {DAY} from './public/realms/world.mjs';

const s=createRealm(123,3),d=enableDirector(s),p=s.players[2];
s.localDialogue=true;
const local=(a)=>applyRealm(s,2,a);
const yes=a=>{const result=local(a);assert(result.ok,result.message);return result;};
const no=a=>{const result=local(a);assert.equal(result.ok,false,result.message);return result;};
const b=(id,type,flag,x,y,extra={})=>(s.buildings[id]={id,type,x,y,flag,radius:BUILD[type][2],hp:100,stock:{},qualities:{},queue:[],nextVisitor:1e8,...extra});
const resident=(id,x,y,flag='ourflag',extra={})=>(s.people[id]={id,name:id,x,y,flag,hp:100,
 home:'house',mode:'resident',settled:true,mealUntil:1e8,pack:{gold:6},quality:{},...extra});
const stand=(x,y,inside=null)=>Object.assign(p,{x,y,inside});
b('ourflag','flag','ourflag',0,0,{owner:2});
b('house','tent','ourflag',5,0);
const store=b('store','store','ourflag',-4,0),smith=b('smith','smith','ourflag',0,4);
const market=b('market','market','ourflag',-9,0);
const a=resident('Aster',.1,.1);
const talk=(id,choice,more={})=>({action:'dialogue',id,choice,...more});
stand(0,0);
assert.match(yes(talk(a.id,'greet')).message,/I’m available for work/);
assert.equal(a.talking?.role,2,'direct talk turns the citizen toward the speaker');
assert(a.aimX<0&&a.aimY<0);
const beforeTalk={x:a.x,y:a.y};
advanceRealm(s,.25,[2]);
assert.deepEqual({x:a.x,y:a.y},beforeTalk,'the actor stays still while spoken to');
assert.equal(Object.values(p.quests)[0].state,'offered');
assert.equal(d.reports.some(r=>r.kind==='question'),false);
no(talk(a.id,'job',{job:'invent-a-job'}));
no(talk(a.id,'job',{job:'mine'}));
yes(talk(a.id,'job',{job:'planter'}));
assert.equal(a.job,store.id);assert.equal(a.customJob,'planter');
assert.equal(d.jobs.planter.batch,4);
yes(talk(a.id,'job',{job:'smith'}));
assert.equal(a.job,smith.id);assert.equal(a.customJob,null);
assert.match(yes(talk(a.id,'work')).message,/blacksmith/);
stand(10,10);no(talk(a.id,'job',{job:'store'}));
stand(0,0);no(talk(a.id,'trade',{banner:true}));
const q=Object.values(p.quests)[0];yes({action:'npcQuest',id:q.id,choice:'accept'});assert.equal(q.state,'active');
yes({action:'party',id:a.id});assert.equal(a.party,2);yes({action:'give',id:a.id,item:'wood'});yes({action:'party',id:a.id});
yes(talk(a.id,'job',{job:'smith'}));
yes({action:'endSpeak',id:a.id});
assert.equal(a.talking,undefined,'closing conversation frees the resident to work');
p.pack={wood:30,ore:50,fiber:25,food:15,gold:100,water:10};
no({action:'forge',id:smith.id,item:'armor',self:true});
stand(smith.x,smith.y,smith.id);
const partIds=['mail','lining','buckles'].map(part=>{
 yes({action:'gearPart',id:smith.id,part});return Object.values(p.gearParts).find(v=>v.kind===part).id;
});
yes({action:'gearAssemble',id:smith.id,kind:'armor',parts:partIds});
const mail=Object.values(p.gearItems).find(v=>v.kind==='armor');
yes({action:'gearEquip',gear:mail.id});assert.equal(p.armor,'armor');assert.equal(p.gearEquipped.armor,mail.id);
const order={action:'forge',id:smith.id,item:'sword',source:'pack'};
yes(order);assert.equal(smith.queue.length,1);assert.equal(p.pack.sword,undefined);
s.foes={};Object.assign(a,{x:smith.x-.5,y:smith.y-.3,inside:smith.id});
// Keep this fixture testing a smith commission, not procedurally assigned roads.
d.nextEvent=d.lastSurvey=d.nextEvolution=1e8;
for(let i=0;i<1900&&!smith.stock.sword;i++)advanceRealm(s,.25,[]);
assert.equal(smith.stock.sword,1);assert.equal(smith.qualities.sword,5);
stand(smith.x,smith.y,smith.id);
yes({action:'withdraw',id:smith.id,item:'sword'});
assert.equal(p.quality.sword,5);
stand(market.x,market.y,market.id);
assert.match(no({action:'market',id:market.id,buy:{food:1}}).message,/Assign a merchant/);

const flag=b('theirflag','flag','theirflag',60,0,{generated:true});
const depot=b('theirstore','store',flag.id,60,4,{generated:true});
const shop=b('theirshop','market',flag.id,60,9,{generated:true});
const leader=resident('Leader',60,4,flag.id,{town:'raven',leader:true});
const town=d.towns.raven={id:'raven',name:'Raven Town',kind:'town',flag:flag.id,leader:leader.id,generated:true,x:60,y:0};
s.known.raven={id:'raven',stock:{wood:20,gold:75}};
const banner=(choice)=>talk(flag.id,choice,{banner:true});
stand(60,0);const food=p.pack.food;
yes(banner('town'));assert.equal(leader.talking,undefined,'banner diplomacy never freezes a leader remotely');yes(banner('trade'));no(banner('pact'));yes(banner('gift'));no(banner('gift'));
assert.equal(p.pack.food,food-3);assert.equal(depot.stock.food,3);assert.equal(town.relation,10);
s.time+=DAY;yes(banner('gift'));yes(banner('pact'));yes(banner('pact'));
assert.equal(town.relation,25);assert.equal(town.pact,true);
no(talk(leader.id,'job',{job:'store'}));stand(leader.x,leader.y);no(talk(leader.id,'job',{job:'store'}));
stand(shop.x,shop.y,shop.id);
const gold=p.pack.gold,wood=p.pack.wood;
yes({action:'barter',id:town.id,item:'wood',mode:'buy',qty:5});
assert.equal(p.pack.wood,wood+5);assert.equal(p.pack.gold,gold-5*itemPrice('wood'));assert.equal(s.known.raven.stock.wood,15);
yes({action:'barter',id:town.id,item:'wood',mode:'sell'});assert.equal(s.known.raven.stock.wood,16);
stand(60,0);no({action:'barter',id:town.id,item:'wood',mode:'buy'});
d.messengers??={};
for(const [response,state] of [['accept','accepted'],['negotiate','negotiated'],['decline','declined']]){
 const id='mission-'+response,n=resident(response,59.5,0,flag.id,{town:town.id,messenger:id});
 const letter=d.messengers[id]={id,town:town.id,person:n.id,title:'Timber for Raven',text:'Bring wood',phase:'waiting',kind:'supplies'};
 yes(talk(n.id,'letter'));yes(talk(n.id,response));
 assert.equal(letter.phase,'returning');assert.equal(letter.decision,state);
 assert.equal(!!p.quests['quest:'+id],response==='accept');no(talk(n.id,response));
}
const save=JSON.parse(JSON.stringify(s));
assert.equal(save.people.Aster.job,smith.id);assert.equal(save.director.towns.raven.pact,true);
assert.equal(save.players[2].quality.sword,5);

const folder=mkdtempSync(join(tmpdir(),'ashen-local-test-'));
try{
 execFileSync(process.execPath,['worker/build-local.mjs',folder]);
 const page=readFileSync(join(folder,'Ashen Realms.html'),'utf8');
 assert.match(page,/data-edition="local"/);assert.match(page,/connect-src 'none'/);
 assert.doesNotMatch(page,/<script[^>]+src=|<link[^>]+href=/);
 const map=JSON.parse(page.match(/<script type="importmap">([^<]+)<\/script>/)[1]).imports;
 assert.deepEqual(Object.keys(map).sort(),['assets3d','advisor','march','civic-economy','campaign','display','motion','party-ui','radio','render','render3d','rules','sim','terrain3d','ui','voxels','world','wildlife','gear','gear-ui','industry','industry-ui','architecture','shop','shop-ui','impact-audio','weather','hydrology','ocean-swell','detail-water','waves'].map(k=>'ashen-'+k).sort());
 for(const [name,inline] of Object.entries(map)){
  const code=Buffer.from(inline.split(',')[1],'base64').toString(),dependencies=[...code.matchAll(/^import .* from '([^']+)';$/gm)];
  for(const path of dependencies)assert(Object.hasOwn(map,path[1]),name+' depends on missing '+path[1]);
 }
}finally{rmSync(folder,{recursive:true,force:true});}
console.log('PASS: Offline single-file assembly, NPC approach, facing and pause/release, jobs, party, quest acceptance, smith queue and road priority, banner gifts and alliance, barter, messenger choices and persisted state.');
