import assert from 'node:assert/strict';
import {createRealm,enableDirector,realmTradePrice,applyRealm} from './public/realms/sim.mjs';
import {checkoutRealmShop,inspectRealmShop,newShopDraft,realmShopStock} from './public/realms/shop.mjs';
import {createRealmShopDraft,installRealmShop,moveRealmShopStack,renderRealmShop} from './public/realms/shop-ui.mjs';

function counter(){
 const s=createRealm(51,3),d=enableDirector(s),p=s.players[2];
 const t=d.towns.raven={id:'raven',name:'Raven <Market>',flag:'raven-banner',x:50,y:0,generated:true};
 const b=s.buildings.counter={type:'market',flag:t.flag,id:'counter',generated:true,hp:90,x:50,y:0};
 Object.assign(p,{inside:b.id,x:50,y:0});
 p.pack={food:6,water:3,gold:15};p.weapon=null;
 const stock=s.known.raven={...t,stock:{wood:9,ore:2,stone:8,gold:10}};
 return {s,p,t,b,stock:stock.stock};
}
const send=(s,a)=>applyRealm(s,2,{action:'shopCheckout',...a});
const action=(draft,quote)=>({action:'shopCheckout',id:'raven',draft,quote});
{
 const {s,p,t,stock}=counter(),context={},snap=()=>JSON.stringify([stock,p.pack]);
 const before=snap();
 assert.match(renderRealmShop(s,p,t,context,realmTradePrice),/Raven &lt;Market&gt;/);
 assert.match(renderRealmShop(s,p,t,context,realmTradePrice),/draggable="true"/);
 const basket=context.shop;
 assert(moveRealmShopStack(basket,'shelf','wood','5'));
 assert(moveRealmShopStack(basket,'pack','food','1'));
 assert.deepEqual(basket.draft,{buy:{wood:5},sell:{food:1}});
 assert.equal(snap(),before,'staging must not mutate stock, gold or inventory');
 assert(moveRealmShopStack(basket,'pack','wood','1'),'moving a staged purchase back reduces it');
 assert.equal(basket.draft.buy.wood,4);
 assert(!Object.hasOwn(basket.draft.sell,'wood'));
 assert.match(renderRealmShop(s,p,t,context,realmTradePrice),/You pay 6 gold/);
 assert.equal(snap(),before);
 const r=send(s,action(basket.draft,basket.quote));assert(r.ok,r.message);
 assert.deepEqual(p.pack,{food:5,water:3,wood:4,gold:9});
 assert.deepEqual(stock,{wood:5,ore:2,stone:8,food:1,gold:16});
}

{
 const {s,p,stock}=counter(),snap=()=>JSON.stringify([stock,p.pack]);
 const draft={buy:{wood:2,ore:1},sell:{food:1}},quote={buy:{wood:2,ore:6},sell:{food:2}};
 const stable=snap();
 assert(!send(s,action(draft,{...quote,buy:{wood:3,ore:6}})).ok);
 assert(!send(s,action({...draft,buy:{wood:2,ore:3}},quote)).ok);
 assert(!send(s,action({...draft,sell:{food:1,wood:1}},{...quote,sell:{food:2,wood:1}})).ok);
 assert(!send(s,action({...draft,buy:{gold:1}},{...quote,buy:{gold:1}})).ok);
 assert(!send(s,action({...draft,buy:JSON.parse('{"__proto__":1}')},quote)).ok);
 assert(!send(s,action({...draft,buy:{wood:"2"}},quote)).ok);
 assert(!send(s,action(draft,null)).ok);
 assert.equal(snap(),stable);
 p.inside=null;assert(!send(s,action(draft,quote)).ok);
 p.inside='otherMarket';s.buildings.otherMarket={type:'market',hp:1,flag:'elsewhere'};
 assert(!send(s,action(draft,quote)).ok);
 assert.equal(snap(),stable);
 p.inside='counter';stock.ore=1;
 assert(!send(s,action({...draft,buy:{wood:2,ore:2}},quote)).ok);
 assert.equal(p.pack.wood,undefined,'rejecting one stack cannot transfer earlier stacks');
 assert.equal(stock.wood,9);assert.equal(stock.gold,10);
}

{
 const {s,p,stock,b}=counter();p.pack.gold=1;
 const paid=send(s,action({buy:{wood:2},sell:{food:2}},{buy:{wood:2},sell:{food:2}}));
 assert(paid.ok,paid.message);assert.equal(p.pack.gold,1,'settlement uses net cost');
 assert.equal(p.pack.wood,2);assert.equal(p.pack.food,4);
 p.pack.sword=1;p.weapon='sword';p.quality.sword=3;
 p.gearItems={g:{kind:'sword'}};p.gearEquipped={weapon:'g'};
 const price=realmTradePrice(s,'sword','sell');stock.gold=2*price;
 assert(send(s,action({buy:{},sell:{sword:1}},{buy:{},sell:{sword:price}})).ok);
 assert.equal(p.weapon,'sword','the modular instance is not the stack item being sold');
 assert.equal(p.gearItems.g.kind,'sword');assert.equal(stock.sword,1);
 b.hp=0;assert(!realmShopStock(s,p,'raven'));
}

