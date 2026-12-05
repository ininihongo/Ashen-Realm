// Durable advancement for settlement residents. Hero XP and hostile power are separate systems.
import {DAY,realmCalendarTime,realmOption} from './world.mjs';

export const CIVIC_MAX_LEVEL=10;
export const CIVIC_RANK_THRESHOLDS=Object.freeze([0,45,100,165,240,325,420,525,640,765]);
const MAX_XP=CIVIC_RANK_THRESHOLDS.at(-1),VERSION=1,SPECIAL_EVERY=3;
const STAT_KEYS=['strength','perception','endurance','charisma','intelligence','agility','luck'];
const DAILY_LIMIT={labor:16,combat:40};
const workStat={
 builder:'strength',lumber:'strength',mine:'strength',smith:'strength',bloomery:'strength',
 market:'charisma',bank:'charisma',tavern:'charisma',gatherer:'perception',
 store:'endurance',farmstead:'endurance',university:'intelligence',
 loomhouse:'agility',dyehouse:'agility',joinery:'agility',tannery:'agility',pottery:'agility',glassworks:'perception'
};
const finite=(v,d)=>Number.isFinite(v)?v:d;
const int=(v,min,max,d=min)=>Math.max(min,Math.min(max,Math.floor(finite(v,d))));
const isResident=n=>!!n?.settled&&!n.role&&!n.creature&&!n.warKind&&!n.child&&!n.ghost&&!n.dead&&n.hp>0;
export const isCivicMilitary=n=>!!(n?.unit||n?.watch||n?.captainFor);
const belongs=(s,n)=>isResident(n)&&Object.hasOwn(s?.people??{},n.id)&&s.people[n.id]===n;
const dayOf=s=>Math.floor(finite(realmCalendarTime(s),0)/DAY);
const levelAt=xp=>CIVIC_RANK_THRESHOLDS.reduce((count,threshold)=>count+Number(xp>=threshold),0);
const knownProfiles=new WeakSet();

export function civicRankLevel(n){
 return levelAt(int(n?.civicRank?.xp,0,MAX_XP));
}
export function civicRankSpecial(n,stat){
 if(!STAT_KEYS.includes(stat)||!n?.civicRank)return 0;
 return int(n.civicRank.special?.[stat],0,Math.floor(civicRankLevel(n)/SPECIAL_EVERY));
}
export function isCivicCaptain(n){
 return isResident(n)&&isCivicMilitary(n)&&n.militaryRank==='captain'&&civicRankLevel(n)===CIVIC_MAX_LEVEL;
}
export function promoteCivicCaptain(s,n){
 if(!belongs(s,n)||!isCivicMilitary(n)||civicRankLevel(n)!==CIVIC_MAX_LEVEL||n.militaryRank==='captain')return false;
 n.militaryRank='captain';return true;
}

function syncRankHealth(n,r,oldLevel=r.level){
 const top=r.baseHp+(r.level-1)*3;
 // Advancing increases potential health, never the live health meter. Existing damage stays.
 if(r.level>1||oldLevel>1)n.maxHp=top;
}
function init(s,n,day=dayOf(s)){
 const old=n.civicRank;
 if(old&&knownProfiles.has(old))return old;
 const saved=old&&typeof old==='object'&&old.version===VERSION?old:null;
 const xp=int(saved?.xp,0,MAX_XP),level=levelAt(xp);
 const first=Math.min(day,int(saved?.sinceDay,-1e8,1e8,day));
 const validDay=Number.isSafeInteger(saved?.gainDay)&&saved.gainDay===day;
 const special={};let points=Math.floor(level/SPECIAL_EVERY);
 for(const k of STAT_KEYS){
  const value=int(saved?.special?.[k],0,points);
  if(value){special[k]=value;points-=value;}
 }
 if(points)special.endurance=(special.endurance??0)+points;
 const marker=int(saved?.lastLifeDay,-1e8,1e8,day);
 const before=finite(n.maxHp,100);
 const baseHp=Math.max(1,finite(saved?.baseHp,before));
 const r={version:VERSION,xp,level,baseHp,sinceDay:first,lastLifeDay:Math.max(first,Math.min(day,marker)),
  gainDay:day,labor:validDay?int(saved.labor,0,DAILY_LIMIT.labor):0,combat:validDay?int(saved.combat,0,DAILY_LIMIT.combat):0,special};
 syncRankHealth(n,r);n.civicRank=r;knownProfiles.add(r);
 return r;
}
function dailyBudget(r,day){
 // Calendar changes preserve time of day. A malformed clock rollback must not refill this bucket.
 if(day>r.gainDay){r.gainDay=day;r.labor=0;r.combat=0;}
}
function credit(s,n,r,source,base,stat){
 let granted=0;
 if(base>0&&r.xp<MAX_XP){
  if(source!=='life'){
   base=Math.min(base,DAILY_LIMIT[source]-r[source]);
   r[source]+=base;
  }
  const xp=int(Math.round(base*(realmOption(s,'experience')??1)),0,MAX_XP);
  granted=Math.min(MAX_XP-r.xp,xp);
  const oldLevel=r.level;
  r.xp+=granted;r.level=levelAt(r.xp);
  const points=Math.floor(r.level/SPECIAL_EVERY)-Math.floor(oldLevel/SPECIAL_EVERY);
  if(points>0)r.special[stat]=(r.special[stat]??0)+points;
  if(r.level!==oldLevel)syncRankHealth(n,r,oldLevel);
 }
 const promoted=promoteCivicCaptain(s,n);
 return granted||promoted?{granted,xp:r.xp,level:r.level,promoted}:null;
}

export function advanceCivicLife(s,n){
 if(!belongs(s,n))return null;
 const day=dayOf(s),r=init(s,n,day);
 // Check service even without XP: a veteran civilian may enlist after reaching level ten.
 if(day<=r.lastLifeDay)return credit(s,n,r,'life',0,'endurance');
 r.lastLifeDay=day;dailyBudget(r,day);
 // Award one living day, not the calendar age of a pre-existing save or unloaded settlement.
 return credit(s,n,r,'life',10,'endurance');
}

export function awardCivicLabor(s,n,units=1){
 if(!belongs(s,n)||!Number.isSafeInteger(units)||units<=0)return null;
 const day=dayOf(s),r=init(s,n,day);dailyBudget(r,day);
 return credit(s,n,r,'labor',Math.min(6,units)*2,workStat[s.buildings?.[n.job]?.type]??'endurance');
}

export function awardCivicCombat(s,n,{damage=0,defeated=false,stat}={}){
 if(!belongs(s,n)||!Number.isFinite(damage)||damage<=0)return null;
 const day=dayOf(s),r=init(s,n,day);dailyBudget(r,day);
 // Caller supplies actual hostile HP loss after armor/block, not attack attempts or friendly fire.
 const earned=Math.min(8,Math.max(1,Math.floor(damage/6)))+(defeated?15:0);
 const fallback={melee:'strength',ranged:'perception',magic:'intelligence'}[n.unit?.kind]??'endurance';
 return credit(s,n,r,'combat',earned,STAT_KEYS.includes(stat)?stat:fallback);
}
