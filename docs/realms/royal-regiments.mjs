import {distance,hash,realmDayLength,terrain,foundationFootprint,waterTile,surfaceAt,waterAt,resourceAt,roadAt,cellKey,chunkAt} from './world.mjs';

const rrLive=n=>!!n&&n.hp>0&&!n.dead&&!n.ghost&&!n.offline;
const rrDead=n=>!!n&&(n.dead||n.hp===0);
const rrOk=message=>({ok:true,message});
const rrNo=message=>({ok:false,message});
const rrOwn=(m,id)=>typeof id==='string'&&m&&Object.hasOwn(m,id)?m[id]:null;
const rrRec=s=>s.director?.royalRegiments??{};
const rrTown=(s,f)=>Object.values(s.director?.towns??{}).find(t=>t.flag===f.id);
const rrNext=(s,label)=>'royal:'+label+':'+(++s.director.serial);
const rrWindow=4;
const rrCaptain=(h,s,n)=>rrLive(n)&&(h.isCaptain?.(s,n)??n.militaryRank==='captain');
const rrArm=n=>!!(n.unit&&n.weapon||n.watch&&(n.weapon||n.watch.issued));
const rrPotential=n=>rrLive(n)&&n.settled&&!n.child&&rrArm(n)&&!n.party&&!n.event&&!n.messenger&&!n.campDuty&&!n.construction&&!n.frontierNeed&&!n.prisoner&&!n.captured&&!n.royalTitle&&!n.royalCrown&&!n.royalDeputy;
const rrBusyOutside=(s,n)=>!!(s.formations?.[n.unit?.camp]||n.royalDuty||n.questGuard||n.sheltering||n.familyDefense);
const rrReservedHere=s=>s.director?((s.director).royalRegiments??={}):null;
const rrCanKing=(s,p,f,h)=>{
 if(!p||!rrLive(p)||!f||f.type!=='flag'||!rrLive(f))return false;
 if(h.isMonarch)return !!h.isMonarch(s,p,f);
 const t=rrTown(s,f),c=t&&s.crowns?.[t.faction];
 return !!(c&&(c.king===p.id||c.king===p.role)&&!f.generated&&(f.owner??2)===p.role);
};
const rrSource=(s,f,h,items={})=>h.buildingsOf(s,'store',f.id).find(b=>
 Object.entries(items).every(([k,n])=>(h.freeAt?.(s,b,k)??b.stock[k]??0)>=n))??null;
const rrNote=(s,h,event,data)=>h.noteWorld?.(s,event,data);
const rrNotify=(s,h,r,line)=>{if(h.pushReport&&rrLive(s.people[r.captain]))
 h.pushReport(s,s.people[r.captain].name??'Captain',line,'counsel',{person:r.captain,town:r.flag,...(s.buildings[r.flag]?.owner?{privateTo:s.buildings[r.flag].owner}:{})});};
const rrSetStock=(o,k,n)=>{if(n>0)o[k]=n;else delete o[k];};
const rrSpend=(o,k,n)=>rrSetStock(o,k,(o[k]??0)-n);
const rrAdd=(o,k,n)=>rrSetStock(o,k,(o[k]??0)+n);
const rrHolds=(o,items)=>Object.entries(items).every(([k,n])=>(o?.[k]??0)>=n);
const rrCount=o=>Object.values(o??{}).reduce((a,b)=>a+(Number.isFinite(b)?b:0),0);

