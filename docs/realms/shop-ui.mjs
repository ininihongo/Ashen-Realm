import {COMMODITIES,display} from './rules.mjs';
import {inspectRealmShop,newShopDraft,SHOP_STACK_LIMIT} from './shop.mjs';

const counterItems=COMMODITIES.filter(k=>k!=='gold');
const counterIcons={wood:'▥',stone:'◆',dirt:'◈',ore:'✦',crystal:'✧',fiber:'≋',food:'◉',water:'♧',seed:'♠',arrows:'➶',bolts:'➵'};
const counterEsc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const counterNumber=(bag,key)=>bag?.[key]??0;
const counterCount=d=>Object.values(d).reduce((sum,n)=>sum+n,0);
const counterStep=(step,max)=>step==='stack'?max:Math.min(Number(step),max);
const counterSet=(bag,k,n)=>{if(n>0)bag[k]=n;else delete bag[k];};
const counterToken='application/x-ashen-shop-stack';
function counterQuote(session){
 const out=newShopDraft();
 for(const side of ['buy','sell'])for(const item of Object.keys(session.draft[side]))out[side][item]=session.price(item,side);
 return out;
}
export function createRealmShopDraft(id){
 return {id,step:'1',draft:newShopDraft(),quote:newShopDraft(),busy:false,dragging:false};
}
export function moveRealmShopStack(session,source,item,amount=session.step){
 if(!session||session.busy||source!=='shelf'&&source!=='pack'||!counterItems.includes(item))return false;
 if(!['1','5','stack'].includes(String(amount)))return false;
 const side=source==='shelf'?'buy':'sell',other=side==='buy'?'sell':'buy',draft=session.draft;
 if(draft[other][item]){
  counterSet(draft[other],item,draft[other][item]-counterStep(amount,draft[other][item]));
  if(!draft[other][item])delete session.quote[other][item];
  return true;
 }
 const max=Math.min(SHOP_STACK_LIMIT,counterNumber(source==='shelf'?session.stock:session.pack,item))-counterNumber(draft[side],item);
 if(max<=0)return false;
 if(!draft[side][item])session.quote[side][item]=session.price(item,side);
 draft[side][item]=counterNumber(draft[side],item)+counterStep(amount,max);
 return true;
}
function stackGrid(kind,session){
 const buy=kind==='shelf',section=buy?'Merchant shelf':'Your pack',gold=counterNumber(buy?session.stock:session.pack,'gold');
 const html=counterItems.map(item=>{
  if(session.stallOnlyLockpicks&&item==='lockpick')return '';
  const stagedBuy=counterNumber(session.draft.buy,item),stagedSell=counterNumber(session.draft.sell,item);
  const change=buy?stagedSell-stagedBuy:stagedBuy-stagedSell;
  const quantity=Math.max(0,counterNumber(buy?session.stock:session.pack,item)+change);
  if(!quantity&&!change)return '';
  const canMove=quantity>0;
  const side=buy?'buy':'sell',opposite=buy?'sell':'buy',price=change>0?session.quote[opposite][item]:session.price(item,side);
  const transfer=change>0?'Return':buy?'Stage buying':'Stage selling';
  const label=transfer+' '+display(item)+(quantity>0?' ('+quantity+' in '+section.toLowerCase()+')':'');
  return '<button type="button" class="shop-stack'+(change?' shop-stack-staged':'')+'" data-rshop-command="move" data-rshop-side="'+kind+'" data-rshop-item="'+item+'" aria-label="'+counterEsc(label)+'" draggable="'+(canMove&&!session.busy)+'"'+(!canMove||session.busy?' disabled':'')+'>'+
   '<span aria-hidden="true" class="shop-icon">'+(counterIcons[item]??'◇')+'</span><span class="shop-stack-count">'+quantity+'</span>'+
   '<span class="shop-stack-name">'+counterEsc(display(item))+'</span><small>'+price+' g each'+(change?' · '+(change>0?'+':'')+change+' staged':'')+'</small></button>';
 }).join('');
 return '<section class="shop-side" data-rshop-destination="'+kind+'" aria-label="'+section+'"><h3>'+section+' <span>'+gold+' g</span></h3>'+
  '<div class="shop-grid">'+(html||'<p class="dim">No available stacks.</p>')+'</div></section>';
}
export function renderRealmShop(s,p,t,context,price){
 if(!t||!p||!context)return '<p>The trading counter is unavailable.</p>';
 if(context.shop?.id!==t.id)context.shop=createRealmShopDraft(t.id);
 const session=context.shop;
 if(session.dragging&&session.markup)return session.markup;
 const stock=Object.hasOwn(s.known??{},t.id)?s.known[t.id]?.stock:null;
 if(!stock)return '<p>The merchant has not set out their stock.</p>';
 Object.assign(session,{stock,pack:p.pack,stallOnlyLockpicks:s.localDialogue,price:(k,side)=>price(s,k,side)});
 const {draft,step,busy}=session;
 const dirty=counterCount(draft.buy)+counterCount(draft.sell)>0,status=inspectRealmShop(stock,p.pack,draft,session.price,session.quote);
 const rateChanged=['buy','sell'].some(side=>Object.keys(draft[side]).some(k=>session.quote[side][k]!==session.price(k,side)));
 const showSide=(side)=>Object.entries(draft[side]).map(([k,n])=>'<button type="button" data-rshop-command="less" data-rshop-side="'+side+'" data-rshop-item="'+k+'" aria-label="Undo 1 '+counterEsc(display(k))+'"'+(busy?' disabled':'')+'>'+counterEsc(display(k))+' × '+n+' <span aria-hidden="true">−</span></button>').join('');
 return session.markup='<section class="shop-counter" aria-label="Trading counter">'+
  '<p class="shop-intro">Trade with <strong>'+counterEsc(t.name??'the merchant')+'</strong>. Drag a stack to the other grid or press its tile. Nothing moves until you purchase.</p>'+
  (s.localDialogue?'<p class="dim">Looking for lockpicks? Ask an open market stall. Its supply comes from the town storehouse.</p>':'')+
  '<div class="shop-tools" aria-label="Transfer amount"><b>Move:</b>'+['1','5','stack'].map(k=>'<button type="button" data-rshop-command="step" data-rshop-step="'+k+'" aria-pressed="'+(k===step)+'"'+(busy?' disabled':'')+'>'+(k==='stack'?'Stack':k)+'</button>').join('')+'</div>'+
  '<div class="shop-shelves">'+stackGrid('shelf',session)+stackGrid('pack',session)+'</div>'+
  '<div class="shop-checkout"><div class="shop-basket"><span>Buying</span><div>'+(showSide('buy')||'Nothing yet')+'</div><span>Selling</span><div>'+(showSide('sell')||'Nothing yet')+'</div></div>'+
  '<p role="status" class="shop-status">'+(dirty?(status.ok?(status.net>0?'You pay '+status.net+' gold.':status.net<0?'You receive '+(-status.net)+' gold.':'No gold exchanged.'):counterEsc(status.message)):'Your basket is empty.')+'</p>'+
  '<div class="shop-actions">'+(rateChanged?'<button type="button" data-rshop-command="refresh"'+(busy?' disabled':'')+'>Refresh prices</button>':'')+
  '<button type="button" data-rshop-command="cancel"'+(!dirty||busy?' disabled':'')+'>Cancel basket</button>'+
  '<button type="button" class="prim" data-rshop-command="purchase"'+(!status.ok||busy?' disabled':'')+'>'+(busy?'Purchasing…':'Purchase')+'</button></div></div></section>';
}
export function installRealmShop(root,{getSession,redraw,checkout}){
 let dragging=null;
 const find=(e,selector)=>e.target?.closest?.(selector);
 function redrawAt(data){
  redraw();
  if(!data)return;
  const target=[...root.querySelectorAll('[data-rshop-command]')].find(n=>n.dataset.rshopCommand===data.rshopCommand&&n.dataset.rshopSide===data.rshopSide&&n.dataset.rshopItem===data.rshopItem&&n.dataset.rshopStep===data.rshopStep&&!n.disabled);
  target?.focus({preventScroll:true});
 }
 const unmark=()=>root.querySelectorAll('.shop-drop-target').forEach(el=>el.classList.remove('shop-drop-target'));
 root.addEventListener('click',async e=>{
  const el=find(e,'[data-rshop-command]'),session=getSession();
  if(!el||!session||session.busy)return;
  const d={...el.dataset},command=d.rshopCommand;
  if(command==='step')session.step=d.rshopStep;
  else if(command==='move')moveRealmShopStack(session,d.rshopSide,d.rshopItem);
  else if(command==='less'){
   const side=session.draft[d.rshopSide];
   if(!side||!side[d.rshopItem])return;
   counterSet(side,d.rshopItem,side[d.rshopItem]-1);
   if(!side[d.rshopItem])delete session.quote[d.rshopSide][d.rshopItem];
  }else if(command==='refresh')session.quote=counterQuote(session);
  else if(command==='cancel'){session.draft=newShopDraft();session.quote=newShopDraft();}
  else if(command==='purchase'){
   if(!inspectRealmShop(session.stock,session.pack,session.draft,session.price,session.quote).ok)return;
   session.busy=true;redrawAt(null);
   try{
    if(await checkout({action:'shopCheckout',id:session.id,draft:session.draft,quote:session.quote})){
     session.draft=newShopDraft();session.quote=newShopDraft();
    }
   }finally{
    session.busy=false;if(getSession()===session)redrawAt(d);
   }
   return;
  }else return;
  redrawAt(d);
 });
 root.addEventListener('dragstart',e=>{
  const el=find(e,'[data-rshop-command="move"]'),session=getSession();
  if(!el||el.disabled||!el.draggable||!session||session.busy||!e.dataTransfer)return;
  dragging={source:el.dataset.rshopSide,item:el.dataset.rshopItem,session};session.dragging=true;
  e.dataTransfer.effectAllowed='move';e.dataTransfer.setData(counterToken,session.id);
 });
 root.addEventListener('dragover',e=>{
  const destination=find(e,'[data-rshop-destination]');
  if(!destination||!dragging||dragging.session!==getSession()||destination.dataset.rshopDestination===dragging.source)return;
  e.preventDefault();
  if(e.dataTransfer)e.dataTransfer.dropEffect='move';
  destination.classList.add('shop-drop-target');
 });
 root.addEventListener('dragleave',e=>{
  const destination=find(e,'[data-rshop-destination]');
  if(destination&&!destination.contains(e.relatedTarget))destination.classList.remove('shop-drop-target');
 });
 root.addEventListener('drop',e=>{
  const destination=find(e,'[data-rshop-destination]'),session=getSession(),stack=dragging;
  dragging=null;if(stack)stack.session.dragging=false;unmark();
  if(!destination||!stack||stack.session!==session||destination.dataset.rshopDestination===stack.source)return;
  e.preventDefault();
  if(moveRealmShopStack(session,stack.source,stack.item))redrawAt(null);
 });
 root.addEventListener('dragend',()=>{if(dragging)dragging.session.dragging=false;dragging=null;unmark();});
}
