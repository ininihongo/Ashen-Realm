function edit(code){
 return {replace(from,to){
  if(!code.includes(from))throw Error('Social UI integration missing '+from.slice(0,100));
  code=code.replace(from,to);
 },read:()=>code};
}
export function installSocialUI(source){
 const e=edit(source);
 e.replace("import {createRealm,advanceRestingRealm,","import {residentFavor,residentPartyReadiness,residentGiftReadyAt,RESIDENT_GIFT_ITEMS,canUseBed,canTakeDrop,ownsProperty,createRealm,advanceRestingRealm,");
 e.replace("if(['building','drop','ballista','site','project','bed'].includes(picked?.sel))void useSelected();",
  "if(['building','drop','ballista','site','project','bed'].includes(picked?.sel)||picked?.sel==='door'&&s.buildings[picked.id]?.door?.locked)void useSelected();");
 e.replace(" if(a.sel==='door')return action({action:'door',id:a.id});",
  " if(a.sel==='door'){const b=s.buildings[a.id];if(b?.door?.locked&&b.door.hp>0)return open('lockedDoor',b.id);return action({action:'door',id:a.id});}");
 e.replace(" if(a.sel==='drop'){if(await action({action:'pickup',id:a.id}))selected=null;}",
  " if(a.sel==='drop'){if(!canTakeDrop(s,me(),s.drops[a.id]))return hint('These belongings are not yours.');if(await action({action:'pickup',id:a.id}))selected=null;}");
 e.replace(" const canAssign=n.home&&n.settled&&!n.party&&!n.unit&&!n.leader&&!n.event&&govern;",` if(scope.page==='gift'){
  if(residentGiftReadyAt(p,n)>s.time)return '<p>You already gave them a gift today. You can offer another tomorrow.</p>'+button('Back to conversation',{act:'talkPage',kind:''});
  const items=Object.keys(p.pack).filter(k=>Array.from(RESIDENT_GIFT_ITEMS).includes(k)&&p.pack[k]>0);
  return '<p>Give one item from your pack. Small gifts earn personal favor; completing their quests earns more.</p>'+
   (items.map(k=>'<div class="row"><span>'+esc(display(k))+' · '+p.pack[k]+'</span>'+button('Give one',{act:'residentGift',id:n.id,item:k})+'</div>').join('')||'<p>No suitable gifts in your pack.</p>')+
   button('Back to conversation',{act:'talkPage',kind:''});
 }
 const canAssign=n.home&&n.settled&&!n.party&&!n.unit&&!n.leader&&!n.event&&govern;
 const readiness=residentPartyReadiness(s,p,n);
 const trust='<p class="dim">Personal favor: '+residentFavor(p,n)+' / 100. Complete their quests or offer gifts.</p>';
 const invite=n.party===p.role?button('Release from party',{act:'party',id:n.id}):
  n.party?'':readiness.ok?button('Invite to party',{act:'party',id:n.id}):
  '<button type="button" disabled>Invite to party</button><small>'+esc(readiness.reason??'They are not ready to leave.')+'</small>';
 `);
 e.replace(" return b+royal+civicMarketStock(n,p)+'<div", " return b+trust+royal+civicMarketStock(n,p)+'<div");
 e.replace("  (n.settled&&!n.leader&&!n.unit&&!n.event&&(!n.party||n.party===p.role)?button(n.party?'Release from party':'Invite to party',{act:'party',id:n.id})+' ':'')+",
  "  invite+' '+button('Offer a gift',{act:'talkPage',kind:'gift'})+' '+");
 e.replace("construction:'Construction site',bed:'Rest in bed',", "construction:'Construction site',bed:'Rest in bed',lockedDoor:'Locked door',");
 e.replace(" if(which==='bed')out=", ` if(which==='lockedDoor'){
  const lock=b?.door,call=lock?.knock,ready=call?.role===p.role&&call.ready&&call.expires>s.time&&s.people[call.resident];
  dialogContext.knockMark=JSON.stringify([lock?.locked,lock?.hp,call?.resident,call?.ready,call?.expires]);
  out=!lock?.locked||lock.hp<=0?'<p>This door is no longer locked.</p>':
   '<p>'+esc(display(b.type))+' · Door health '+lock.hp+'</p>'+
   (ready?'<p>'+esc(ready.name)+' has come to the door.</p>'+button('Talk to '+ready.name,{act:'converse',id:ready.id})+' ':
    button('Knock',{act:'doorChoice',id:b.id,mode:'knock'})+' ')+
   ((p.pack.lockpick??0)>0?button('Pick lock · uses one lockpick',{act:'doorChoice',id:b.id,mode:'pick'})+' ':
    '<button type="button" disabled>Pick lock · no lockpicks</button> ')+
   button('Break down door',{act:'doorChoice',id:b.id,mode:'strike'});
 }
 if(which==='bed'&&!canUseBed(s,p))out='<p>This bed is not available. Use an unassigned bed you own or a public bed.</p>';
 else if(which==='bed')out=`);
 e.replace("  return top+'<p>Capacity '+BUILD[b.type][3]+'. Travellers inspect the town and only move in if food and water are stocked.</p>'+",
  "  return top+'<p>Capacity '+BUILD[b.type][3]+'. Travellers inspect the town and only move in if food and water are stocked.</p>'+\n"+
  "   (b.reservedHome===role?'<p>Reserved as your home.</p>'+button('Release my home',{act:'reserveHome',id:b.id,reserve:'no'}):\n"+
  "    ownsProperty(s,me(),b)&&!n.some(v=>v.home===b.id&&v.hp>0)?button('Reserve as my home',{act:'reserveHome',id:b.id,reserve:'yes'}):'')+");
 e.replace("  (b.stock[k]?button('Withdraw one'", "  (b.stock[k]&&(!['store','bank'].includes(b.type)||ownsProperty(s,p,b))?button('Withdraw one'");
 e.replace(" if(act==='localReply'){",` if(act==='reserveHome'){await action({action:'reserveHome',id:a.id,reserve:a.reserve==='yes'});return;}
 if(act==='residentGift'){await action({action:'dialogue',id:a.id,choice:'gift',item:a.item});return;}
 if(act==='doorChoice'){
  const prior=dialogContext;
  if(await action({action:'door',id:a.id,mode:a.mode})&&dialogContext===prior&&!s.buildings[a.id]?.door?.locked)$('dialog').close();
  return;
 }
 if(act==='localReply'){`);
 e.replace("  if(dialogContext&&['radio','room'].includes", `  if(dialogContext?.which==='lockedDoor'){
   const lock=s.buildings[dialogContext.context]?.door,call=lock?.knock;
   const mark=JSON.stringify([lock?.locked,lock?.hp,call?.resident,call?.ready,call?.expires]);
   if(mark!==dialogContext.knockMark||call?.ready&&call.expires<=s.time&&$('body').querySelector('[data-act=converse]'))body();
  }
  if(dialogContext&&['radio','room'].includes`);
 return e.read();
}