export function royalRegimentCandidates(s,f,h,except=null){
 const local=Object.values(s.people).filter(n=>n.flag===f.id&&rrPotential(n)&&!rrBusyOutside(s,n)&&!n.royalDeployment&&(!n.royalRegiment||n.royalRegiment===except));
 return local.sort((a,b)=>Number(!!a.watch)-Number(!!b.watch)||distance(a,f)-distance(b,f)||a.id.localeCompare(b.id));
}
export function royalRegimentRoster(s,r){
 return r?.members?.map(id=>rrOwn(s.people,id)).filter(n=>rrLive(n)&&rrArm(n)&&n.flag===r.flag&&n.royalRegiment===r.id)??[];
}
export function royalRegimentMemberBusy(s,n){
 if(!n.royalDeployment)return false;
 const r=rrOwn(rrRec(s),n.royalRegiment);
 if(r?.mission?.id===n.royalDeployment&&r.mission.roster.includes(n.id))return true;
 delete n.royalDeployment;
 return false;
}
export function royalRegimentProtected(n){return !!(n.royalRegiment||n.royalDeployment||n.royalDuty);}
export function assignRoyalRegiment(s,p,flagId,captainId,memberIds,h){
 const f=rrOwn(s.buildings,flagId);
 if(!rrCanKing(s,p,f,h))return rrNo('Only this faction’s king can commission its regiments.');
 const cap=rrOwn(s.people,captainId);
 if(!rrCaptain(h,s,cap)||cap.flag!==f.id||!rrPotential(cap))return rrNo('Choose a living Captain from this settlement.');
 const old=rrOwn(rrRec(s),cap.royalRegiment);
 if(old?.captain!==cap.id&&old)return rrNo('That Captain already belongs to another regiment.');
 if(old?.mission)return rrNo('Recall this regiment and let it return before changing its roster.');
 const candidates=royalRegimentCandidates(s,f,h,old?.id),people=Object.values(s.people);
 if(!candidates.includes(cap))return rrNo('The Captain is already committed to another duty.');
 // Keep the home watch intact. Only surplus numbered watch posts can
 // join a regiment; this applies both at appointment and at departure.
 const otherReadyWatch=people.filter(n=>n.flag===f.id&&rrPotential(n)&&n.watch&&!n.royalRegiment&&!n.royalDeployment&&!rrBusyOutside(s,n));
 const localWatch=candidates.filter(n=>n.watch&&(n===cap||otherReadyWatch.includes(n)||old?.members.includes(n.id)));
 const spare=Math.max(0,localWatch.length-Math.min(2,localWatch.length));
 const permitted=new Set(candidates.map(n=>n.id));
 let members;
 if(memberIds!=null){
  if(!Array.isArray(memberIds)||memberIds.length>9||memberIds.some(id=>!permitted.has(id)))
   return rrNo('Choose up to nine free soldiers from the Captain’s settlement.');
  members=[cap,...new Set(memberIds.filter(id=>id!==cap.id))].map(v=>typeof v==='object'?v:s.people[v]);
 }else{
  members=[cap];
  let watches=Number(!!cap.watch);
  for(const n of candidates){
   if(n===cap||rrCaptain(h,s,n)||n.watch&&watches>=spare)continue;
   members.push(n);if(n.watch)watches++;if(members.length>=7)break;
  }
 }
 const watchCount=members.filter(n=>n.watch).length;
 if(watchCount>spare)return rrNo('Leave at least two ordinary watch members at home. Appoint trained soldiers instead.');
 if(members.length<2)return rrNo('A regiment needs a Captain and at least one additional ready soldier.');
 const book=rrReservedHere(s);
 if(!old&&Object.values(book).filter(q=>q.flag===f.id).length>=8)return rrNo('This settlement already has eight commissioned regiments.');
 const r=old??{id:rrNext(s,'regiment'),flag:f.id,captain:cap.id,createdAt:s.time};
 if(old)for(const id of old.members){const n=s.people[id];if(n?.royalRegiment===old.id)delete n.royalRegiment;}
 Object.assign(r,{members:members.map(n=>n.id),nextAt:s.time+rrWindow,hold:false});
 book[r.id]=r;
 for(const n of members)n.royalRegiment=r.id;
 rrNote(s,h,'royal.regiment_assigned',{regiment:r.id,flag:f.id,captain:cap.id,members:r.members,king:p.id});
 return {...rrOk((cap.name??'The Captain')+' now commands a regiment of '+members.length+'.'),id:r.id};
}
function rrFreed(s,r,m){
 for(const id of m.roster){
  const n=s.people[id];
  if(n?.royalDeployment===m.id)delete n.royalDeployment;
  if(n?.royalDuty===m.id||n?.royalDuty?.id===m.id||n?.royalDuty?.campaign===m.id)delete n.royalDuty;
 }
}
function rrStage(s,m,stage){m.stage=stage;m.at=s.time;delete m.march;delete m.progress;}
const rrFallen=(s,r,m)=>m.roster.map(id=>s.people[id]).find(n=>n&&Number.isFinite(n.x+n.y))??m.last??s.buildings[r.flag];
function rrCargo(s,m,point,depot,h,r){
 const pack=m.supplies;if(!point||!rrCount(pack))return;
 if(depot&&rrLive(depot)){for(const [k,n] of Object.entries(pack))if(n>0)rrAdd(depot.stock,k,n);}
 else h.depositDrop?.(s,point,pack,r.flag);
 m.supplies={};
}
function rrCampRemove(s,m,h){
 const b=rrOwn(s.buildings,m.camp);
 if(!b)return;
 // The military shelter belongs to the field unit. Its own crew packs
 // the shelter before leaving; destroyed shelters produce no salvage.
 if(b.hp>0){delete s.buildings[b.id];h.campChanged?.(s);}
}
function rrTradeRecord(s,m){
 const q=m.trade;
 if(!q)return null;
 return q.type==='market'?rrOwn(s.markets,q.id):rrOwn(s.director?.events,q.id);
}
function rrClearEscort(s,m){
 const record=rrTradeRecord(s,m);
 if(record?.royalEscort===m.id){delete record.royalEscort;delete record.royalEscortUntil;}
}
function rrDisband(s,r,h,why){
 for(const id of r.members){
  const n=s.people[id];if(n?.royalRegiment===r.id)delete n.royalRegiment;
 }
 delete rrRec(s)[r.id];
 rrNote(s,h,'royal.regiment_disbanded',{regiment:r.id,flag:r.flag,captain:r.captain,why});
}
function rrComplete(s,r,m,h,outcome,roster=[],depot=null){
 const point=roster[0]??rrFallen(s,r,m);
 rrCargo(s,m,point,depot,h,r);rrClearEscort(s,m);rrFreed(s,r,m);
 const casualties=m.roster.filter(id=>s.people[id]?.hp===0||s.people[id]?.dead).length;
 r.last={id:m.id,kind:m.kind,outcome,at:s.time,casualties,unaccounted:Math.max(0,m.roster.length-roster.length-casualties)};
 rrNote(s,h,'royal.regiment_mission_finished',{regiment:r.id,captain:r.captain,flag:r.flag,...r.last});
 r.nextAt=s.time+Math.max(20,realmDayLength(s)*.14);
 delete r.mission;delete r.assembledAt;
 if(rrDead(s.people[r.captain]))rrDisband(s,r,h,'The Captain died; the commission ended after field duty closed.');
}
function rrAvailability(s,r){
 const live=royalRegimentRoster(s,r),sent=live.filter(n=>rrPotential(n)&&!rrBusyOutside(s,n)&&!n.royalDeployment);
 if(sent[0]?.id!==r.captain||sent.length<2)return [];
 const watch=Object.values(s.people).filter(n=>n.flag===r.flag&&n.watch&&rrPotential(n)&&!rrBusyOutside(s,n)&&!n.royalDeployment);
 const need=Math.min(2,watch.length);
 const keep=watch.filter(n=>!sent.includes(n)).length;
 let left=keep;
 const roster=sent.filter(n=>{
  if(!n.watch||left>=need)return true;
  left++;return false;
 });
 return roster[0]?.id===r.captain&&roster.length>=2?roster:[];
}
function rrRegister(s,r,kind,goal,h,request=null){
 const f=rrOwn(s.buildings,r.flag),captain=rrOwn(s.people,r.captain),roster=rrAvailability(s,r);
 if(!rrLive(f)||!rrCaptain(h,s,captain)||!roster.length)return rrNo('The Captain and a second free soldier must be ready while the home watch remains staffed.');
 const ration=Math.max(2,Math.ceil(roster.length/2)),needed=request?{}:kind==='camp'?{food:ration+1,water:ration+1,wood:4,fiber:3}:{food:ration,water:ration};
 const depot=rrSource(s,f,h,needed);
 if(!depot)return rrNo('The regiment needs enough unreserved food and water at its storehouse, plus wood and fiber for a field camp.');
 const mission={id:request?.id??rrNext(s,'mission'),...(request?{crown:request.crown,external:true}:{}),kind,stage:'assemble',at:s.time,
  roster:roster.map(n=>n.id),depot:depot.id,needed,supplies:{},goal:goal?.point??null,foe:goal?.foe??null,trade:goal?.trade??null,
  last:{x:captain.x,y:captain.y}};
 r.mission=mission;
 for(const n of roster){n.royalDeployment=mission.id;n.bed=false;}
 if(goal?.record){goal.record.royalEscort=mission.id;}
 rrNote(s,h,'royal.regiment_mission_started',{regiment:r.id,flag:r.flag,captain:r.captain,mission:mission.id,kind});
 return rrOk('The Captain has called the regiment to its storehouse.');
}
export function prepareRoyalRegiment(s,r,request,h){
 if(!r||!request||typeof request.id!=='string'||!request.id||rrRec(s)[r.id]!==r)return rrNo('There is no commissioned regiment to muster.');
 const m=r.mission;
 if(m?.id===request.id)return rrOk('The requested regiment is mustering.');
 if(m?.external&&!['return','breakCamp'].includes(m.stage))return rrNo('The regiment is already serving another royal campaign.');
 r.requestAt=s.time;r.reserveUntil=s.time+45;
 if(m){
  if(!['return','breakCamp'].includes(m.stage))recallRoyalRegiment(s,r,m.id,'Recalled to muster for a royal campaign.');
  return rrNo('The Captain is returning with the regiment before it can muster.');
 }
 return rrRegister(s,r,request.kind??'campaign',null,h,request);
}
export function royalRegimentReady(s,r,id){
 const m=r?.mission;
 if(m?.id!==id||m.stage!=='external'||!Number.isFinite(r.assembledAt))return false;
 const roster=royalRegimentRoster(s,r).filter(n=>m.roster.includes(n.id)),depot=rrOwn(s.buildings,m.depot);
 return !!(rrLive(depot)&&roster[0]?.id===r.captain&&roster.length>=2);
}
export function recallRoyalRegiment(s,r,id,outcome='The King recalled the regiment.'){
 const m=r?.mission;
 if(!m||m.id!==id||['return','breakCamp'].includes(m.stage))return false;
 for(const n of m.roster.map(id=>s.people[id])){
  if(n&&(n.royalDuty===id||n.royalDuty?.id===id||n.royalDuty?.campaign===id))delete n.royalDuty;
 }
 delete r.assembledAt;
 m.outcome=outcome;rrClearEscort(s,m);
 rrStage(s,m,m.camp&&s.buildings[m.camp]?.hp>0?'breakCamp':'return');
 return true;
}
function rrSiteOpen(s,f,h,x,y){
 if(!Number.isFinite(x+y)||distance(f,{x,y})<5||distance(f,{x,y})>21)return false;
 if(h.campSiteAllowed)return !!h.campSiteAllowed(s,f,x,y);
 if(h.sameRealmLand&&!h.sameRealmLand(s,f,{x,y}))return false;
 const tiles=foundationFootprint(s,x,y,.94);
 if(!tiles.flat)return false;
 for(const p of tiles.tiles){
  const a=p.x+.5,b=p.y+.5,claim=s.claims?.[cellKey(...chunkAt(a,b))],node=resourceAt(s,p.x,p.y);
  if((claim&&claim!==f.id)||terrain(s,p.x,p.y)==='peak'||waterTile(surfaceAt(s,p.x,p.y))||waterAt(s,p.x,p.y)>0||roadAt(s,p.x,p.y)||node&&node!=='clear'||h.blocked?.(s,a,b))return false;
 }
 return !Object.values(s.buildings??{}).some(b=>rrLive(b)&&distance(b,{x,y})<(b.radius??.9)+2) &&
  !Object.values(s.construction??{}).some(q=>distance(q,{x,y})<(q.radius??.9)+2);
}
function rrCampGoal(s,f,h){
 const a=hash(s.seed,Math.floor(f.x),Math.floor(f.y),1491)*Math.PI*2;
 for(let i=0;i<40;i++){
  const radius=7+(i%5)*2.8,angle=a+i*2.399963;
  const x=Math.floor(f.x+Math.cos(angle)*radius)+.5,y=Math.floor(f.y+Math.sin(angle)*radius)+.5;
  if(rrSiteOpen(s,f,h,x,y))return {point:{x,y}};
 }
 return null;
}
function rrEnemy(s,n,o,h){
 return rrLive(o)&&!o.bed&&n!==o&&(!h.sameRealmLand||h.sameRealmLand(s,n,o))&&(h.isEnemyOf?.(s,n,o)??!!o.creature);
}
function rrFoe(s,id){return rrOwn(s.foes,id)??rrOwn(s.people,id)??Object.values(s.players??{}).find(p=>p.id===id);}
function rrThreatGoal(s,f,cap,h){
 const t=Object.values(s.foes??{}).filter(o=>distance(o,f)<=29&&rrEnemy(s,cap,o,h))
  .sort((a,b)=>distance(a,f)-distance(b,f)||a.id.localeCompare(b.id))[0];
 return t?{foe:t.id,point:{x:t.x,y:t.y}}:null;
}
function rrTradeGoal(s,f,h){
 const t=rrTown(s,f);
 for(const [id,o] of Object.entries(s.markets??{})){
  if(o.flag!==f.id||o.royalEscort||!['loading','outbound','returning'].includes(o.phase)||o.abort)continue;
  const b=rrOwn(s.buildings,id);
  if(rrLive(b))return {trade:{type:'market',id},point:h.atBuilding(b),record:o};
 }
 for(const e of Object.values(s.director?.events??{})){
  if(e.plan?.kind!=='trade'||e.royalEscort||e.finished||!['assemble','load','outbound','resolve','return'].includes(e.stage))continue;
  const origin=rrOwn(s.director?.towns,e.plan.origin),banner=rrOwn(s.buildings,origin?.flag);
  if(!origin||!rrLive(banner))continue;
  if(origin.flag!==f.id&&(!t||!h.friendlyTrade?.(s,t,origin)||distance(origin,f)>28))continue;
  return {trade:{type:'event',id:e.plan.id},point:{x:e.plan.destination.x,y:e.plan.destination.y},record:e};
 }
 return null;
}
const rrPeacetime=(s,f)=>{const t=rrTown(s,f),id=t?.id??f.id;
 return !Object.values(s.director?.wars??{}).some(w=>w.state==='active'&&[id,f.id].some(k=>w.origin===k||w.target===k));};
