// Political ownership comes from a unit's home banner. Changing it
// reassigns a whole settlement without moving its population or stock.
const crownOwn=(o,k)=>typeof k==='string'&&o&&Object.hasOwn(o,k)?o[k]:null;
const crownAlive=n=>Boolean(n&&n.hp>0&&!n.dead);
const crownGap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const royalFolk=s=>Object.values(s.people??{});
const royalTowns=s=>Object.values(s.director?.towns??{});
export function royalActorFaction(s,n){
 if(!n)return null;
 if(n.role||n.party){const f='hero:'+(n.role??n.party);return royalTowns(s).some(t=>t.faction===f)?f:null;}
 const towns=s.director?.towns;
 return (crownOwn(towns,n.camp??n.town)??(n.flag&&royalTowns(s).find(t=>t.flag===n.flag)))?.faction??null;
}
export function recordRoyalFall(s,target,attacker){
 const crown=Object.values(s.crowns??{}).find(c=>!c.ended&&c.king===target.id);
 if(!crown)return false;
 const faction=royalActorFaction(s,attacker);
 crown.fall={king:target.id,killer:attacker?.id??null,by:faction!==crown.faction?faction:null,at:s.time};
 return true;
}
export function royalLivingHeir(s,king){
 if(!king)return null;
 const byParent=new Map(),actors=new Map(royalFolk(s).map(n=>[n.familyIdentity??n.id,n]));
 const identities=new Map(Object.entries(s.lineages??{}));
 for(const [id,n] of actors)identities.set(id,{...identities.get(id),...n,id});
 for(const [id,n] of identities)for(const parent of n.parents??[]){
  let rows=byParent.get(parent);if(!rows)byParent.set(parent,rows=[]);
  rows.push(n);
 }
 const root=king.familyIdentity??king.id,seen=new Set([root]),queue=[root];
 for(let i=0;i<queue.length;i++){
  const rows=(byParent.get(queue[i])??[]).sort((a,b)=>(a.ageOrigin??Infinity)-(b.ageOrigin??Infinity)||a.id.localeCompare(b.id));
  for(const n of rows){if(seen.has(n.id))continue;seen.add(n.id);queue.push(n.id);
   const actor=actors.get(n.id);
   if(crownAlive(actor)&&!actor.ghost&&!actor.party&&!actor.role)return actor;
  }
 }
 return null;
}
function royalOccupationSeed(s,id){
 let h=(s.seed??0)|0;for(const k of id)h=Math.imul(h^k.charCodeAt(0),16777619);
 return (h>>>0)/4294967296;
}
function royalLocalAdvisor(s,t,h){
 const flag=s.buildings?.[t.flag];if(!crownAlive(flag))return null;
 const former=crownOwn(s.people,flag.advisor);
 if(crownAlive(former)&&former.flag===flag.id&&former.royalAdvisor===flag.id)return former;
 const eligible=royalFolk(s).filter(n=>crownAlive(n)&&n.settled&&n.flag===flag.id&&!n.child&&!n.party&&!n.unit&&!n.watch&&!n.event&&!n.messenger&&
   !n.leader&&!n.royalTitle&&!n.royalDuty&&!n.construction&&!n.civicStall).sort((a,b)=>a.id.localeCompare(b.id));
 if(!eligible.length)return null;
 const n=eligible[Math.floor(royalOccupationSeed(s,t.id+'|'+t.faction)*eligible.length)];
 if(former&&former!==n)h.revokeAdvisor?.(s,former);
 h.releaseDuty?.(s,n);
 n.job=null;n.goal=null;n.bed=false;n.askedJob=false;n.royalAdvisor=flag.id;
 n.advisor={next:s.time,briefedDay:null};
 flag.advisor=t.advisor=n.id;
 h.record?.(s,'crown.advisor_appointed',{town:t.id,advisor:n.id,faction:t.faction});
 return n;
}
export function royalAdoptTown(s,t,winner,h={}){
 if(!t?.flag||!t.generated||!winner||!crownAlive(s.buildings?.[t.flag]))return false;
 const from=t.faction,former=crownOwn(s.people,t.leader);if(from===winner&&t.occupation)return false;
 if(former&&!former.royalTitle){former.leader=false;former.goal=null;}
 delete t.regent;
 t.faction=winner;t.capturedFrom=from;t.occupation={by:winner,since:s.time,next:s.time+5};
 if(winner.startsWith('hero:')){
  const role=Number(winner.slice(5));
  for(const b of Object.values(s.buildings??{}))if(b.flag===t.flag||b.id===t.flag){b.owner=role;b.generated=false;}
  t.generated=false;t.kind='settlement';t.leader='p'+role;
 }else{
  const advisor=royalLocalAdvisor(s,t,h);t.leader=advisor?.id??null;
 }
 h.record?.(s,'crown.town_absorbed',{town:t.id,from,faction:winner});
 return true;
}
export function checkRoyalSuccession(s,h={}){
 for(const crown of Object.values(s.crowns??{})){
  if(crown.ended||!crown.king)continue;
  const king=crownOwn(s.people,crown.king);
  if(crownAlive(king))continue;
  const identified=king??crownOwn(s.lineages,crown.king);
  const heir=royalLivingHeir(s,identified??{id:crown.king});
  const last=crown.king,fall=crown.fall?.king===last?crown.fall:null;
  h.cancel?.(s,crown,'The sovereign fell');
  if(king){delete king.royalTitle;delete king.royalCrown;king.leader=false;}
  if(heir){
   h.releaseDuty?.(s,heir);
   heir.royalTitle='King';heir.leader=true;heir.bed=false;heir.goal=null;heir.job=null;
   delete heir.royalDeputy;delete heir.royalDuty;
   crown.king=heir.id;crown.succeededFrom=last;crown.at=s.time;
   const seat=crownOwn(s.director?.towns,crown.town);
   if(seat){seat.leader=heir.id;heir.flag=seat.flag;heir.town=seat.id;if(s.buildings?.[heir.home]?.flag!==seat.flag)heir.home=null;}
   delete crown.fall;
   h.record?.(s,'crown.inherited',{faction:crown.faction,king:heir.id,prior:last,town:crown.town});
   h.log?.(s,heir.name+' inherited the crown.');
   continue;
  }
  const winner=fall?.by;
  if(winner&&winner!==crown.faction&&royalTowns(s).some(t=>t.faction===winner&&crownAlive(s.buildings?.[t.flag]))){
   const taken=[];
   for(const t of royalTowns(s))if(t.faction===crown.faction&&royalAdoptTown(s,t,winner,h))taken.push(t.id);
   if(taken.length){
    crown.ended=true;crown.absorbedBy=winner;crown.at=s.time;
    h.reconcile?.(s,new Set(taken),winner);
    h.record?.(s,'crown.conquered',{faction:crown.faction,winner,prior:last,killer:fall.killer,towns:taken});
    h.log?.(s,'The fallen king left no heir. The victorious faction took the crown, lands and regiments.');
   }
  }
  if(!crown.ended){
   // Old age and unaffiliated wildlife cannot assign land to a phantom faction.
   crown.king=null;crown.at=s.time;crown.vacant=true;delete crown.fall;
   h.record?.(s,'crown.vacant',{faction:crown.faction,prior:last,town:crown.town});
  }
 }
}
export function advanceRoyalGovernors(s,dt,h={}){
 for(const t of royalTowns(s)){
  const ctl=t.occupation,flag=s.buildings?.[t.flag];if(!ctl||!t.generated||!crownAlive(flag)||ctl.by!==t.faction)continue;
  let governor=crownOwn(s.people,t.regent);
  if(!crownAlive(governor)&&t.regent)delete t.regent;
  let advisor=crownOwn(s.people,flag.advisor);
  if(!crownAlive(advisor)&&(ctl.next??0)<=s.time){advisor=royalLocalAdvisor(s,t,h);ctl.next=s.time+8;}
  if(!crownAlive(governor)){
   governor=crownOwn(s.people,ctl.delegate);
   if(governor&&(!crownAlive(governor)||royalActorFaction(s,governor)!==t.faction)){
    if(governor.royalDuty?.kind==='govern')delete governor.royalDuty;
    delete ctl.delegate;governor=null;
   }
   const crown=crownOwn(s.crowns,t.faction);
   if(!governor&&crownAlive(crownOwn(s.people,crown?.king))&&!crown.ended&&(!crown.campaign||crown.campaign.phase==='resolved')&&(ctl.selectAt??ctl.since+18)<=s.time){
    ctl.selectAt=s.time+40;
    // Keep some settlements under an advisor alone. A stand-in needs a
    // free captain and must walk from their current post.
    if(royalOccupationSeed(s,t.id+'|appoint')<.65){
     governor=royalFolk(s).filter(n=>crownAlive(n)&&n.militaryRank==='captain'&&!n.royalDuty&&!n.royalDeployment&&!n.royalDeputy&&!n.royalTitle&&
       !n.party&&!n.event&&!n.child&&royalActorFaction(s,n)===t.faction&&(!h.sameLand||h.sameLand(s,n,flag)))
      .sort((a,b)=>crownGap(a,flag)-crownGap(b,flag)||a.id.localeCompare(b.id))[0];
     if(governor){ctl.delegate=governor.id;governor.royalDuty={kind:'govern',id:t.id,faction:t.faction};}
    }
   }
   if(governor?.royalDuty?.kind==='govern'){
    if(crownGap(governor,flag)<=2.1&&!governor.inside){
     delete governor.royalDuty;governor.royalDeputy=t.id;governor.leader=true;
     const r=crownOwn(s.director?.royalRegiments,governor.royalRegiment);
     if(r?.captain===governor.id&&!r.mission){
      for(const id of r.members){const troop=crownOwn(s.people,id);if(troop?.royalRegiment===r.id)delete troop.royalRegiment;}
      delete s.director.royalRegiments[r.id];
     }
     t.regent=governor.id;t.leader=governor.id;delete ctl.delegate;
     if(!crownAlive(advisor))advisor=royalLocalAdvisor(s,t,h);
     if(advisor){advisor.advisor.governor=governor.id;h.record?.(s,'crown.governor_advisor',{town:t.id,governor:governor.id,advisor:advisor.id});}
     h.record?.(s,'crown.governor_arrived',{town:t.id,captain:governor.id,faction:t.faction});
    }else h.move?.(s,governor,flag,dt,2.65);
   }
  }
 }
}
