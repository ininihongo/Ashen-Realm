import {STATS} from './rules.mjs';
import {SPECIAL_MAX,specialBranch,specialRank,ownsSpecial,equippedSpecial} from './special-tree.mjs';

export function renderSpecialTree(p,selected='strength'){
 const stat=Object.hasOwn(STATS,selected)?selected:'strength';
 const [name,classic]=STATS[stat],rank=specialRank(p,stat),{nodes,counts,bank}=specialBranch(p,stat),slots=equippedSpecial(p);
 const tabs=Object.entries(STATS).map(([id,[label]])=>'<button type="button" data-act="specialTab" data-stat="'+id+
  '" aria-label="'+label+'" aria-pressed="'+(stat===id)+'"><b>'+label[0]+'</b><span>'+specialRank(p,id)+'</span></button>').join('');
 const rows=Array.from({length:4},(_,i)=>{
  const open=i===0||counts[i-1]>0;
  const tier=nodes.filter(n=>n.tier===i);
  const cards=tier.map((n,j)=>{
   // Hidden names/effects never leave the data catalog or enter the DOM,
   // including tooltips and accessibility labels.
   if(!open)return '<div class="special-card special-unknown" role="img" aria-label="Locked upgrade '+(j+1)+'">????</div>';
   const done=ownsSpecial(p,n.id);
   const slot=slots.indexOf(n.id),note=n.description+(n.cooldown?' Cooldown: '+n.cooldown+' s.':'');
   return '<div class="special-card'+(done?' special-known':'')+'"><span class="special-title" tabindex="0" title="'+note+'">'+n.name+'</span>'+
    '<small class="special-description">'+note+'</small>'+
    (done?(n.cooldown?'<div class="special-card-actions"><button type="button" data-act="specialMove" data-id="'+n.id+'">Use</button>'+
     [0,1,2].map(k=>'<button type="button" data-act="specialSlot" data-id="'+n.id+'" data-slot="'+k+'" aria-label="'+(k===slot?'Remove from':'Equip in')+' move slot '+(k+1)+'" aria-pressed="'+(k===slot)+'">'+(k+1)+'</button>').join('')+'</div>':'<span class="special-owned">Learned</span>'):
     '<button type="button" data-act="specialLearn" data-id="'+n.id+'"'+(bank<1?' disabled':'')+'>Learn · 1 sub-point</button>')+'</div>';
  }).join('');
  return '<section class="special-tier"><h3>Tier '+(i+1)+(i===3?' · Signature moves':'')+'</h3>'+
   (!open?'<p>Learn one upgrade in Tier '+i+' to reveal this row.</p>':'')+'<div class="special-grid" data-cols="'+tier.length+'">'+cards+'</div></section>';
 }).join('');
 return '<div class="special-tree"><p><strong>'+p.points+' SPECIAL points</strong> · Earn one sub-point per 5 ranks, usable only in that letter. Learn one upgrade in a row to reveal the next.</p>'+
  '<div class="special-tabs" role="group" aria-label="SPECIAL attributes">'+tabs+'</div><div class="special-heading"><div><h2>'+name+' · '+rank+' / '+SPECIAL_MAX+'</h2>'+
  '<p>'+bank+' available sub-point'+(bank===1?'':'s')+(rank<SPECIAL_MAX?' · Next at rank '+(Math.floor(rank/5)+1)*5:'')+'<br>'+classic+(rank>=4?' unlocked':' unlocks at rank 4')+'</p></div>'+
  '<button type="button" data-act="stat" data-stat="'+stat+'"'+(!p.points||rank>=SPECIAL_MAX?' disabled':'')+'>Raise '+name+'</button></div>'+rows+'</div>';
}
