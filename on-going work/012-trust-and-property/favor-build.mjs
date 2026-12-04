// Add personal favor and guarded party changes to a generated New Age Nights
// simulation module without changing any stable/release source.
const rules=String.raw`
export const RESIDENT_GIFT_ITEMS=Object.freeze(['food','water','wood','fiber','gold']);
const NPC_QUEST_FAVOR=30, ROYAL_REQUEST_FAVOR=15;
function residentFavorEntry(p,n){
 const k=typeof n==='string'?n:n?.id;
 return typeof k==='string'&&p?.residentFavor&&own(p.residentFavor,k)?p.residentFavor[k]:null;
}
export function residentFavor(p,n){
 const favor=residentFavorEntry(p,n)?.favor;
 return Number.isFinite(favor)?clamp(favor,0,100):0;
}
export function residentGiftReadyAt(p,n){
 const ready=residentFavorEntry(p,n)?.giftAt;
 return Number.isFinite(ready)?ready:0;
}
function awardResidentFavor(s,p,n,amount,source,item){
 const favor=clamp(residentFavor(p,n)+amount,0,100),ledger=p.residentFavor??={};
 // Define an own key even for names shared with Object.prototype.
 const entry={favor,...(source==='gift'?{giftAt:s.time+realmDayLength(s)}:
  {giftAt:residentGiftReadyAt(p,n)})};
 Object.defineProperty(ledger,n.id,{value:entry,configurable:true,writable:true,enumerable:true});
 if(s.directed)noteWorld(s,'resident.favor',{hero:p.id,person:n.id,town:n.town??n.flag??null,source,favor,
  ...(item?{item}:{})});
 return favor;
}
function residentGift(s,p,n,item){
 if(p.ghost||p.offline||n.mode==='leaving'||n.messenger)return msg(false,'They cannot accept a personal gift right now.');
 if(!RESIDENT_GIFT_ITEMS.includes(item))return msg(false,'Choose a personal gift from your pack.');
 if(residentGiftReadyAt(p,n)>s.time)return msg(false,'They have already accepted a gift from you today.');
 const before=residentFavor(p,n);if(before>=100)return msg(false,'You already have their full trust.');
 if(!has(p.pack,{[item]:1}))return msg(false,'Keep one '+display(item).toLowerCase()+' in your own pack.');
 // Gifts become personal belongings, never settlement haul stock that
 // would be returned to the player via a storehouse when a worker quits.
 const goods=item==='gold'?((n.civic??={}).purse??={}):(n.householdGoods??={});
 shift(p.pack,goods,item,1);
 const favor=awardResidentFavor(s,p,n,item===persona(s,n).trade?18:12,'gift',item);
 return msg(true,n.name+' appreciated the gift. Favor '+favor+'/100 (+'+(favor-before)+').');
}
function residentDuty(s,n,job){
 if(n.leader)return 'I’m responsible for this settlement. I won’t leave it behind.';
 if(n.unit||n.watch)return 'I’m sworn to guard this settlement.';
 if(n.advisor)return 'The settlement needs its advisor. Relieve me of that post first.';
 if(n.messenger||n.event||n.campDuty)return 'I can’t leave while I’m on an assignment.';
 if(n.combat)return 'We can speak about travelling when we’re out of danger.';
 if(n.civicStall||n.civic?.tavernCargo||count(n.civic?.bankCargo??{})||n.industryCargo)
  return 'I must finish my work and return the goods I’m carrying.';
 if(Object.values(s.markets??{}).some(o=>!['done','cancelled'].includes(o.phase)&&
    (o.runner===n.id||own(o.errands??{},n.id))))return 'I’m committed to a caravan order.';
 if([...Object.values(s.construction??{}),...Object.values(s.roadJobs??{})].some(j=>j.phase!=='complete'&&
    (j.worker===n.id||j.haul?.courier===n.id)))return 'I’m committed to a construction or road order.';
 if(job?.type==='smith'&&job.queue?.length)return 'I must fulfill my smithing orders first.';
 if(job?.type==='tavern'&&Object.values(job.tavernGuests??{}).some(until=>until>s.time))
  return 'The inn still has guests to look after.';
 return null;
}
export function residentPartyReadiness(s,p,n){
 const favor=residentFavor(p,n),job=s.buildings[n?.job],ownParty=n?.party===p?.role;
 const employed=job?.hp>0||!!n?.customJob||!!n?.civicVocation;
 const required=employed?65:30;
 const result=reason=>({ok:!reason,favor,required,reason,employed});
 if(!p||p.hp<=0||p.ghost||p.offline||!n||n.hp<=0||(!n.settled&&!ownParty)||n.mode==='leaving'||
    (p.inside??null)!==(n.inside??null)||!matchingHouseFloor(p,n)||distance(p,n)>2.2)
  return result('Ask a nearby resident on the same floor.');
 if(n.party&&!ownParty)return result('I already travel with another adventurer.');
 if(ownParty)return result(null);
 const duty=residentDuty(s,n,job);if(duty)return result(duty);
 if(Object.values(s.people).filter(x=>x.party===p.role&&alive(x)).length>=4)return result('Your party already has four companions.');
 if(favor<required)return result(employed
  ?'I’m not ready to leave my work behind. Favor '+favor+'/'+required+' needed.'
  :'I don’t know you well enough to travel together. Favor '+favor+'/'+required+' needed.');
 return result(null);
}
`;

