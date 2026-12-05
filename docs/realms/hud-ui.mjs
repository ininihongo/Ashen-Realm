import {equippedSpecial,specialNode} from './special-tree.mjs';
import {STATS} from './rules.mjs';
const escapes={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const safe=s=>String(s).replace(/[&<>"']/g,c=>escapes[c]);
const vitals=[
 ['hp','Health','#d9726a'],['mana','Mana','#8ba9f2'],['stamina','Stamina','#e6b968'],['food','Food','#a1c679'],['water','Water','#70c5d8'],['xp','XP','#dbb671']
];
const glyphs={
 strength:['#efae89','m4 20 4-4m-.9-4.8 5.7 5.7M8.5 15.5 18 6l2-2v4l-9.1 9.1'],
 perception:['#afe0d0','M2.5 12s3.5-5 9.5-5 9.5 5 9.5 5-3.5 5-9.5 5-9.5-5-9.5-5Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'],
 endurance:['#f1a48f','M12 20s-8-4.7-8-10A4 4 0 0 1 12 8a4 4 0 0 1 8 2c0 5.3-8 10-8 10Z M7 13h3l1.2-3 1.8 5 1.2-2H17'],
 charisma:['#ebce85','M7 5v15m0-14c3 0 4-2 10-1v9c-6-1-7 1-10 1m-1 5h4'],
 intelligence:['#c8a9f7','M12 3c0 4-2 7-6 9 4 1 6 4 6 9 1-5 4-8 7-9-3-2-6-5-7-9Z M5 5v4M3 7h4m12 10v4m-2-2h4'],
 agility:['#a6da95','M3 7h8M2 12h11m-8 5h7m2-12 7 7-7 7'],
 luck:['#dfce7d','M12 21v-5m0-5c-5-6 2-10 2-5 5-3 7 3 1 6 7-1 7 6 2 5-3 0-4-2-5-5-1 5-8 6-8 2 0-3 4-3 8-2-6-2-6-7-2-7 3 0 3 3 2 6Z']
};
export function unlockedMoves(p,time){
 const old=Object.entries(STATS).flatMap(([stat,[,name,description]],i)=>{
  if(!(p?.stats?.[stat]>=4))return [];
  return [{id:stat,stat,name,description,hotkey:i+1,seconds:Math.max(0,Math.ceil((p.cooldowns?.[stat]??0)-time))}];
 });
 return [...old,...equippedSpecial(p).flatMap((id,i)=>{
  const n=specialNode(id);return n?[{id,stat:n.stat,tree:true,name:n.name,description:n.description,hotkey:[8,9,0][i],seconds:Math.max(0,Math.ceil((p.cooldowns?.[id]??0)-time))}]:[];
 })];
}
export function metersHTML(p,healthMax,needsMax){
 return vitals.map(([key,label,color])=>{
  const max=key==='hp'?healthMax:key==='food'||key==='water'?needsMax:key==='xp'?50:100;
  const n=key==='xp'?(p.xp??0)%50:p[key]??0,value=Math.max(0,Math.min(max,Math.round(n)));
  return '<div class="hud-meter '+key+'" data-meter="'+key+'"><span>'+label+'</span><span class="track" role="meter" aria-label="'+label+'" aria-valuemin="0" aria-valuemax="'+max+'" aria-valuenow="'+value+'"><i style="--fill:'+color+';--percent:'+Math.max(0,Math.min(100,max?100*n/max:0)).toFixed(1)+'%"></i></span><small>'+value+'</small></div>';
 }).join('');
}
export function presentAbilities(bar,p,time){
 const moves=unlockedMoves(p,time),fingerprint=moves.map(o=>o.id).join('/');
 bar.hidden=!moves.length;
 if(bar.dataset.moves!==fingerprint){
  bar.dataset.moves=fingerprint;
  bar.innerHTML=moves.map(o=>{
   const [tone,path]=glyphs[o.stat];
   return '<button type="button" class="ability-slot'+(o.tree?' earned-move':'')+'" data-special="'+o.id+'" aria-label="'+safe(o.name)+'" data-tip-native="'+safe(o.name+' · Shift+'+o.hotkey+' · '+o.description)+'" style="--tone:'+tone+'"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg><kbd>'+o.hotkey+'</kbd><span class="cool" aria-hidden="true"></span></button>';
  }).join('');
 }
 for(const o of moves){
  const b=bar.querySelector('[data-special="'+o.id+'"]'),cooling=o.seconds>0,disabled=cooling||p.hp<=0;
  if(b.disabled!==disabled)b.disabled=disabled;
  if(b.dataset.cooling!==String(cooling)){
   b.dataset.cooling=String(cooling);
   b.setAttribute('aria-label',o.name+(cooling?' (recovering)':''));
  }
  const display=cooling?String(o.seconds):'',clock=b.querySelector('.cool');
  if(clock.textContent!==display)clock.textContent=display;
 }
}
