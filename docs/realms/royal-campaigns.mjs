import {royalRegimentRoster,prepareRoyalRegiment,royalRegimentReady,recallRoyalRegiment} from './royal-regiments.mjs';

// The Crown keeps authority, the regiment system keeps its roster, and the
// simulation supplies ordinary pathfinding and combat. No phase relocates anyone.
const royalTenure={city:4,town:3,village:2,farm:1,camp:0};
const royalAlive=n=>!!n&&n.hp>0&&!n.dead;
const royalSettled=t=>t?.generated!==false&&typeof t?.faction==='string'&&t.faction.length<=120&&
 !['__proto__','prototype','constructor','Broken Tusk','Mossfang','Red Briar'].includes(t.faction)&&!t.faction.startsWith('orc:')&&!t.faction.startsWith('hero:')&&t.kind!=='warcamp'&&t.stage!=='cleared';
const royalUp=(s,t)=>!!t&&royalAlive(s.buildings?.[t.flag]);
const royalTown=(s,t)=>typeof t==='string'?s.director?.towns?.[t]:t;
const royalKing=(s,id)=>id&&s.people?.[id];
const royalDistance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const royalPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?{x:p.x,y:p.y}:null;
const royalActor=(s,id)=>s.people?.[id]??s.foes?.[id]??Object.values(s.players??{}).find(n=>n.id===id);
const royalCanServe=n=>royalAlive(n)&&!n.child&&!n.ghost&&!n.offline;
const royalTroop=n=>royalCanServe(n)&&!n.royalDeputy&&!n.royalTitle&&!n.prisoner&&!n.captured;
const royalReport=(s,h,kind,data)=>h.record?.(s,kind,data);
const royalTag=(n,c,kind)=>{n.royalDuty={id:c.id,faction:c.faction,kind};};
const royalUntie=(n,id)=>{if(n?.royalDuty?.id===id)delete n.royalDuty;};
const royalUnit=(a,b)=>{
 const dx=b.x-a.x,dy=b.y-a.y,z=Math.hypot(dx,dy);
 return z>.01?{x:dx/z,y:dy/z}:{x:1,y:0};
};
function royalSlot(a,dir,depth,lateral){
 return {x:a.x+dir.x*depth-dir.y*lateral,y:a.y+dir.y*depth+dir.x*lateral};
}
function royalOpenPoint(s,h,a,dir,max=2){
 if(!royalPoint(a))return null;
 if(!h.clear||h.clear(s,a.x,a.y))return royalPoint(a);
 for(let q=.38;q<=max;q+=.45)for(const [u,v] of [[0,1],[0,-1],[-1,0],[1,0],[-1,1],[-1,-1]]){
  const p=royalSlot(a,dir,u*q,v*q);
  if(h.clear(s,p.x,p.y))return p;
 }
 return null;
}
function royalSeat(s,t,n,h){
 const b=s.buildings?.[t.flag],p=h.seat?.(s,t,n);
 if(royalPoint(p))return p;
 const old=s.buildings?.[n.home];
 if(royalAlive(old)&&old.flag===t.flag)return {x:old.x,y:old.y,home:old.id};
 const rank={palace:7,keep:6,manor:5,home:4,house:3,hovel:2,tent:1};
 const best=Object.values(s.buildings??{}).filter(o=>o.flag===t.flag&&royalAlive(o)&&rank[o.type]&&o.reservedHome==null)
  .sort((a,b)=>rank[b.type]-rank[a.type]||String(a.id).localeCompare(String(b.id)))[0];
 return best?{x:best.x,y:best.y,home:best.id}:royalPoint(b??t);
}
function royalWalk(s,n,goal,dt,h,speed=2.6,tolerance=.66){
 if(!royalCanServe(n)||!goal)return false;
 if(royalDistance(n,goal)<=tolerance)return true;
 if(n.bed)n.bed=false;
 h.move?.(s,n,goal,dt,speed);
 return royalDistance(n,goal)<=tolerance;
}
function royalSetPhase(s,c,phase,h,details={}){
 if(c.phase===phase)return;
 c.phase=phase;c.since=s.time;
 royalReport(s,h,'royal_campaign.'+phase,{campaign:c.id,faction:c.faction,king:c.king,capital:c.capital,target:c.target,...details});
}
function royalCapitals(s){
 const pop=new Map(),structures=new Map(),choices=new Map();
 for(const n of Object.values(s.people??{}))if(royalAlive(n)&&n.settled&&n.flag)pop.set(n.flag,(pop.get(n.flag)??0)+1);
 for(const b of Object.values(s.buildings??{}))if(royalAlive(b)&&b.flag)structures.set(b.flag,(structures.get(b.flag)??0)+1);
 const score=t=>[pop.get(t.flag)??0,royalTenure[t.kind]??0,structures.get(t.flag)??0];
 const precedes=(a,b)=>{const x=score(a),y=score(b);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]>y[i];return String(a.id)<String(b.id);};
 for(const t of Object.values(s.director?.towns??{}))if(royalSettled(t)&&royalUp(s,t)){
  const existing=choices.get(t.faction);
  if(!existing||precedes(t,existing))choices.set(t.faction,t);
 }
 return choices;
}
export function syncRoyalCrowns(s,h={}){
 if(!s.director?.towns)return s.crowns??{};
 const crowns=s.crowns??={};
 for(const [faction,capital] of royalCapitals(s)){
  let c=Object.hasOwn(crowns,faction)?crowns[faction]:null;
  if(c?.ended)continue;
  if(!c){
   const n=royalKing(s,capital.leader);
   if(!royalCanServe(n)||n.event)continue;
   c=crowns[faction]={faction,king:n.id,town:capital.id,at:s.time,serial:0};
   royalReport(s,h,'royal_crown.established',{faction,king:n.id,capital:capital.id});
  }
  // Succession owns a vacancy: never replace a living heir with the
  // settlement's old leader, and never choose a new king when one has died.
  const n=royalKing(s,c.king);
  if(!royalAlive(n))continue;
  n.royalCrown=faction;n.royalTitle='King';n.leader=true;
  if(c.town!==capital.id){
   c.town=capital.id;c.at=s.time;
   royalReport(s,h,'royal_crown.capital',{faction,king:n.id,capital:capital.id});
  }
  const seat=royalSeat(s,capital,n,h);
  if(seat?.home)c.house=seat.home;else delete c.house;
 }
 return crowns;
}
export function royalCampaignActive(s,faction){
 const c=s.crowns?.[faction]?.campaign;
 return c&&c.phase!=='resolved'?c:null;
}
function royalRegiments(s,town,h){
 const flags=new Set(Object.values(s.director?.towns??{}).filter(t=>t.faction===town.faction&&royalUp(s,t)).map(t=>t.flag));
 return (h.regiments?.(s,town)??Object.values(s.director?.royalRegiments??{})).filter(r=>r?.id&&flags.has(r.flag)&&royalTroop(royalKing(s,r.captain))&&
   (h.roster??royalRegimentRoster)(s,r).some(n=>royalTroop(n)&&n.id!==r.captain)).sort((a,b)=>String(a.id).localeCompare(String(b.id)));
}
export function requestRoyalCampaign(s,originTown,targetTown,opts={},h={}){
 const {cause='war',war=null,threat=null}=opts,field=opts.field===true&&cause==='threat';
 if(!['war','raid','threat'].includes(cause))return false;
 const origin=royalTown(s,originTown),target=royalTown(s,targetTown);
 if(!royalSettled(origin)||!royalUp(s,origin)||!royalUp(s,target)||(field?origin.faction!==target.faction:origin.faction===target.faction)||
   h.sameLand&&!h.sameLand(s,origin,target))return false;
 if(!s.crowns?.[origin.faction])syncRoyalCrowns(s,h);
 const crown=s.crowns?.[origin.faction],king=royalKing(s,crown?.king),capital=royalTown(s,crown?.town);
 if(!crown||crown.ended||!royalCanServe(king)||king.event||!royalUp(s,capital)||royalCampaignActive(s,origin.faction)||
   (crown.cooldownUntil??0)>s.time)return false;
 const rows=royalRegiments(s,capital,h);
 if(!rows.length)return false;
 const threats=field?[...new Set((opts.threats??[]).filter(id=>royalCanServe(s.foes?.[id])))].slice(0,32):null;
 if(field&&threats.length<8)return false;
 const rawTarget=royalPoint(opts.objective??h.objective?.(s,target,opts)??s.buildings[target.flag]),seat=royalSeat(s,capital,king,h);
 if(!rawTarget||!seat)return false;
 const objective=field?(royalOpenPoint(s,h,rawTarget,royalUnit(seat,rawTarget),2.2)??rawTarget):rawTarget;
 const dir=royalUnit(seat,objective),center=royalPoint(h.rally?.(s,capital,seat,dir)??s.buildings[capital.flag]??capital);
 const rally=royalOpenPoint(s,h,royalSlot(center,dir,1.85,0),dir,6);
 if(!rally)return false;
 const launch=royalOpenPoint(s,h,royalSlot(objective,dir,-10,0),dir,7);
 if(!launch)return false;
 const maxSource=Math.max(0,...rows.map(r=>royalDistance(s.buildings[r.flag],rally)));
 const serial=crown.serial=(crown.serial??0)+1,id='crown:'+origin.faction+':'+serial;
 const c=crown.campaign={id,faction:origin.faction,king:king.id,capital:capital.id,origin:origin.id,target:target.id,cause,war,threat,
  ...(field?{field:true,threats}:{}),phase:'muster',at:s.time,since:s.time,dir,rally,objective,launch,units:[],regiments:rows.map(r=>({id:r.id,flag:r.flag})),
  musterUntil:s.time+Math.max(92,maxSource*1.35+70),stride:0};
 royalTag(king,c,'king');
 royalReport(s,h,'royal_campaign.requested',{campaign:id,faction:c.faction,king:king.id,capital:capital.id,target:target.id,cause,regiments:c.regiments.map(r=>r.id)});
 return true;
}
function royalFindRegiment(s,c,key,h){
 return (h.regiments?.(s,royalTown(s,c.capital))??Object.values(s.director?.royalRegiments??{})).find(r=>r.id===key);
}
function royalCurrentMembers(s,r,h){return (h.roster??royalRegimentRoster)(s,r).filter(royalTroop);}
function royalRelease(s,c,h){
 for(const r of c.regiments){
  const q=royalFindRegiment(s,c,r.id,h);
  if(q)(h.recall??recallRoyalRegiment)(s,q,c.id,c.outcome??'The King recalled the regiment.');
  for(const id of r.members??[])royalUntie(royalActor(s,id),c.id);
 }
 royalUntie(royalKing(s,c.king),c.id);
}
export function cancelRoyalCampaign(s,which,reason='The campaign was recalled.',h={}){
 const crown=typeof which==='string'?s.crowns?.[which]:which,c=crown?.campaign;
 if(!c||c.phase==='resolved'||c.phase==='return')return false;
 c.outcome=reason;c.returnUntil=s.time+Math.max(105,royalDistance(c.rally,c.launch)*1.35+70);
 royalSetPhase(s,c,'return',h,{outcome:reason});
 return true;
}
function royalAssemble(s,c,king,dt,h){
 const required=c.regiments;
 royalWalk(s,king,c.rally,dt,h,2.55,.63);
 let all=royalDistance(king,c.rally)<=.73;
 for(let i=0;i<required.length;i++){
  const r=required[i],q=royalFindRegiment(s,c,r.id,h);
  if(!q||!royalTroop(royalKing(s,q.captain)))return -1;
  if(!r.members){
   // prepare also reserves a busy regiment against taking new assignments.
   (h.prepare??prepareRoyalRegiment)(s,q,{id:c.id,crown:c.faction,kind:'campaign'},h.regimentHooks??h);
   if(!(h.ready??royalRegimentReady)(s,q,c.id)){all=false;continue;}
   const members=royalCurrentMembers(s,q,h).filter(n=>!q.mission?.roster||q.mission.roster.includes(n.id));
   if(members.length<2){all=false;continue;}
   r.members=[q.captain,...members.filter(n=>n.id!==q.captain).map(n=>n.id)];r.assembledAt=q.assembledAt??s.time;
   royalReport(s,h,'royal_campaign.regiment_assembled',{campaign:c.id,faction:c.faction,regiment:q.id,captain:q.captain,origin:q.flag,soldiers:r.members.length});
  }
  const live=r.members.map(id=>royalKing(s,id)).filter(royalTroop);
  if(live.length<2)return -1;
  if(!r.rally){
   const m=2+(i%4)*2.1,side=(Math.floor(i/2)%4+1)*(i%2?-1:1);
   r.rally=royalOpenPoint(s,h,royalSlot(c.rally,c.dir,-m,side),c.dir,6);
  }
  if(!r.rally){all=false;continue;}
  let arrived=true;
  for(let j=0;j<live.length;j++){
   const n=live[j];royalTag(n,c,j===0?'captain':'soldier');
   const goal=royalOpenPoint(s,h,royalSlot(r.rally,c.dir,-Math.floor(j/3)*.77,(j%3)*.71),c.dir,2)??r.rally;
   if(!royalWalk(s,n,goal,dt,h,2.85,.70))arrived=false;
  }
  if(arrived&&r.arrivedAt==null){
   r.arrivedAt=s.time;
   royalReport(s,h,'royal_campaign.regiment_arrived',{campaign:c.id,faction:c.faction,regiment:q.id,captain:q.captain,soldiers:live.length});
  }
  if(!arrived){all=false;delete r.arrivedAt;}
 }
 if(all)c.units=required.flatMap(r=>r.members);
 return Number(all);
}
function royalArmy(s,c){
 const officers=new Set(c.regiments.map(r=>r.members?.[0]).filter(Boolean));
 return (c.units.length?c.units:c.regiments.flatMap(r=>r.members??[])).map(id=>royalKing(s,id)).filter(royalCanServe).map(n=>({n,captain:officers.has(n.id)}));
}
function royalTrailAdd(c,leader){
 const p=royalPoint(leader);if(!p)return;
 const path=c.trail??=[],last=path.at(-1);
 if(!last||royalDistance(last,p)>.27)path.push(p);
 const keep=Math.min(1024,Math.max(65,c.units.length*4+24));
 if(path.length>keep)path.splice(0,path.length-keep);
}
function royalTrailSlot(c,leader,delta){
 const path=c.trail??[],tip=royalPoint(leader);
 let a=tip;
 for(let i=path.length-1;i>=0;i--){
  const b=path[i],gap=royalDistance(a,b);
  if(gap>=delta&&gap>.001)return {x:a.x+(b.x-a.x)*delta/gap,y:a.y+(b.y-a.y)*delta/gap};
  delta-=gap;a=b;
 }
 const start=path.length>1?royalUnit(path[0],path[1]):c.dir;
 return royalSlot(a,start,-delta,0);
}
function royalColumn(s,c,king,army,goal,dt,h){
 royalTrailAdd(c,king);
 const members=army.filter(({n})=>n.id!==king.id);
 let close=true;
 for(let i=0;i<members.length;i++){
  const n=members[i].n,want=royalTrailSlot(c,king,(i+1)*.82);
  const slot=royalOpenPoint(s,h,want,c.dir,1.3)??want;
  if(royalDistance(n,slot)>2.35)close=false;
  royalWalk(s,n,slot,dt,h,3.15,.28);
 }
 if(!close)return false;
 const there=royalWalk(s,king,goal,dt,h,2.46,.68);
 royalTrailAdd(c,king);
 return there;
}
function royalDeployment(s,c,king,army,dt,h){
 const facing=c.facing??=royalUnit(king,c.objective),soldiers=army.filter(a=>!a.captain),officers=army.filter(a=>a.captain);
 let ready=true;
 const move=(list,bodyguard)=>list.forEach(({n},i)=>{
  let p=c.slots?.[n.id];
  if(!p){
   const rows=bodyguard?4:16,depth=(bodyguard?.72:2.45)+(Math.floor(i/rows)*(bodyguard?-.78:.65));
   const side=(i%rows-(Math.min(rows,list.length-Math.floor(i/rows)*rows)-1)*.5)*(bodyguard?.78:.87);
   p=royalOpenPoint(s,h,royalSlot(c.launch,facing,depth,side),facing,2.2);
   if(p)(c.slots??={})[n.id]=p;
  }
  if(!p||!royalWalk(s,n,p,dt,h,2.85,.61))ready=false;
 });
 move(soldiers,false);move(officers,true);
 return ready&&soldiers.length>0;
}
function royalTargets(s,crown,c,target,h){
 if(c.field){
  const f=s.buildings[target.flag],king=royalKing(s,c.king);
  return (c.threats??[]).map(id=>s.foes?.[id]).filter(n=>royalCanServe(n)&&royalDistance(n,f)<34&&(!h.ambientHostile||h.ambientHostile(s,n,target,king)));
 }
 if(h.foes)return h.foes(s,crown,c,target).filter(royalCanServe);
 const banner=s.buildings[target.flag],raid=c.threat&&s.director?.events?.[c.threat];
 const force=Object.values(s.people??{}).filter(n=>royalCanServe(n)&&n.flag===target.flag&&(n.unit||n.watch)&&royalDistance(n,banner)<42);
 for(const id of raid?.plan?.participants??target.roster??[]){
  const n=royalActor(s,id);
  if(royalCanServe(n)&&(s.foes?.[id]||raid)&&!force.some(o=>o.id===n.id)&&royalDistance(n,banner)<45)force.push(n);
 }
 return force;
}
function royalAssault(s,crown,c,king,army,capital,target,dt,h){
 const threats=royalTargets(s,crown,c,target,h),soldiers=army.filter(({captain})=>!captain).map(({n})=>n);
 const guards=army.filter(({captain})=>captain).map(({n})=>n),dir=c.facing??c.dir;
 const kingThreats=(h.kingThreats?.(s,king,c,target)??threats).filter(n=>royalCanServe(n)&&royalDistance(n,king)<5);
 if(h.engageArmy)h.engageArmy(s,soldiers,threats,c.objective,dt);
 else for(const n of soldiers)h.engage?.(s,n,threats,c.objective,dt);
 if(kingThreats.length&&h.engageArmy)h.engageArmy(s,guards,kingThreats,king,dt);
 else for(let i=0;i<guards.length;i++){
  const n=guards[i],pos=royalOpenPoint(s,h,royalSlot(king,dir,.52-Math.floor(i/3)*.65,(i%3-1)*.72),dir,1.4)??king;
  if(kingThreats.length&&h.engage)h.engage(s,n,kingThreats,pos,dt);
  else royalWalk(s,n,pos,dt,h,2.9,.55);
 }
 if(threats.length||!soldiers.some(n=>royalDistance(n,c.objective)<2.5)){c.hold=0;return;}
 c.hold=(c.hold??0)+dt;
 if(c.hold<5)return;
 const result=c.field?'The royal army cleared the threatened ground.':h.capture?.(s,crown,c,capital,target,soldiers);
 if(result===false){c.hold=0;return;}
 if(!c.outcome)c.outcome=typeof result==='string'?result:'The royal army held the enemy banner.';
 cancelRoyalCampaign(s,crown,c.outcome,h);
}
function royalSettle(s,crown,c,h){
 royalRelease(s,c,h);c.finishedAt=s.time;crown.cooldownUntil=s.time+75;
 royalSetPhase(s,c,'resolved',h,{outcome:c.outcome??'The regiment returned.'});
 h.finish?.(s,crown,c,c.outcome);
}
function royalReturn(s,crown,c,king,army,dt,h){
 const home=royalTown(s,crown.town),original=royalTown(s,c.capital),survivor=royalCanServe(king)?king:army.find(x=>x.captain)?.n??army[0]?.n;
 const rally=royalUp(s,original)?c.rally:royalUp(s,home)?royalPoint(s.buildings[home.flag]):null;
 if(!rally||!survivor||s.time>=c.returnUntil){royalSettle(s,crown,c,h);return;}
 if(!c.returnTrail){c.returnTrail=true;c.dir=royalUnit(survivor,rally);c.trail=[];}
 if(royalColumn(s,c,survivor,army,rally,dt,h))royalSettle(s,crown,c,h);
}
// Only raids that actually reached the fight count. Review recent event
// history once per strategic tick, not every movement slice.
function royalOrcPressure(s,h){
 const d=s.director,events=Object.values(d.events??{}),oldest=s.time-430;
 for(const crown of Object.values(s.crowns??{})){
  if(crown.ended)continue;
  const raiding=(crown.raidPressure??=[]);
  for(let i=raiding.length-1;i>=0;i--)if(raiding[i].at<oldest)raiding.splice(i,1);
  for(const e of events){
   const plan=e.plan,at=plan?.plannedAt??e.at;
   if(plan?.kind!=='raid'||at<oldest||!plan.id||raiding.some(w=>w.id===plan.id)||
     !(e.phaseHistory??[]).includes('resolve')&&e.stage!=='resolve')continue;
   const defended=royalTown(s,plan.destination?.town),camp=royalTown(s,plan.origin);
   if(defended?.faction!==crown.faction||!(camp?.warKind==='Orc'||
      (plan.participants??[]).some(id=>s.foes?.[id]?.warKind==='Orc')))continue;
   raiding.push({id:plan.id,town:defended.id,origin:camp?.id??plan.origin,at:s.time});
   if(raiding.length>24)raiding.shift();
   royalReport(s,h,'royal_crown.raid_pressure',{faction:crown.faction,raid:plan.id,town:defended.id,origin:camp?.id??plan.origin});
  }
  if(royalCampaignActive(s,crown.faction)||(crown.cooldownUntil??0)>s.time)continue;
  const pending=raiding.filter(w=>!w.used);
  if(pending.length<2)continue;
  for(const raid of pending.slice().reverse()){
   const t=royalTown(s,raid.town),camp=royalTown(s,raid.origin);
   if(requestRoyalCampaign(s,t,camp,{cause:'raid',threat:raid.id},h)){
    for(const w of pending)w.used=true;
    break;
   }
  }
 }
}
function royalFieldPressure(s,h){
 const towns=Object.values(s.director.towns),foes=Object.values(s.foes??{}).filter(n=>royalCanServe(n)&&!n.bed&&!n.prisoner&&!n.captured&&!n.arriving);
 if(foes.length<8)return;
 for(const crown of Object.values(s.crowns??{})){
  if(crown.ended||royalCampaignActive(s,crown.faction)||(crown.cooldownUntil??0)>s.time)continue;
  const king=royalKing(s,crown.king);
  if(!royalCanServe(king))continue;
  const defended=towns.filter(t=>royalSettled(t)&&t.faction===crown.faction&&royalUp(s,t));
  for(const t of defended){
   const banner=s.buildings[t.flag];
   const near=foes.filter(n=>royalDistance(n,banner)<=19&&(!h.sameLand||h.sameLand(s,n,banner))&&
    !(n.flag===t.flag||royalTown(s,n.camp)?.faction===t.faction)&&
    (!h.ambientHostile||h.ambientHostile(s,n,t,king)));
   // Require one locally concentrated threat rather than counting isolated
   // individuals on opposite sides of a town as a single army.
   const pivot=near.find(n=>near.filter(a=>royalDistance(n,a)<8).length>=8);
   if(!pivot)continue;
   const group=near.filter(n=>royalDistance(n,pivot)<8).slice(0,32);
   const objective={x:group.reduce((v,n)=>v+n.x,0)/group.length,y:group.reduce((v,n)=>v+n.y,0)/group.length};
   if(requestRoyalCampaign(s,t,t,{cause:'threat',field:true,objective,threats:group.map(n=>n.id)},h))break;
  }
 }
}
export function advanceRoyalCampaigns(s,dt,h={}){
 if(!s.director?.towns||!Number.isFinite(dt)||dt<=0)return;
 if((s.director.nextRoyalSeat??0)<=s.time){
  s.director.nextRoyalSeat=s.time+8;syncRoyalCrowns(s,h);royalOrcPressure(s,h);royalFieldPressure(s,h);
 }
 for(const crown of Object.values(s.crowns??{})){
  const heir=royalKing(s,crown.king),home=royalTown(s,crown.town),c=royalCampaignActive(s,crown.faction);
  if(!crown.ended&&royalCanServe(heir)&&royalUp(s,home)&&(!c||c.king!==heir.id)&&!heir.event){
   royalTag(heir,{id:'seat:'+crown.faction,faction:crown.faction},'seat');
   const pos=royalSeat(s,home,heir,h);
   if(pos?.home&&s.buildings?.[heir.home]?.flag!==home.flag)heir.home=pos.home;
   if(!heir.talking)royalWalk(s,heir,pos,dt,h,2.4,.74);
  }
  if(!c)continue;
  const king=royalKing(s,c.king),capital=royalTown(s,c.capital),target=royalTown(s,c.target),army=royalArmy(s,c);
  if(c.phase==='return'){royalReturn(s,crown,c,king,army,dt,h);continue;}
  if(crown.ended||!royalCanServe(king)||c.king!==crown.king||!royalUp(s,capital)||!royalUp(s,target)||(c.field?target.faction!==c.faction:target.faction===c.faction)){
   const outcome=!c.field&&target?.faction===c.faction?
    target.name+' now answers to the Crown. The regiments are returning.':'The Crown recalled its campaign after the objective or ruler changed.';
   cancelRoyalCampaign(s,crown,outcome,h);continue;
  }
  royalTag(king,c,'king');
  if(c.phase==='muster'){
   const ready=royalAssemble(s,c,king,dt,h);
   if(ready<0||s.time>=c.musterUntil){cancelRoyalCampaign(s,crown,'The required regiments could not all reach the Crown.',h);continue;}
   if(ready===1){
    c.trail=[];c.marchUntil=s.time+Math.max(115,royalDistance(c.rally,c.launch)*1.3+c.units.length*2+75);
    royalSetPhase(s,c,'march',h,{soldiers:c.units.length,regiments:c.regiments.length});
   }
   continue;
  }
  if(!army.some(a=>!a.captain)){cancelRoyalCampaign(s,crown,'The royal army had no line troops left.',h);continue;}
  if(c.phase==='march'){
   if(s.time>=c.marchUntil){cancelRoyalCampaign(s,crown,'The royal column could not reach the battlefield.',h);continue;}
   if(royalColumn(s,c,king,army,c.launch,dt,h))royalSetPhase(s,c,'deploy',h);
  }else if(c.phase==='deploy'){
   if(royalDeployment(s,c,king,army,dt,h))royalSetPhase(s,c,'charge',h,{positions:Object.keys(c.slots??{}).length});
   else if(s.time-c.since>100)cancelRoyalCampaign(s,crown,'The host could not form a complete battle line.',h);
  }else if(c.phase==='charge'){
   if(s.time-c.since>105){cancelRoyalCampaign(s,crown,'The enemy held its banner.',h);continue;}
   royalAssault(s,crown,c,king,army,capital,target,dt,h);
  }
 }
}