{
 const {s,p,t,stock}=counter(),context={},before=JSON.stringify([stock,p.pack]);
 const methods=new Map(),root={addEventListener:(e,f)=>methods.set(e,f),querySelectorAll:()=>[]};
 const activation=(data)=>({target:{closest:()=>({dataset:data})}});
 const invoke=(event,e)=>methods.get(event)(e);
 const redraw=()=>renderRealmShop(s,p,t,context,realmTradePrice);
 redraw();
 installRealmShop(root,{getSession:()=>context.shop,redraw,checkout:a=>send(s,a).ok});
 const shelf={dataset:{rshopSide:'shelf',rshopItem:'wood'},draggable:true};
 const destination={dataset:{rshopDestination:'pack'},classList:{add(){}}};
 const transfer={setData(){},dropEffect:''};
 const event=target=>({target:{closest:()=>target},preventDefault(){this.prevented=true;},dataTransfer:transfer});
 invoke('dragstart',event(shelf));const over=event(destination);invoke('dragover',over);assert(over.prevented);
 const drop=event(destination);invoke('drop',drop);assert(drop.prevented);
 assert.equal(context.shop.draft.buy.wood,1);
 assert.equal(JSON.stringify([stock,p.pack]),before);
 await invoke('click',activation({rshopCommand:'cancel'}));
 assert.deepEqual(context.shop.draft,newShopDraft());assert.equal(JSON.stringify([stock,p.pack]),before);
 await invoke('click',activation({rshopCommand:'move',rshopSide:'shelf',rshopItem:'wood'}));
 assert.equal(JSON.stringify([stock,p.pack]),before);
 await invoke('click',activation({rshopCommand:'purchase'}));
 assert.deepEqual(context.shop.draft,newShopDraft());assert.equal(p.pack.wood,1);assert.equal(stock.wood,8);
 context.shop=createRealmShopDraft(t.id);redraw();
 await invoke('click',activation({rshopCommand:'move',rshopSide:'shelf',rshopItem:'stone'}));
 assert(inspectRealmShop(stock,p.pack,context.shop.draft,context.shop.price,context.shop.quote).ok);
 assert(!inspectRealmShop(stock,p.pack,context.shop.draft,()=>999,context.shop.quote).ok,'old prices are not accepted silently');
}

{
 const {s,p}=counter();const guest=s.players[3]={...structuredClone(p),id:'p3',role:3,pack:{gold:50}};
 const stock=s.known.raven.stock;stock.wood=1;
 const cart=action({buy:{wood:1},sell:{}},{buy:{wood:2},sell:{}});
 assert(send(s,cart).ok);
 assert(!applyRealm(s,3,cart).ok,'guest cannot buy a stack another player bought first');
 assert.equal(guest.pack.gold,50);
}
console.log('PASS: merchant shelf stacks, pointer drop and button fallback, draft cancellation, signed-off prices, atomic stock/gold, location checks, and two-hero stock contention.');

process.env.EMBER_SELFTEST='1';
const {handler,DB}=await import('./worker/preview.mjs');
const {gunzipSync}=await import('node:zlib');
const owner='counter-owner',peer='counter-guest',env={DB,ASHEN_SELF_HOSTED:true};
const prev=Date.now,tick=1_840_000_000_000;Date.now=()=>tick;
try{
 const request=(body,identity=owner)=>handler.fetch(new Request('https://shop-test.example/api/realms',{method:'POST',headers:{
  'content-type':'application/json','oai-authenticated-user-id':identity},body:JSON.stringify(body)}),env).then(r=>r.json());
 const first=await request({action:'create'});assert(first.ok,first.error);
 const invite=(await request({action:'partyInvite',key:first.key,kind:'player'})).result;assert(invite.ok,invite.message);
 const guest=await request({action:'partyJoin',room:invite.room,token:invite.token},peer);assert(guest.ok,guest.error);
 const row=await DB.prepare('SELECT id,state FROM rooms WHERE p2=?').bind(first.key).first();
 const g=JSON.parse(row.state.startsWith('gz:')?gunzipSync(Buffer.from(row.state.slice(3),'base64')).toString():row.state);
 const {t,b}=counter();
 g.world.known[t.id]={...t,stock:{wood:1,food:2,gold:10}};
 g.world.director.towns[t.id]=t;g.world.buildings[b.id]=b;
 for(const role of [2,guest.role])Object.assign(g.world.players[role],{inside:b.id,x:b.x,y:b.y,pack:{gold:10}});
 await DB.prepare('UPDATE rooms SET state=? WHERE id=?').bind(JSON.stringify(g),row.id).run();
 const draft={buy:{wood:1},sell:{}},quote={buy:{wood:2},sell:{}};
 const p1={...action(draft,quote),key:first.key,nonce:'shop-owner-first'};
 const p2={...action(draft,quote),room:invite.room,nonce:'shop-guest-first'};
 const outcomes=await Promise.all([request(p1),request(p2,peer)]);
 assert.equal(outcomes.filter(v=>v.result?.ok).length,1,'exactly one purchase may win the last stack');
 const hostWins=outcomes[0].result.ok;
 const repeat=hostWins?await request(p1):await request(p2,peer);assert(repeat.result?.ok,repeat.result?.message);
 const host=await request({action:'status',key:first.key});
 const follow=await request({action:'status',room:invite.room},peer);
 assert.equal(host.world.known.raven.stock.wood,undefined);
 assert.equal(host.world.known.raven.stock.gold,12);
 const hp=host.world.players[2].pack,gp=follow.world.players[guest.role].pack;
 assert.deepEqual(hostWins?[hp,gp]:[gp,hp],[{gold:8,wood:1},{gold:10}]);
}finally{Date.now=prev;}
console.log('PASS: two authenticated co-op clients contend through the bundled host; receipt retry does not charge twice.');