export function installFavor(simSource) {
 const edit=(before,after)=>{
  const at=simSource.indexOf(before);
  if(at<0||simSource.indexOf(before,at+before.length)>=0)throw Error('favor patch requires one anchor: '+before.slice(0,140));
  simSource=simSource.slice(0,at)+after+simSource.slice(at+before.length);
 };
 edit('export function applyRealm(s,role,a){',rules+'\nexport function applyRealm(s,role,a){');
 const start=simSource.indexOf(" case 'party':{");
 const end=simSource.indexOf(" case 'give':{",start);
 if(start<0||end<start)throw Error('party action not found');
 edit(simSource.slice(start,end),String.raw` case 'party':{
  const n=record(s.people,a.id),check=residentPartyReadiness(s,p,n);
  if(!check.ok)return msg(false,check.reason);
  if(n.party===role){
   n.party=null;releaseDuty(s,n);
   if(s.directed)noteWorld(s,'party.left',{person:n.id,hero:p.id,town:n.town??n.flag});
   return msg(true,n.name+' has left your party.');
  }
  // Complete critical deliveries before resigning. The old worker pack
  // holds settlement supplies; leave and preserve them under its banner.
  if(check.employed&&count(n.pack)&&!dropBag(s,n))return msg(false,'I need dry ground to leave these work supplies behind.');
  releaseDuty(s,n);n.party=role;n.job=null;n.adventurer=null;n.bed=false;n.leisure=null;
  // Clear the conversation hold rather than leaving a new companion
  // unable to follow for the dialogue timeout.
  delete n.talking;
  if(s.directed)noteWorld(s,'party.joined',{person:n.id,hero:p.id,town:n.town??n.flag,resigned:check.employed});
  return msg(true,n.name+(check.employed?' left their job and joined your party.':' joined your party.'));
 }
`);
 edit(" if(t&&a.choice==='gift'){",String.raw` if(!a.banner&&a.choice==='gift')return residentGift(s,p,n,a.item);
 if(t&&a.choice==='gift'){`);
 edit("  const result=resolveRoyalFavor(s,p,n,a.choice,advisorApi);return result.ok?say(result.message):result;",String.raw`  const result=resolveRoyalFavor(s,p,n,a.choice,advisorApi);
  if(result.ok&&a.choice==='royalFavorHelp')awardResidentFavor(s,p,n,ROYAL_REQUEST_FAVOR,'petition');
  return result.ok?say(result.message):result;`);
 edit("  grant(s,p,42);q.state='complete';noteWorld(s,'quest.completed',{quest:q.id,person:n.id});return null;",String.raw`  const before=residentFavor(p,n);
  grant(s,p,42);q.state='complete';noteWorld(s,'quest.completed',{quest:q.id,person:n.id});
  q.favorGained=awardResidentFavor(s,p,n,NPC_QUEST_FAVOR,'quest')-before;return null;`);
 edit(" case 'npcQuest':err=advanceNpcQuest(s,p,a);if(!err&&s.localDialogue)dialogue=msg(true,a.choice==='accept'?'Quest accepted. Check the journal for the objective.':'Quest completed.');break;",String.raw` case 'npcQuest':{
  err=advanceNpcQuest(s,p,a);
  if(!err&&s.localDialogue){
   const gained=record(p.quests,a.id)?.favorGained??0;
   dialogue=msg(true,a.choice==='accept'?'Quest accepted. Check the journal for the objective.':
    'Quest completed.'+(gained?' Favor with the quest giver +'+gained+'.':''));
  }
  break;
 }`);
 edit(String.raw`  const f=s.buildings[n.flag];if(!f||f.hp<=0)continue;
  if(n.party){
   const p=s.players[n.party],i=npcs.filter(a=>a.party===n.party).indexOf(n),d={x:p.x-(i%3)*.62-1.2,y:p.y+Math.floor(i/3)*.6+.5};
   if(distance(n,d)>1.15)walk(s,n,d,dt,3.6);npcAttack(s,n);continue;
  }
  if(!n.settled){`,String.raw`  if(n.party){
   const p=s.players[n.party];
   if(!p||p.offline)continue;
   const i=npcs.filter(a=>a.party===n.party&&alive(a)).indexOf(n),d={x:p.x-(i%3)*.62-1.2,y:p.y+Math.floor(i/3)*.6+.5};
   if(distance(n,d)>1.15)walk(s,n,d,dt,3.6);npcAttack(s,n);continue;
  }
  const f=s.buildings[n.flag];if(!f||f.hp<=0)continue;
  if(!n.settled){`);
 return simSource;
}
