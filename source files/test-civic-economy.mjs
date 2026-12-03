import assert from 'node:assert/strict';
import {createRealm,enableDirector,applyRealm,advanceRealm} from './public/realms/sim.mjs';
import {DAY} from './public/realms/world.mjs';
import {gearEquippedItem} from './public/realms/gear.mjs';
import {assignCivicMerchant,buyCivicStall,buyCivicSmithGear,civicEat,civicForgeOutput,civicSmithSale,civicWork,defineMarketZone,insideMarketZone,maybeCivicSmithOrder,sweepCivicResidents,tickCivicResident} from './public/realms/civic-economy.mjs';

const points=[{x:2.5,y:7.5},{x:7.5,y:7.5},{x:7.5,y:12.5},{x:2.5,y:12.5}];
function fixture(){
 const s=createRealm(123,3);enableDirector(s);s.localDialogue=true;
 const structure=(id,type,x,y,stock={})=>({id,type,x,y,flag:'flag',hp:100,radius:1,stock,qualities:{},queue:[],nextVisitor:10_000});
 s.buildings={
  flag:{...structure('flag','flag',2.5,5.5),owner:2},
  store:structure('store','store',-1.5,4.5,{food:14,water:14,wood:15,ore:14,fiber:6,stone:6}),
  bank:structure('bank','bank',-4.5,4.5,{gold:40}),
  smith:structure('smith','smith',-7.5,4.5),
  home:structure('home','tent',-1.5,8.5)
 };
 for(const k of ['0,0','-1,0'])s.claims[k]='flag';
 const make=(id,x,y,job=null)=>({id,name:id,x,y,job,home:'home',flag:'flag',hp:100,settled:true,pack:{},quality:{},civic:{purse:{}},food:90,water:90,mealUntil:10_000});
 s.people={vendor:make('vendor',2.5,6),banker:make('banker',-4.5,3,'bank'),smithy:make('smithy',-7.5,3,'smith'),customer:make('customer',1.5,4,'store')};
 Object.assign(s.players[2],{x:2.5,y:5.5,inside:null,pack:{gold:100}});
 return s;
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const h={walk:(s,n,p)=>{if(dist(n,p)>.14){n.x=p.x;n.y=p.y;n.inside=p.id??null;return false;}return true;},
 atBuilding:b=>({x:b.x+.75,y:b.y}),
 freeAt:(s,b,k)=>b.stock[k]??0,
 price:(s,k)=>({food:3,water:2,wood:4,hatchet:11,sword:17,leathers:13})[k]??2,
 note:(s,event,data)=>(s.testJournal??=[]).push({event,...data})};
function cycle(s,id,step=.65){
 s.time+=step;
 const n=s.people[id],f=s.buildings[n.flag],b=s.buildings[n.job];
 return tickCivicResident(s,n,f,b,.2,h);
}
function gold(s){
 const all=[...Object.values(s.players).map(n=>n.pack),...Object.values(s.buildings).map(b=>b.stock)];
 for(const n of Object.values(s.people))all.push(n.pack,n.civic?.purse,n.civic?.bankCargo,n.civicStall?.till);
 return all.reduce((n,b)=>n+(b?.gold??0),0);
}

{
 const s=fixture(),p=s.players[2],v=s.people.vendor,bank=s.buildings.bank,store=s.buildings.store;
 assert.equal(defineMarketZone(s,p,'flag',[points[0],points[2],points[1],points[3]]).ok,false);
 assert.equal(defineMarketZone(s,p,'flag',[...points.slice(0,3),{x:17.5,y:10.5}]).ok,false);
 assert.equal(defineMarketZone(s,{...p,role:3},'flag',points).ok,false);
 const zone=defineMarketZone(s,p,'flag',points);assert(zone.ok,zone.message);
 assert(insideMarketZone(points,4,10)&&!insideMarketZone(points,0,10));
 assert.equal(assignCivicMerchant(s,p,v).ok,true);
 const original=gold(s);
 cycle(s,'vendor');assert.equal(v.civicStall.phase,'fetch');assert.equal(store.stock.food,14,'supplier not touched before reaching depot');
 for(let i=0;i<18&&v.civicStall.phase!=='open';i++)cycle(s,'vendor');
 assert.equal(v.civicStall.phase,'open');assert.equal(store.stock.food,2);assert.equal(v.civicStall.stock.food,12);
 assert.equal(buyCivicStall(s,p,'vendor','food',h).ok,false,'player cannot trade remotely');
 Object.assign(p,{x:v.x+.3,y:v.y,inside:null});
 for(let i=0;i<5;i++)assert.equal(buyCivicStall(s,p,'vendor','food',h).ok,true);
 assert.equal(v.civicStall.units,5);assert.equal(v.civicStall.till.gold,15);
 const customer=s.people.customer;customer.civic.purse={gold:10};incrementBank(bank,-10);
 cycle(s,'customer');assert.equal(customer.civic.purse.gold,10,'customer must walk to booth');
 cycle(s,'customer');assert.equal(customer.civic.purse.food,1);assert.equal(customer.civic.purse.gold,7);assert.equal(v.civicStall.units,6);
 civicWork(s,customer,4);assert.equal(customer.civic.payDue,4);
 s.time=137;
 cycle(s,'customer');assert.equal(customer.civic.purse.gold,7,'wages do not teleport into the purse');
 cycle(s,'customer');assert.equal(customer.civic.purse.gold,11);assert.equal(customer.civic.payDue,0);
 cycle(s,'customer');assert.equal(customer.civic.purse.gold,11,'same earned tasks cannot be paid twice');
 for(let i=0;i<20&&v.civicStall;i++)cycle(s,'vendor');
 assert.equal(v.civicStall,undefined);assert.equal(v.civic.purse.gold,1);assert.equal(v.civic.marketRemainder,2);
 assert.equal(store.stock.food,8,'unsold stock is physically returned');
 assert.equal(bank.stock.gold,43,'market remits every gold beyond one-per-four commission');
 assert.equal(gold(s),original);
 const save=JSON.parse(JSON.stringify(s));cycle(save,'vendor');assert.equal(gold(save),original);
}
{
 const s=fixture(),p=s.players[2],n=s.people.vendor,stock=s.buildings.store.stock;
 assert(defineMarketZone(s,p,'flag',points).ok&&assignCivicMerchant(s,p,n).ok);
 const reserved={...h,freeAt:(_s,b,k)=>k==='food'?Math.max(0,b.stock.food-11):b.stock[k]??0};
 for(let i=0;i<12;i++){
  s.time+=.65;
  tickCivicResident(s,n,s.buildings.flag,null,.2,reserved);
 }
 assert.equal(stock.food,11);assert.equal(n.civicStall.stock.food,3);
}
function incrementBank(b,n){b.stock.gold+=n;}
{
 const s=fixture(),p=s.players[2],n=s.people.smithy,b=s.buildings.smith,bank=s.buildings.bank;
 const order=maybeCivicSmithOrder(s,n,b,h);assert(order?.civic&&Object.keys(order.req).length);
 assert.equal(civicForgeOutput(s,n,b,order),false,'shelf stock requires supplied materials');
 order.loaded={...order.req};
 assert.equal(civicForgeOutput(s,n,b,order),true);
 const first=Object.values(b.civicGear)[0];
 b.civicForge.completed=17;
 assert.equal(civicForgeOutput(s,n,b,order),true);
 const second=Object.values(b.civicGear).find(q=>q.id!==first.id);
 assert(second.rarity>first.rarity&&second.maxDurability>first.maxDurability);
 Object.assign(p,{x:b.x,y:b.y,inside:b.id});
 const original=gold(s),costA=h.price(s,first.kind)+first.rarity*3,costB=h.price(s,second.kind)+second.rarity*3;
 assert(buyCivicSmithGear(s,p,b,first.id,h).ok);
 assert(buyCivicSmithGear(s,p,b,second.id,h).ok);
 assert(!Object.keys(b.civicGear).length);
 assert.equal(p.gearItems[first.id].durability,first.maxDurability);
 assert.equal(civicSmithSale(s,{type:'store'},100),undefined);
 assert.equal(b.civicTaxDue,Math.floor((costA+costB)/4));
 const due=b.civicTaxDue;
 s.time=137;cycle(s,'banker');
 assert.equal(bank.stock.gold,40);assert.equal(b.civicTaxDue,due);
 cycle(s,'banker');assert.equal(bank.stock.gold,40);assert.equal(s.people.banker.civic.bankCargo.gold,due);
 assert.equal(b.stock.gold,costA+costB-due);
 cycle(s,'banker');cycle(s,'banker');
 assert.equal(bank.stock.gold+(s.people.banker.civic.purse.gold??0),40+due);
 assert.equal(gold(s),original);
 const buyer=s.people.customer;
 buyer.civic.purse={gold:80};
 b.stock.hatchet=1;b.qualities.hatchet=3;s.time=DAY+30;
 cycle(s,'customer');cycle(s,'customer');
 assert.equal(gearEquippedItem(buyer,'weapon'),null,'tools keep an independent slot');
 // With no tool-specific job, the resident instead looks for weapons.
 const replacement={...buyer,job:'smith',civic:{purse:{gold:20}},gearItems:{},gearEquipped:{}};
 assert.equal(civicEat(s,replacement),false);
 replacement.householdGoods={food:1,water:1};
 assert.equal(civicEat(s,replacement),true);assert.equal(replacement.civic.purse.gold,20);
}
{
 const s=fixture(),n=s.people.vendor,q=n.civicStall={x:2,y:3,phase:'open',stock:{food:3},till:{gold:4},units:2};
 const drops=[];
 n.unit={kind:'melee'};sweepCivicResidents(s,(_s,_n,pack)=>drops.push(pack));
 assert.equal(q.phase,'rehouse');assert.equal(drops.length,0);
 s.time+=2.1;n.hp=0;sweepCivicResidents(s,(_s,_n,pack)=>drops.push(pack));
 assert.deepEqual(drops,[{food:3,gold:4}]);assert.equal(n.civicStall,undefined);
 s.time+=2.1;sweepCivicResidents(s,(_s,_n,pack)=>drops.push(pack));assert.equal(drops.length,1);
}
{
 const s=fixture(),p=s.players[2];
 const zone=applyRealm(s,p.role,{action:'marketZone',flag:'flag',points});
 assert(zone.ok,zone.message);
 assert(assignCivicMerchant(s,p,s.people.vendor).ok);
 advanceRealm(s,1,[]);
 assert(s.people.vendor.civicStall,'the authoritative realm tick dispatches the new merchant, not the automatic watch');
 assert(!applyRealm(s,p.role,{action:'civicStallBuy',id:'vendor',item:'food'}).ok,'booking does not buy from an unopened stall');
 advanceRealm(s,26,[]);
 const v=s.people.vendor;assert.equal(v.civicStall.phase,'open','worker walks to warehouse then pitches tent');
 Object.assign(p,{x:v.x+.3,y:v.y,inside:null});
 for(let i=0;i<4;i++)assert(applyRealm(s,p.role,{action:'civicStallBuy',id:'vendor',item:'food'}).ok);
 s.time=137;advanceRealm(s,18,[]);
 assert(!v.civicStall&&v.civic.purse.gold===1,'worker walks through bank door, settles till and receives commission');

}
console.log('PASS: validated market geometry and authority, reserve-aware merchant stock, physical sale and nightly deposit, item-count commissions, real wages and gold conservation, rarity-based forge stock, smith tax pickup, and saved civic state.');