export function retaskRoyalRegiment(s,p,id,command,h){
 const r=rrOwn(rrRec(s),id),f=r&&rrOwn(s.buildings,r.flag);
 if(!r||!rrCanKing(s,p,f,h))return rrNo('Choose a regiment under your own royal banner.');
 if(command==='automatic'){r.hold=false;r.reserveUntil=0;r.nextAt=s.time;return rrOk('The Captain will choose peacetime patrols.');}
 if(command==='disband'){
  if(r.mission)return rrNo('Recall the regiment and wait for it to return before disbanding it.');
  rrDisband(s,r,h,'The King dismissed the commission.');
  return rrOk('The commissioned regiment has been disbanded. Its soldiers remain in service.');
 }
 if(command==='recall'){
  if(r.mission?.external)return rrNo('Recall an active royal campaign from the campaign orders.');
  r.hold=true;
  if(!r.mission)return rrOk('The regiment will remain at its home settlement.');
  recallRoyalRegiment(s,r,r.mission.id);return rrOk('The Captain is recalling the regiment.');
 }
 if(!['escort','hunt','camp'].includes(command))return rrNo('Choose escort, hunt, field camp, recall, disband, or automatic duty.');
 if(r.mission)return rrNo('The regiment is already deployed. Recall it first and wait for its return.');
 if(!rrPeacetime(s,f))return rrNo('The settlement is at war. Use the royal campaign orders.');
 const goal=command==='escort'?rrTradeGoal(s,f,h):command==='hunt'?rrThreatGoal(s,f,s.people[r.captain],h):rrCampGoal(s,f,h);
 if(!goal)return rrNo(command==='escort'?'No eligible caravan is on this settlement’s route.':command==='hunt'?'No living threat was found nearby.':'There is no suitable dry field campsite nearby.');
 return rrRegister(s,r,command,goal,h);
}
export function royalEscortDelaysTrade(s,o){
 return !!(o?.royalEscort&&o.royalEscortUntil>s.time);
}
function rrMarch(s,m,roster,point,dt,h,speed=3){
 if(!point)return false;
 if(h.marchTownCompany)return h.marchTownCompany(s,m,roster,point,dt,speed)>=roster.length;
 let ready=0;
 for(const [i,n] of roster.entries()){
  const q={x:point.x+((i%3)-1)*.44,y:point.y+Math.floor(i/3)*.61};
  if(distance(n,q)<.78||h.walk(s,n,q,dt,speed))ready++;
 }
 return ready===roster.length;
}
function rrContacts(s,roster,point,h){
 const first=roster[0];
 const search=h.nearCombat?.(s,first.x,first.y,13)??Object.values(s.foes??{});
 return search.filter(o=>distance(o,point)<12&&roster.some(n=>distance(n,o)<10&&rrEnemy(s,n,o,h)&&(!h.battleVisible||h.battleVisible(s,n,o,10)))).slice(0,12);
}
function rrEat(s,m,force=false){
 if(!rrHolds(m.supplies,{food:1,water:1}))return false;
 if(!force&&(m.mealAt??0)>s.time)return true;
 m.mealAt=s.time+Math.max(25,realmDayLength(s)*.11);
 rrSpend(m.supplies,'food',1);rrSpend(m.supplies,'water',1);return true;
}
function rrEscort(s,r,m,roster,dt,h){
 const o=rrTradeRecord(s,m),track=m.trade;
 if(!o||o.royalEscort!==m.id){recallRoyalRegiment(s,r,m.id,'Caravan was withdrawn; regiment returned.');return;}
 const end=track.type==='market'?['done','cancelled'].includes(o.phase):o.finished;
 if(end){
  const intact=track.type==='market'?o.phase==='done':String(o.outcome??'').startsWith('goods exchanged');
  recallRoyalRegiment(s,r,m.id,!m.joined?'The regiment did not reach the caravan.':intact&&m.sawReturn?'Caravan was escorted through its return.':'Caravan did not complete its route.');return;
 }
 const runner=track.type==='market'?rrOwn(s.people,o.runner):o.plan.participants.map(k=>rrOwn(s.people,k)).find(rrLive);
 if(track.type==='market'&&o.runner&&!rrLive(runner)||track.type==='event'&&!rrLive(runner)){
  recallRoyalRegiment(s,r,m.id,'The caravan crew was lost.');return;
 }
 if(!runner){
  if(s.time-m.at>48)recallRoyalRegiment(s,r,m.id,'The caravan did not depart.');
  else rrMarch(s,m,roster,m.goal,dt,h);
  return;
 }
 if(o.phase==='returning'||['return','unload'].includes(o.stage))m.sawReturn=true;
 const contact=rrContacts(s,roster,runner,h);
 if(contact.length){
  const progress=m.fight??={};
  if(!h.campaignFightProgress||h.campaignFightProgress(s,progress,roster,contact)){
   o.royalEscortUntil=s.time+1;h.engage(s,roster,contact,runner,dt);return;
  }
  delete m.fight;o.royalEscortUntil=0;recallRoyalRegiment(s,r,m.id,'The escort could not reach the attackers.');return;
 }
 delete m.fight;
 if(!m.joined&&distance(roster[0],runner)<3.2){
  m.joined=true;
  rrNote(s,h,'royal.escort_joined',{regiment:r.id,caravan:track.id,mission:m.id});
 }
 if(!m.joined&&s.time-m.at>Math.max(72,distance(runner,m.goal??runner)/2+50)){
  recallRoyalRegiment(s,r,m.id,'The moving caravan could not be reached.');return;
 }
 if(distance(roster[0],runner)>4&&s.time-m.at<28&&distance(runner,s.buildings[r.flag]??runner)<23)o.royalEscortUntil=s.time+.7;
 if(!m.joined||distance(roster[0],runner)>2.1){
  const target={x:Math.floor(runner.x)+.5,y:Math.floor(runner.y)+.5};
  rrMarch(s,m,roster,target,dt,h,3.4);
 }
}
function rrHunt(s,r,m,roster,dt,h){
 const o=rrFoe(s,m.foe);
 if(!rrLive(o)||!rrEnemy(s,roster[0],o,h)){
  let outcome=!rrLive(o)?m.engaged?'The regiment helped clear the threat.':'The threat was already gone.':'The hostile withdrew from the area.';
  recallRoyalRegiment(s,r,m.id,outcome);return;
 }
 const banner=s.buildings[r.flag];
 if(distance(o,banner)>42||s.time-m.at>115){recallRoyalRegiment(s,r,m.id,'The hunt ended without reaching the hostile.');return;}
 if(roster.some(n=>distance(n,o)<11&&(!h.battleVisible||h.battleVisible(s,n,o,11)))){
  if(h.campaignFightProgress&&!h.campaignFightProgress(s,m.fight??={},roster,[o])){
   recallRoyalRegiment(s,r,m.id,'The hostile remained out of reach.');return;
  }
  if(!m.engaged){m.engaged=true;rrEat(s,m,true);rrNote(s,h,'royal.hunt_contact',{regiment:r.id,mission:m.id,foe:o.id});}
  h.engage(s,roster,[o],o,dt);return;
 }
 rrMarch(s,m,roster,{x:Math.floor(o.x)+.5,y:Math.floor(o.y)+.5},dt,h);
}
function rrCamp(s,r,m,roster,dt,h){
 const f=s.buildings[r.flag],p=m.goal,b=rrOwn(s.buildings,m.camp);
 if(m.camp&&!rrLive(b)){recallRoyalRegiment(s,r,m.id,'The protecting camp was destroyed.');return;}
 const threats=rrContacts(s,roster,p,h);
 if(threats.length){
  const battle=m.fight??={};
  if(!h.campaignFightProgress||h.campaignFightProgress(s,battle,roster,threats)){
   h.engage(s,roster,threats,p,dt);return;
  }
  delete m.fight;
 }
 if(!b){
  const approach={x:p.x+1.45,y:p.y};
  if(!rrMarch(s,m,roster,approach,dt,h)){
   if(s.time-m.at>50)recallRoyalRegiment(s,r,m.id,'The field camp site could not be reached.');
   return;
  }
  if(!rrSiteOpen(s,f,h,p.x,p.y)||!rrHolds(m.supplies,{wood:4,fiber:3})){
   recallRoyalRegiment(s,r,m.id,'The field camp site became unsuitable.');return;
  }
  m.work=(m.work??0)+dt*Math.min(3,roster.length);
  if(m.work<8)return;
  rrSpend(m.supplies,'wood',4);rrSpend(m.supplies,'fiber',3);rrEat(s,m,true);
  const id=rrNext(s,'camp');
  s.buildings[id]={id,x:p.x,y:p.y,type:'tent',flag:f.id,fieldCamp:true,regiment:r.id,generated:true,radius:.93,
   hp:65,stock:{},qualities:{},queue:[],facing:0,door:{hp:20,open:true,locked:false}};
  m.camp=id;m.guardedUntil=s.time+Math.max(32,realmDayLength(s)*.21);
  h.campChanged?.(s);
  rrNote(s,h,'royal.camp_established',{regiment:r.id,flag:r.flag,site:id,x:p.x,y:p.y});
  rrNotify(s,h,r,'The regiment has raised and posted a guard at the field camp.');
  return;
 }
 if(s.time>=m.guardedUntil){recallRoyalRegiment(s,r,m.id,'The guard term ended and the camp was packed.');return;}
 for(let i=0;i<roster.length;i++){
  const n=roster[i],a=i*2.399963,pin={x:b.x+Math.cos(a)*(1.5+i*.15),y:b.y+Math.sin(a)*(1.5+i*.15)};
  if(!h.blocked?.(s,pin.x,pin.y)&&distance(n,pin)>.46)h.walk(s,n,pin,dt,2.2);
 }
}
function rrTickMission(s,r,m,dt,h){
 const members=royalRegimentRoster(s,r).filter(n=>m.roster.includes(n.id)&&n.royalDeployment===m.id&&!n.prisoner&&!n.captured&&(!n.event||m.external)),
  depot=rrOwn(s.buildings,m.depot),f=rrOwn(s.buildings,r.flag),lead=members[0];
 if(!lead){
  // The campsite is real cover. If the company is lost, nobody
  // teleports over to pack it. It remains as a temporary abandoned tent.
  const camp=rrOwn(s.buildings,m.camp);if(camp)camp.abandoned=true;
  rrComplete(s,r,m,h,'The regiment was lost in the field.');return;
 }
 m.last={x:lead.x,y:lead.y};
 if((!rrLive(f)||!rrLive(s.people[r.captain]))&&!['return','breakCamp','external'].includes(m.stage))recallRoyalRegiment(s,r,m.id,'The survivors withdrew after losing command.');
 if(m.stage==='external'){
  const operation=s.crowns?.[m.crown]?.campaign;
  if(!rrDead(s.people[r.captain])||operation?.id===m.id&&operation.phase!=='resolved')return;
  recallRoyalRegiment(s,r,m.id,'The regiment withdrew after losing its Captain.');
 }
 if(m.stage==='assemble'){
  if(!rrLive(depot)){recallRoyalRegiment(s,r,m.id,'The storehouse was lost before departure.');return;}
  if(!rrMarch(s,m,members,h.atBuilding(depot),dt,h,2.8)){
   if(s.time-m.at>55)recallRoyalRegiment(s,r,m.id,'The company could not gather at the storehouse.');
   return;
  }
  if(m.external){r.assembledAt=s.time;rrStage(s,m,'external');return;}
  if(!Object.entries(m.needed).every(([k,n])=>(h.freeAt?.(s,depot,k)??depot.stock[k]??0)>=n)){
   recallRoyalRegiment(s,r,m.id,'Reserved rations were unavailable when the company gathered.');return;
  }
  for(const [k,n] of Object.entries(m.needed)){rrSpend(depot.stock,k,n);rrAdd(m.supplies,k,n);}
  rrStage(s,m,'outbound');m.mealAt=s.time+Math.max(25,realmDayLength(s)*.11);return;
 }
 if(m.stage==='breakCamp'){
  const b=rrOwn(s.buildings,m.camp);
  if(!rrLive(b)){rrStage(s,m,'return');return;}
  const at={x:b.x+1.44,y:b.y};
  if(!rrMarch(s,m,members,at,dt,h,2.65)){
   if(s.time-m.at>55){b.abandoned=true;rrStage(s,m,'return');}
   return;
  }
  m.unpack=(m.unpack??0)+dt*Math.min(3,members.length);
  if(m.unpack<5)return;
  const occupied=Object.values(s.players??{}).some(n=>rrLive(n)&&n.inside===b.id)||
   Object.values(s.people??{}).some(n=>!members.includes(n)&&rrLive(n)&&n.inside===b.id);
  if(occupied){
   if(s.time-m.at>55){b.abandoned=true;rrStage(s,m,'return');}
   return;
  }
  rrCampRemove(s,m,h);rrAdd(m.supplies,'wood',2);rrAdd(m.supplies,'fiber',1);
  rrStage(s,m,'return');return;
 }
 if(m.stage==='return'){
  const home=rrLive(depot)?depot:rrLive(f)?f:null;
  if(!home){rrComplete(s,r,m,h,m.outcome??'No safe home remained.',members);return;}
  if(rrMarch(s,m,members,h.atBuilding(home),dt,h,3.05)){
   rrComplete(s,r,m,h,m.outcome??'Returned to the settlement.',members,home===depot?depot:null);
  }else if(s.time-m.at>Math.max(95,Math.min(900,distance(lead,home)/1.4+65)))rrComplete(s,r,m,h,'The survivors could not reach home.',members);
  return;
 }
 if(!rrEat(s,m)&&m.mealAt<=s.time){recallRoyalRegiment(s,r,m.id,'The regiment returned when rations ran low.');return;}
 if(m.kind==='escort')rrEscort(s,r,m,members,dt,h);
 else if(m.kind==='hunt')rrHunt(s,r,m,members,dt,h);
 else if(m.kind==='camp')rrCamp(s,r,m,members,dt,h);
}
export function advanceRoyalRegiments(s,dt,h){
 const rows=Object.values(rrRec(s));
 for(const r of rows){
  if(r.mission){rrTickMission(s,r,r.mission,dt,h);continue;}
  if(rrDead(s.people[r.captain])){rrDisband(s,r,h,'Captain died; the soldiers returned to the settlement’s roster.');continue;}
  if(r.hold||s.time<(r.nextAt??0)||s.time<(r.reserveUntil??0)||h.isNight?.(s))continue;
  const f=rrOwn(s.buildings,r.flag),captain=rrOwn(s.people,r.captain);
  if(!rrLive(f)||!rrCaptain(h,s,captain)||!rrPeacetime(s,f))continue;
  const caravan=rrTradeGoal(s,f,h),foe=rrThreatGoal(s,f,captain,h),camp=!caravan&&!foe&&rrCampGoal(s,f,h);
  const kind=caravan?'escort':foe?'hunt':camp?'camp':null;
  const act=kind&&rrRegister(s,r,kind,caravan??foe??camp,h);
  if(!act?.ok)r.nextAt=s.time+14;
 }
}
