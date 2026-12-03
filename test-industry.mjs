import assert from 'node:assert/strict';
import {INDUSTRY_ITEMS,INDUSTRY_RECIPES,produceMarketGoods} from './public/realms/industry.mjs';
import {BUILD,COMMODITIES,itemPrice} from './public/realms/rules.mjs';
import {advanceRealm,applyRealm,createRealm,enableDirector,enableLivingFrontier,industryEarthMaterial} from './public/realms/sim.mjs';
import {gearForgeAction} from './public/realms/gear.mjs';
import {checkoutRealmShop} from './public/realms/shop.mjs';

const create=()=>{const s=createRealm(123,3);enableDirector(s,{combat:true});s.localDialogue=true;return s;};
const make=(s,id,type,x=0,y=0)=>s.buildings[id]={id,type,x,y,radius:BUILD[type][2],flag:'flag',hp:100,stock:{},qualities:{},queue:[]};
function inputMap(a){return Object.fromEntries(Object.entries(a).filter(([,n])=>n>0));}
assert(Object.keys(INDUSTRY_ITEMS).every(k=>COMMODITIES.includes(k)&&itemPrice(k)>0));
for(const [key,rec] of Object.entries(INDUSTRY_RECIPES)){
 assert(COMMODITIES.includes(key)&&itemPrice(key)>0);
 assert(BUILD[rec.station]&&rec.seconds>0);
 assert(Object.keys(rec.inputs).length&&Object.keys(rec.inputs).every(k=>COMMODITIES.includes(k)));
 // Run every declared recipe through the exact authoritative action.
 let s=create(),p=s.players[2],b=make(s,'work',rec.station);
 const act=(mode,item)=>applyRealm(s,2,{action:'industry',id:'work',mode,item});
 p.pack={...rec.inputs};p.inside=null;
 assert.equal(act('start',key).ok,false,'outdoors denied');
 p.inside='work';p.houseHeight=1;
 assert.equal(act('start',key).ok,false,'wrong floor denied');
 p.houseHeight=0;
 assert.equal(act('start',key).ok,true,`start ${key}`);
 assert.deepEqual(inputMap(p.pack),{},'every input committed once');
 assert.equal(act('start',key).ok,false,'cannot begin a second batch');
 assert.equal(act('claim').ok,false,'no premature claim');
 s.players[3]={...s.players[1],id:'guest',role:3,inside:'work',pack:{...rec.inputs}};
 assert.equal(applyRealm(s,3,{action:'industry',id:'work',mode:'start',item:key}).ok,true,'multiplayer guest can make an independent batch');
 s=JSON.parse(JSON.stringify(s));p=s.players[2];
 s.time+=rec.seconds;
 assert.equal(act('claim').ok,true,`claim ${key}`);
 assert.equal(p.pack[key],rec.count);
 assert.equal(act('claim').ok,false,'no duplicate output after a save');
}
{
 const s=create(),p=s.players[2],b=make(s,'work','smith');
 p.inside='work';p.pack={ironBar:1};
 assert.equal(gearForgeAction(s,p,b,{action:'gearPart',part:'blade',material:'refined'}).ok,true);
 assert.equal(p.pack.ironBar,undefined,'refined parts consume manufactured goods');
 p.pack.bread=1;p.food=0;
 assert.equal(applyRealm(s,2,{action:'eat',item:'bread'}).ok,true);
 assert.equal(p.food,46);
}
{
 const stock={wood:25,ore:20,sand:10,water:12,ash:10,grain:15};
 produceMarketGoods('city',stock);
 assert((stock.ironBar>0||stock.ironFittings>0)&&stock.glass>0,'merchant output requires manufacturing inputs');
 assert(stock.ore<20&&stock.sand<10&&stock.wood<25);
 const empty={};produceMarketGoods('city',empty,999);assert.deepEqual(empty,{},'cannot create goods without ingredients');
 const s=create(),p=s.players[2];const market=make(s,'shop','market');
 p.inside=market.id;p.pack={gold:400,grain:3};
 s.director.towns.city={flag:'flag'};s.known.city={stock:{...stock,gold:400}};
 const r=checkoutRealmShop(s,p,{id:'city',draft:{buy:{glass:1},sell:{grain:2}},quote:{buy:{glass:7},sell:{grain:2}}},(_,k)=>itemPrice(k));
 assert.equal(r.ok,true);assert.equal(p.pack.glass,1);assert.equal(p.pack.grain,1);
}
{
 const s=create(),p=s.players[2],b=make(s,'work','joinery');
 p.inside='work';p.pack={wood:3};
 assert.equal(applyRealm(s,2,{action:'industry',id:b.id,mode:'start',item:'plank'}).ok,true);
 b.hp=0;p.inside=null;
 assert.equal(applyRealm(s,2,{action:'industry',mode:'recover'}).ok,true);
 assert.equal(p.pack.wood,3);
 assert.equal(applyRealm(s,2,{action:'industry',mode:'recover'}).ok,false);
}
{
 const s=create(),p=s.players[2];let site;
 for(let y=-150;y<150&&!site;y++)for(let x=-150;x<150;x++){
  const material=industryEarthMaterial(s,x,y);
  if(material==='sand'){site={x,y};break;}
 }
 assert(site,'reachable type of coastline raw material');
 Object.assign(p,{x:site.x+.5,y:site.y+.5,pack:{}});
 const prior=Object.values(s.tileEarth??{}).reduce((a,b)=>a+b,0);
 const r=applyRealm(s,2,{action:'earth',mode:'collectMaterial',item:'sand',...site});
 assert.equal(r.ok,true,r.message);assert.equal(p.pack.sand,1);
 assert.equal(Object.values(s.tileEarth).reduce((a,b)=>a+b,0),prior-1,'one ground layer is removed even when a neighbor caves in');
}
{
 const s=create(),flag=make(s,'flag','flag',5,5),yard=make(s,'join','joinery',-1.5,-1.5);
 const n=s.people.joiner={id:'joiner',x:yard.x,y:yard.y,inside:yard.id,flag:flag.id,job:yard.id,settled:true,hp:100,
  pack:{wood:3},mealUntil:300,quality:{},buffs:{},mode:'resident'};
 // Work from carried supplies. At the instant production finishes, saved
 // stock belongs to the worker and a journal/task reset cannot erase it.
 for(let i=0;i<124&&!n.industryCargo;i++)advanceRealm(s,.2,[]);
 assert(n.industryCargo,'worker completes a physical batch');
 const {item,amount}=n.industryCargo;
 assert.equal(n.pack[item],amount);
 n.task=null;
 for(let i=0;i<120&&n.industryCargo;i++)advanceRealm(s,.2,[]);
 assert.equal(n.industryCargo,undefined);
 assert.equal(Object.values(s.drops).filter(d=>d.pack[item]).reduce((sum,d)=>sum+d.pack[item],0),amount);
 assert.equal(n.civic.payDue,1);
}
{
 const s=createRealm(123,4);enableDirector(s,{combat:true});s.localDialogue=true;
 assert(enableLivingFrontier(s));
 advanceRealm(s,.5,[2]);
 assert(Object.values(s.director.towns).some(t=>t.structures.some(id=>s.buildings[id].type==='joinery')));
}
console.log('PASS: every workshop recipe consumes inputs and survives reload, guest orders stay independent, refined gear and meals use goods, merchant stocks and trade conserve materials, ruined orders recover once, raw sand depletes terrain, and NPC batches survive task reset and deliver on foot, and gen-4 settlements have working shops.');
