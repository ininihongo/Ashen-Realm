const kinds={party:'Party',faction:'Faction',friend:'Friendship',marriage:'Marriage'};
const valid=role=>Number.isSafeInteger(role)&&role>=2&&role<=10;
const fresh=r=>r&&Array.isArray(r.incoming)&&Array.isArray(r.outgoing)&&Array.isArray(r.friends);
const help={
 party:'Party members may pick up the leader’s belongings. They cannot build in the leader’s territory.',
 faction:'Faction membership starts without access. The faction owner can grant Building, Interaction, or Jobs separately.',
 friend:'Friends can see each other’s character, online status, reported ping and last known map region in this realm.',
 marriage:'Both players must accept. An eligible adult couple of opposite genders can choose to try for a child at the same bed at night, up to three children together.'
};
export function socialPane({role,target,view,peers,near,button,esc,memberTabs={}}){
 if(!fresh(view))return '<p>Player relationships are available when connected to an updated multiplayer host.</p>';
 const detail=target!=null;
 const name=i=>peers?.[i]?.name??(i===role?'You':'Player '+i);
 const label=i=>i===role?'You':name(i);
 const incoming=view.incoming.filter(o=>kinds[o.kind]&&valid(o.from)&&(!detail||o.from===target));
 const outgoing=view.outgoing.filter(o=>kinds[o.kind]&&valid(o.to)&&(!detail||o.to===target));
 const describe=i=>esc(name(i))+' · '+(peers?.[i]?.online?'Online':'Offline');
 let out=detail?'<p class="dim">'+describe(target)+'</p>':'<p class="dim">Your friends, invitations and memberships in this realm. Location is shown by map region, not exact coordinates.</p>';
 if(incoming.length)out+='<h3>Incoming offers</h3><ul class="social-list">'+incoming.map(o=>'<li><b>'+kinds[o.kind]+' from '+esc(name(o.from))+'</b><p>'+help[o.kind]+'</p>'+
  button('Accept',{act:'socialReply',id:o.id,accept:'yes'})+' '+button('Decline',{act:'socialReply',id:o.id})+'</li>').join('')+'</ul>';
 if(outgoing.length)out+='<h3>Awaiting a reply</h3><ul class="social-list">'+outgoing.map(o=>'<li>'+kinds[o.kind]+' offered to '+esc(name(o.to))+'</li>').join('')+'</ul>';
 if(detail){
  out+='<div class="replyChoices">';
  if(peers?.[target]?.online){
   for(const kind of Object.keys(kinds)){
    const group=view[kind],same=group?.members?.includes(target);
    if(same&&group.owner===role){out+=button('Remove from '+kind,{act:'socialKick',kind,target});continue;}
    if(!near||same||outgoing.some(o=>o.kind===kind))continue;
    if(kind==='friend'&&view.friends.includes(target)||kind==='marriage'&&view.spouse||group?.owner&&group.owner!==role)continue;
    const action={party:'Invite to party',faction:'Invite to faction',friend:'Offer friendship',marriage:'Offer marriage'}[kind];
    out+=button(action,{act:'socialOffer',kind,target});
   }
  }
  if(view.friends.includes(target))out+=button('Remove friend',{act:'socialLeave',kind:'friend',target});
  out+='</div>';
  return out+'<p class="dim">'+help.party+' '+help.faction+'</p>';
 }
 out+='<h3>Friends</h3>';
 if(!view.friends.length)out+='<p>No friends yet. Stand next to another player and press E or choose Interact to offer friendship.</p>';
 else out+='<ul class="social-list">'+view.friends.filter(valid).map(i=>{
  const p=peers?.[i],who=p?.online?'Online':'Offline';
  const region=Array.isArray(p?.region)&&p.region.length===2&&p.region.every(Number.isSafeInteger)?' · Region '+p.region.join(' / '):' · Region unknown';
  const ping=p?.online&&Number.isFinite(p?.ping)?' · '+p.ping+' ms':'';
  const hero=[p?.gender,Number.isSafeInteger(p?.level)?'Lvl '+p.level:null].filter(Boolean).join(' · ');
  return '<li><b>'+esc(name(i))+'</b><p>'+esc(who+ping+region+(hero?' · '+hero:''))+'</p>'+button('Remove friend',{act:'socialLeave',kind:'friend',target:i})+'</li>';
 }).join('')+'</ul>';
 for(const kind of ['party','faction']){
  const g=view[kind];
  if(!g)continue;
  const perms={build:['Building','Place, build, upgrade, demolish and cancel construction.'],interact:['Interaction','Use private building services, deposit and withdraw stock, and pick up loose belongings.'],jobs:['Jobs','Assign or change your settlement’s resident jobs.']};
  out+='<h3>'+kinds[kind]+'</h3><p>Led by '+esc(label(g.owner))+'</p>'+
   (kind==='faction'?'<p class="dim">'+help.faction+'</p>':'')+
   '<ul class="social-list">'+(g.members??[]).filter(valid).map(i=>{
    const edit=g.owner===role&&i!==role;
    const remove=edit?button('Remove',{act:'socialKick',kind,target:i}):'';
    if(kind!=='faction'||!edit){
     const yours=kind==='faction'&&i===role&&g.owner!==role?(g.permissions?.[i]??[]).filter(k=>Object.hasOwn(perms,k)).map(k=>perms[k][0]):null;
     return '<li>'+esc(label(i))+(yours?' · '+(yours.join(', ')||'No permissions'):'')+' '+remove+'</li>';
    }
    const ids=g.permissions?.[i]??[];
    return '<li><details data-faction-member="'+i+'"'+(memberTabs[i]?' open':'')+'><summary>'+esc(label(i))+
     ' · '+ids.length+' / 3 permissions</summary><div class="faction-permissions">'+
     Object.entries(perms).map(([key,[caption,detail]])=>'<label><input type="checkbox" data-faction-seat="'+i+'" data-faction-permission="'+key+'"'+(ids.includes(key)?' checked':'')+'><span><b>'+caption+'</b><small>'+detail+'</small></span></label>').join('')+
     '</div>'+remove+'</details></li>';
   }).join('')+'</ul>'+(g.owner!==role?button('Leave '+kind,{act:'socialLeave',kind}):'');
 }
 if(valid(view.spouse))out+='<h3>Spouse</h3><p>'+esc(name(view.spouse))+'</p><p class="dim">'+help.marriage+'</p>';
 return out;
}
