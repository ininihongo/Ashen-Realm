import {GEAR,display} from './rules.mjs';
import {jobFromWords} from './campaign.mjs';

export const ASHEN_REPOSITORY='https://github.com/ininihongo/Ashen-Realm';
const recentRadio=(d,report)=>{
 const isThread=q=>report.person?q.person===report.person&&q.banner===report.banner:!q.person;
 const own=(d.reports??[]).filter(q=>q.id!==report.id&&isThread(q)).slice(-3);
 return own.map(q=>({side:q.kind==='question'?'player':'npc',text:q.text.slice(0,160),
  ...(q.reply?{answer:d.reports.find(v=>v.id===q.reply)?.text.slice(0,250)??null}:{})}));
};
export function radioContext(s,id){
 const d=s.director,r=d?.reports.find(x=>x.id===id&&x.kind==='question'&&!x.reply);
 if(!r)return null;
 const n=s.people[r.person],t=d.towns[r.town],site=s.buildings[n?.job],letter=d.messengers?.[r.mission],mode=d.radioMode??'manual';
 return {id:r.id,mode,r,n,t,site,letter,speaker:n?.name??'Dungeon Master',voice:n?.persona?.voice??'',
  recent:recentRadio(d,r),campaignThemes:d.catalog?.hooks?.slice(0,5).map(x=>({kind:x.kind,title:x.title,premise:x.premise}))??[],
  job:d.jobs?Object.keys(d.jobs):[],
  quest:Object.values(s.players[2].quests).find(q=>q.person===n?.id&&['offered','active'].includes(q.state))??null,
  canAssign:!!n?.home&&n.settled&&!n.leader&&!n.unit&&!n.party&&!s.buildings[n.flag]?.generated&&!r.banner&&!letter,
  parsedJob:jobFromWords(d,r.text)};
}
function orderRequest(text){
 return /^(?:please )?(?:i want you to |could you |can you |your job is to |you will )?(?:work as\b|gather (?:wood|food|water)\b|chop wood\b|haul supplies\b|collect gold\b|assign\b|be (?:a|the)\b)/i.test(text.trim());
}
export function radioScript(c){
 const text=c.r.text.trim().toLowerCase(),n=c.n,quest=c.quest;
 if(c.letter?.phase==='waiting'){
  const answer=/^(?:i (?:accept|will help)|yes\b|agreed\b|you (?:have my|can count on me))/.test(text)?'accepted':
               /^(?:i (?:decline|refuse|won't)|no\b|not this time\b)/.test(text)?'declined':null;
  return answer?{reply:answer==='accepted'?'I’ll carry your answer home. Thank you.':'I understand. I’ll carry your answer home.',decision:answer}:
   {reply:'I can tell my home what you decide. Will you accept the request, or decline it?'};
 }
 if(c.canAssign&&orderRequest(c.r.text)){
  if(c.parsedJob)return {reply:'Understood. I’ll take that work if the settlement has the right place for it.',job:c.parsedJob};
  return {reply:'I don’t know that trade yet. Which supplies should I take, where should I go, and what should I do when I get there?'};
 }
 if(c.site?.type==='smith'&&/craft|forge|weapon|armou?r|smith|make/.test(text)){
  const named=Object.values(GEAR).find(g=>text.includes(g.name.toLowerCase()));
  return {reply:named?'I can make a '+named.name.toLowerCase()+'. Bring me '+Object.entries(named.cost).map(([k,v])=>v+' '+display(k).toLowerCase()).join(', ')+', and we can start.':
   'I can forge swords, axes, armor, and tools. Open Use Room at the forge to check the recipes and commission what you need.'};
 }
 if(/quest|request|help|work/.test(text)&&quest)return {reply:quest.kind==='supplies'?'I need '+quest.qty+' '+display(quest.item).toLowerCase()+'. The details are in my conversation.':
   quest.kind==='scout'?'I need someone to check the survey point. The quest has the route.':'There’s trouble beyond town. The hunt in my conversation marks where it was last seen.'};
 if(c.r.banner)return {reply:'You’re speaking for your own banner, and I speak for '+(c.t?.name??'this settlement')+'. Tell me whether you came for trade, aid, or terms.'};
 if(n&&/^(?:hello|hi|good (?:day|morning)|greetings)\b/.test(text))return {reply:(c.voice?c.voice+' ':'')+'I’m '+n.name+'. '+(c.site?'You can find me at the '+display(c.site.type).toLowerCase()+'.':'What brings you to town?')};
 return {reply:n?(c.voice?c.voice+' ':'')+'I can tell you about my work or any request I have for you. What do you want to know?':
  'Your radio is open. To hear a local voice, speak to a resident or use a town’s flag. Your journey and decisions are kept in your realm’s journal.'};
}
export function radioMutation(c,proposal){
 // The request's real source fixes all actor and realm scope. The model never chooses IDs or sends tools.
 const safe=(v,max)=>typeof v==='string'?v.replace(/[\x00-\x1f]/g,' ').trim().slice(0,max):'';
 const reply=safe(proposal?.reply,390);if(!reply)return null;
 const validDecision=['accepted','declined','negotiated'].includes(proposal.decision)&&c.letter?.phase==='waiting';
 const scriptDecision=radioScript(c).decision;
 const acceptedDecision=validDecision&&proposal.decision===scriptDecision?proposal.decision:null;
 const job=c.canAssign&&orderRequest(c.r.text)&&c.parsedJob&&proposal.job===c.parsedJob?c.parsedJob:null;
 const title=safe(proposal.quest_title,72),description=safe(proposal.quest_text,180);
 const quest=!job&&!acceptedDecision&&c.n&&!c.letter&&!c.r.banner&&!c.quest&&/\b(?:quest|request|job for me|need help)\b/i.test(c.r.text)&&
  ['supplies','scout','hunt'].includes(proposal.quest_kind)&&title&&description?{title,text:description,kind:proposal.quest_kind}:null;
 const relation=acceptedDecision==='accepted'?4:acceptedDecision==='declined'?-2:0;
 return {reply,acceptedDecision,relation,job,quest};
}
