export const partyPowers={event:'Create campaign events',resources:'Edit resources',ghost:'Use ghost mode',kick:'Kick players',ban:'Ban players'};
const eventKinds=['earthquake','raid','war','fair','survey','build'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=v=>v[0].toUpperCase()+v.slice(1);
const action=(name,act,role)=>'<button data-act="'+act+'"'+(role?' data-target-role="'+role+'"':'')+'>'+name+'</button>';
export function readPartyInvite(hash){
 const m=/^#party=(r[0-9a-f]{32})\.([0-9a-f]{32})\.(player|world)$/.exec(hash);
 return m?{room:m[1],token:m[2],kind:m[3]}:null;
}
export function partyPanel(p,world,role,solo,hasCode=false,selfHosted=false){
 const opts=Object.values(world.director?.towns??{}).filter(x=>x.kind!=='warcamp').slice(-90).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('');
 const can=v=>solo||p.host||p.permissions?.includes(v);
 const players=(p.players??[]).filter(x=>x.role!==role);
 let out='';
 if(p.host&&!solo)out=(selfHosted?'<p>Invite players who can reach this PC. Play from the same browser and address each time. A player invite can copy a hero. A world invite can propose a charted map annex. The host approves every annex.</p>':'<p>Only invited, signed-in players can join. A player invite imports a copy of their cloud hero. A world invite can also propose a charted map annex; it never changes the map without your approval.</p>')+
  (p.canInvite?'<div class="join">'+action('Copy player invite','partyLinkPlayer')+action('Copy player + world invite','partyLinkWorld')+action('Revoke invite links','partyRevoke')+(!p.room?action('Link this cloud realm to my account','partyClaim'):'')+'</div><p class="dim">'+(selfHosted?'Use the host’s reachable private-network address for links.':'This Site is private. Each guest must also have access to the Site.')+' <button data-act="resumeCopy">Copy my cloud resume code</button> (keep private).</p><div id="partyLink"></div>':'<p>Sign in to link and invite players.</p>');
 for(const a of world.atlas??[])out+='<p class="dim">Annex '+esc(a.id.replace('annex-',''))+' · eastern atlas at '+Math.round((a.l+a.r)/2)+', '+Math.round((a.t+a.b)/2)+'.</p>';
 if(!solo&&p.host&&!p.identified)return out+'<p>Sign in on the hosted Site to use cloud developer controls.</p>';
 if(p.host&&!solo&&!selfHosted&&p.room)out+='<h3>Wake your Dot</h3><p>Private manual radio. Enable access here, then subscribe to Ashen Realms radio requests in your Dot. Requests do not leave the realm until a verified subscription is active.</p>'+
  '<button data-act="partyWake" data-enable="'+(p.eventWake?'no':'yes')+'">'+(p.eventWake?'Disable Dot wake access':'Enable Dot wake access')+'</button><p class="dim">Realm identifier: <code>'+esc(p.room)+'</code> (not your private DM code)</p>';
 if(can('ghost'))out+='<p>'+action(world.players[role]?.ghost?'Turn off ghost mode':'Enable ghost mode','partyGhost')+'</p>';
 if(can('event')&&(solo||p.aiAllowed))out+='<h3>World events</h3><form id="partyEvent"><label>Action <select name="kind">'+eventKinds.map(k=>'<option value="'+k+'">'+label(k)+'</option>').join('')+'</select></label> <label>Settlement <select name="town"><option value="">Here (earthquake only)</option>'+opts+'</select></label> <label>Rival (war) <select name="rival"><option value="">Choose…</option>'+opts+'</select></label><p><button name="send" value="direct">Start direct event</button></p>'+
  (!solo&&!selfHosted?'<label>Radio a custom request <input name="text" maxlength="320" placeholder="Describe a fictional event"></label> <button name="send" value="prompt">Send to DM</button><p class="dim">Manual radio queues for the DM. Project AI only runs if configured.</p>' :'')+'</form>';
 for(const q of p.prompts??[])out+='<p class="dim">DM request · '+esc(q.state)+' · '+esc(q.text)+'</p>';
 if(can('resources'))out+='<h3>Resources</h3><form id="partyStock"><label>Player <select name="targetRole"><option value="">None</option><option value="'+role+'">My hero</option><option value="2">Host</option>'+
  players.filter(x=>!x.banned&&!x.kicked).map(x=>'<option value="'+x.role+'">'+esc(x.name)+'</option>').join('')+
  '</select></label> <label>Or town <select name="town"><option value="">None</option>'+opts+'</select></label> <label>Item <input name="item" required maxlength="28" placeholder="wood"></label> <label>Change <input name="amount" type="number" min="-999" max="999" required placeholder="+5 / −5"></label> <button>Apply</button></form>';
 if(!solo&&(p.host||can('kick')||can('ban'))){
  out+='<h3>Players</h3>'+(players.length?'':'<p>No guests have joined.</p>');
  for(const v of players){
   out+='<div class="row"><span>'+esc(v.name)+' <small>'+esc(v.banned?'Banned':v.kicked?'Kicked':v.online?'Online':'Offline')+(v.developer?' · Developer':'')+'</small></span>';
   if(p.host&&(v.banned||v.kicked))out+=action('Restore access','partyRestore',v.role);
   if(!v.banned&&!v.kicked&&(p.host||!v.developer)){
    if(can('kick'))out+=action('Kick','partyKick',v.role);
    if(can('ban'))out+=action('Ban','partyBan',v.role);
   }
   out+='</div>';
   if(p.host&&!v.banned&&!v.kicked){
    out+='<form class="party-perms" data-role="'+v.role+'">'+Object.entries(partyPowers).map(([per,name])=>'<label><input type="checkbox" name="permissions" value="'+per+'" '+(v.permissions?.includes(per)?'checked':'')+'>'+name+'</label>').join('')+
     '<label><input type="checkbox" name="ai" '+(v.aiAllowed?'checked':'')+'>'+(selfHosted?'Allow starting preset events':'Allow event requests to the DM')+'</label> <button>Save powers</button></form>';
    if(v.annex==='pending')out+='<p>World annex awaiting approval. '+action('Approve atlas annex','partyApprove',v.role)+' '+action('Decline','partyDecline',v.role)+'</p>';
   }
  }
 }
 if(p.host&&!solo&&!selfHosted&&!hasCode)out+='<p class="dim">Your existing DM code is only available in the browser where you created or saved this realm.</p>';
 return out||'<p>You are a guest in this world. The host controls access and developer powers.</p>';
}
