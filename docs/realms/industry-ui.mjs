import {activeIndustryBatch,INDUSTRY_RECIPES,industryRecipes,LOCKPICK_SKILL_TEXT,lockpickCraftReady} from './industry.mjs';

export function industryPane(s,p,b,{button,esc,display}){
 const q=activeIndustryBatch(p),plans=industryRecipes(b.type);
 if(!plans.length)return '';
 let out='<h3>Workshop batches</h3>';
 if(p.inside!==b.id||Math.round(p.houseHeight??0)!==0)return out+'<p>Walk inside on the ground floor to work here.</p>';
 if(q){
  const recipe=INDUSTRY_RECIPES[q.item];
  if(!(s.buildings[q.station]?.hp>0))return out+'<p>Your previous workshop is ruined.</p>'+button('Recover ingredients',{act:'industry',mode:'recover'});
  if(q.station!==b.id)return out+'<p>Collect your earlier batch at the '+esc(display(s.buildings[q.station].type).toLowerCase())+' before starting a new one.</p>';
  if(s.time>=q.ready)return out+'<p>'+esc(recipe?.name??'Batch')+' is ready.</p>'+button('Collect batch',{act:'industry',mode:'claim',id:b.id});
  return out+'<p>'+esc(recipe?.name??'Batch')+' in progress · '+Math.ceil(q.ready-s.time)+' seconds left. You can leave and return.</p>';
 }
 out+='<p class="dim">A batch uses the listed goods from your pack. Bring raw hides and grain from farm markets; dig sand or clay from suitable ground.</p>';
 if(b.type==='farmstead')out+='<p class="dim">Reserve a grain from your previous harvest for seed.</p>';
 return out+'<div class="loot-grid">'+plans.map(r=>'<article class="loot-card" data-tip-kind="recipe" data-tip-id="'+esc(r.item)+'"><strong>'+esc(r.count+' × '+r.name)+'</strong><small>'+
  esc(Object.entries(r.inputs).map(([k,n])=>n+' '+display(k)+' ('+(p.pack[k]??0)+' in pack)').join(' · ')+' · '+r.seconds+' s')+'</small>'+
  (r.item==='lockpick'?'<small>'+esc(LOCKPICK_SKILL_TEXT)+'</small>':'')+
  (r.item!=='lockpick'||lockpickCraftReady(p)?button(r.label,{act:'industry',id:b.id,mode:'start',item:r.item}):'')+'</article>').join('')+'</div>';
}
