const realmAPI='/api/realms';
const realmLifetime=60*24*60*60_000;
const realmSeen=25_000;
const realmMapFields=new Set(['players','buildings','claims','nodes','roads','roadTypes','roadLinks','walls','footpaths','roadJobs','drops','people','foes','markets','known','formations','ballistae','earth','tileEarth','waters']);
const realmDirectorFields=['reports','towns','catalog','hub','journal','events','wars','alliances','jobs','messengers','disembodied','radioMode'];
const omitNpcState=(field,row)=>field==='people'||field==='foes'?Object.fromEntries(Object.entries(row).map(([k,n])=>{
 const {nav,tread,...publicActor}=n;return [k,publicActor];
})):row;
function worldView(s,g,role){
 const {director:full,treads:internalTracks,...view}=s;
 if(full)view.director=Object.fromEntries(realmDirectorFields.filter(k=>Object.hasOwn(full,k)).map(k=>[k,full[k]]));
 view.players=partyPublicPlayers(g,role);
 for(const k of ['people','foes'])view[k]=omitNpcState(k,s[k]);
 return view;
}
const asText=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,JSON.stringify(v)]));
function comparableWorld(w,role){
 return Object.fromEntries(Object.entries(w).map(([k,v])=>[k,k==='players'?{hero:asText(v[role]),vision:asText(v[role].vision),peers:asText(Object.fromEntries(Object.entries(v).filter(([k])=>Number(k)!==role)))}:
  k==='director'||realmMapFields.has(k)?asText(v):JSON.stringify(v)]));
}
function diffRecord(before,now,omit=null){
 const put={},del=Object.keys(before).filter(id=>!Object.hasOwn(now,id));
 for(const [id,o] of Object.entries(now))if(id!==omit&&before[id]!==JSON.stringify(o))put[id]=o;
 return {put,del};
}
function worldPatch(before,w,role){
 const patch={set:{},maps:{}};
 const players=w.players[role];patch.hero=diffRecord(before.players.hero,players,'vision');
 patch.vision=diffRecord(before.players.vision,players.vision);
 const peers=diffRecord(before.players.peers??{},Object.fromEntries(Object.entries(w.players).filter(([k])=>Number(k)!==role)));
 if(peers.del.length||Object.keys(peers.put).length)patch.peers=peers;
 for(const [k,v] of Object.entries(w)){
  if(k==='players')continue;
  if(k!=='director'&&!realmMapFields.has(k)){if(before[k]!==JSON.stringify(v))patch.set[k]=v;continue;}
  const changes=diffRecord(before[k]??{},v);
  if(changes.del.length||Object.keys(changes.put).length)patch.maps[k]=changes;
 }
 return patch;
}
function realmView(g,role,now,more={},revision=0,baseline=null,identity=null){
 const active=partyMembers(g,now).filter(id=>id===role||role<=2||!g.world.players[id]?.ghost);
 const view=role===1?g.world:worldView(g.world,g,role);
 const state=baseline?{patch:worldPatch(baseline.view,view,role),from:baseline.rev}:{world:view};
 return {ok:true,...state,revision,role,active,ack:g.motion?.[role]?.id??null,...more,...(role===1?{}:{party:partyView(g,role,now,identity)})};
}
async function saveRealmState(value){
 const raw=JSON.stringify(value);if(raw.length<100_000)return raw;
 const compressed=new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'));
 const bytes=new Uint8Array(await new Response(compressed).arrayBuffer());
 let out='';for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return 'gz:'+btoa(out);
}
async function loadRealmState(raw){
 if(!raw.startsWith('gz:'))return JSON.parse(raw);
 const bytes=Uint8Array.from(atob(raw.slice(3)),c=>c.charCodeAt(0));
 const plain=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 return JSON.parse(await new Response(plain).text());
}
function readRealmMotion(a){
 const o=a.motion;
 if(!o||typeof o.id!=='string'||!(/^[a-z0-9-]{1,60}$/).test(o.id)||typeof o.active!=='boolean'||!Array.isArray(o.path)||o.path.length>32)return null;
 let ms=0;
 for(const t of o.path){
  if(!Array.isArray(t)||t.length!==3||![-1,0,1].includes(t[0])||![-1,0,1].includes(t[1])||(!t[0]&&!t[1])||
   !Number.isFinite(t[2])||t[2]<=0||t[2]>Realms.REALM_MOTION_MS)return null;
  ms+=t[2];if(ms>Realms.REALM_MOTION_MS+.001)return null;
 }
 return o;
}
function applyRealmMotion(g,role,o,now,duelTick=null){
 if(!o){if(duelTick)Realms.advanceRealm(g.world,duelTick.elapsed,duelTick.active);return;}
 g.motion??={};
 const prior=g.motion[role];if(prior?.id===o.id||prior?.recent?.includes(o.id)){
  if(duelTick)Realms.advanceRealm(g.world,duelTick.elapsed,duelTick.active);return;
 }
 const p=g.world.players[role];
 // Give a modest first-packet allowance and replenish only with elapsed real time.
 let credit=Math.min(Realms.REALM_MOTION_MS,(prior?.credit??130)+Math.max(0,now-(prior?.at??g.seen[role]??now)));
 if(p.hp>0){
  if(o.path.length||o.active)p.goal=null;
  if(duelTick)credit-=Realms.advanceRealmCombatMotion(g.world,duelTick.elapsed,duelTick.active,role,o.path,credit);
  else credit-=Realms.replayRealmMotion(g.world,p,o.path,credit);
 }else if(duelTick)Realms.advanceRealm(g.world,duelTick.elapsed,duelTick.active);
 g.motion[role]={id:o.id,at:now,credit,recent:[...(prior?.recent??[]),o.id].slice(-14)};
}
async function routeRealm(db,a,requiredRole=false,env=null,ctx=null,identity=null){
 if(a.action==='create'&&!requiredRole){
  const now=Date.now(),id='r'+random(),p1=random(),p2=random();
  const seed=crypto.getRandomValues(new Uint32Array(1))[0];
  const g={at:now,seen:[0,0,now],world:Realms.createRealm(seed,3),receipts:{1:[],2:[]}};Realms.enableDirector(g.world,{combat:true});
  Realms.enableDirector(g.world).radioMode='local';
  if(env?.ASHEN_SELF_HOSTED){g.world.localDialogue=true;Realms.enableSlowerClock(g.world);Realms.enableLivingFrontier(g.world);}
  if(env?.ASHEN_SELF_HOSTED&&a.options!==undefined){
   if(!identity)return {ok:false,error:'Only the host can create a realm with custom rules.'};
   const adjusted=Realms.setRealmOptions(g.world,a.options);
   if(!adjusted.ok)return {ok:false,error:adjusted.message};
   Realms.applyRealmCreationOptions(g.world);
  }
  if(identity)g.party={owner:identity,room:id,members:{},invites:[],next:3};
  await db.prepare('INSERT INTO rooms (id,p1,p2,revision,updated,state) VALUES (?,?,?,0,?,?)').bind(id,p1,p2,now,await saveRealmState(g)).run();
  return realmView(g,2,now,{key:p2,...(!env?.ASHEN_SELF_HOSTED?{invite:p1}:{}),modelReady:radioAvailable(env)},0,null,identity);
 }
 const guest=!requiredRole&&PARTY_ROOM.test(a.room??'')&&!a.key;
 if(typeof a.action!=='string'||!guest&&(typeof a.key!=='string'||!SECRET.test(a.key)))return {ok:false,error:'Use a valid realm invite.'};
 if(guest&&!identity)return {ok:false,error:'Sign in to use this party invite.'};
 for(let n=0;n<5;n++){
  const now=Date.now();
  const row=guest?await partyRead(db,a.room):await db.prepare("SELECT id,p1,p2,revision,updated,state FROM rooms WHERE (p1=? OR p2=?) AND substr(id,1,1)='r'").bind(a.key,a.key).first();
  if(!row||!env?.ASHEN_SELF_HOSTED&&now-row.updated>realmLifetime)return {ok:false,error:'This realm is missing or expired.'};
  let role=row.p1===a.key?1:2;
  if(requiredRole&&role!==1)return {ok:false,error:'Use the DM radio code.'};
  const g=await loadRealmState(row.state);
  if(g.localTransfer)return {ok:false,error:'Use this transfer code with the matching invite, not Continue.'};
  Realms.enableDirector(g.world,{combat:true});
  const pacePatched=!!env?.ASHEN_SELF_HOSTED&&Realms.enableSlowerClock(g.world);
  const frontierPatched=!!env?.ASHEN_SELF_HOSTED&&Realms.enableLivingFrontier(g.world);
  const patched=pacePatched||frontierPatched;
  if(env?.ASHEN_SELF_HOSTED){g.world.localDialogue=true;g.world.director.radioMode='local';}
  if(guest){
   if(a.action==='partyJoin'){
    const result=await partyJoin(db,g,row,a,identity,now,env);
    if(!result.ok)return {ok:false,error:result.message};
    const saved=await saveRealmState(g);
    if(saved.length>1_600_000)return {ok:false,error:'Realm save capacity reached.'};
    const updated=await db.prepare('UPDATE rooms SET revision=revision+1,updated=?,state=? WHERE id=? AND revision=?').bind(now,saved,row.id,row.revision).run();
    if(!updated.meta.changes)continue;
    return realmView(g,result.role,now,{result,modelReady:radioAvailable(env)},row.revision+1,null,identity);
   }
   role=Number(partyRole(g,identity));
   if(role<3||!g.party?.members[role])return {ok:false,error:'This account has not joined this realm.'};
   const member=g.party.members[role];
   if(member.banned||member.kicked)return {ok:false,accessRevoked:true,error:member.banned?'The host banned you from this realm.':'You were disconnected. Ask the host for a new invite.'};
  }else if(role===2&&g.party?.owner&&identity!==g.party.owner){
   return {ok:false,error:'Sign into the account that owns this cloud realm.'};
  }
  if(role===1){
   if(!requiredRole)return {ok:false,error:'This is a DM radio code, not a player resume code.'};
   const result=a.action==='dmResolvePrompt'?resolvePartyEvent(g,a):Realms.applyDirector(g.world,a);
   if(['status','dmExport'].includes(a.action)||!result.ok)return realmView(g,role,now,{result,developerRequests:(g.party?.prompts??[]).filter(v=>v.state==='pending'&&v.until>now&&eventAuthorized(g,v.role)).map(({id,text,town,rival})=>({id,text,town,rival}))});
   // A DM authoring write never advances the sim, updates presence, or changes either avatar.
   const update=await db.prepare('UPDATE rooms SET revision=revision+1, state=? WHERE id=? AND revision=?').bind(await saveRealmState(g),row.id,row.revision).run();
   if(update.meta.changes)return realmView(g,role,now,{result});else continue;
  }
  const baseline=!patched&&a.revision===row.revision?{rev:row.revision,view:comparableWorld(worldView(g.world,g,role),role)}:null;
  const motion=readRealmMotion(a);g.receipts??={1:[],2:[]};g.receipts[role]??=[];
  const nonce=typeof a.nonce==='string'&&a.nonce.length<=48?a.nonce:null;
  const hit=nonce&&g.receipts[role].find(x=>x.nonce===nonce);
  if(hit)return realmView(g,role,now,{...hit.result,modelReady:radioAvailable(env)},row.revision,baseline,identity);
  const hot=partyMembers(g,now).some(i=>Realms.combatIsHot(g.world,i));
  if(!patched&&!motion&&a.action==='status'&&now-g.at<(hot?96:300)&&now-g.seen[role]<2200)return realmView(g,role,now,{modelReady:radioAvailable(env)},row.revision,baseline,identity);
  const active=partyMembers(g,now);
  const elapsed=Math.min(2.4,Math.max(0,(now-g.at)/1000));
  for(const [id,actor] of Object.entries(g.world.players))if(Number(id)>2){actor.offline=!active.includes(Number(id));if(actor.offline)actor.guardHeld=false;}
  if(g.world.players[role])g.world.players[role].offline=false;
  const ticking=active.length&&now-g.at<6000;
  if(hot&&ticking&&motion?.path.length)applyRealmMotion(g,role,motion,now,{elapsed,active});
  else{
   if(ticking)Realms.advanceRealm(g.world,elapsed,active);
   applyRealmMotion(g,role,motion,now);
  }
  if(a.action==='leave'){g.seen[role]=0;g.world.players[role].goal=null;}
  else g.seen[role]=now;
  if(a.action==='leave'&&role>2)g.world.players[role].offline=true;
  g.at=now;
  const dir=Realms.enableDirector(g.world),before=dir.serial;
  const result={};
  if(a.action==='realmOptions'){
   const authorized=env?.ASHEN_SELF_HOSTED&&role===2&&identity&&identity===g.party?.owner;
   result.result=authorized?Realms.setRealmOptions(g.world,a.settings):{ok:false,message:'Only the host can change game options.'};
  }else if(a.action==='hubPreference'){
   const authorized=env?.ASHEN_SELF_HOSTED&&role===2&&identity&&identity===g.party?.owner&&typeof a.enabled==='boolean';
   if(authorized){const hub=dir.hub??={};hub.enabled=a.enabled;if(a.enabled)delete hub.checkedAt;else delete hub.error;}
   result.result=authorized?{ok:true,message:a.enabled?'Ashen Hub enabled for this realm.':'Ashen Hub turned off. Existing quests stay in your journal.'}:{ok:false,message:'Only the host can change Ashen Hub settings.'};
  }else if(a.action.startsWith('party')&&a.action!=='party'){
   result.result=await partyAction(db,g,row,a,role,identity,now,env);
  }else if(env?.ASHEN_SELF_HOSTED&&['chat','speak','parley','dmMode'].includes(a.action)){
   result.result={ok:false,message:'Use the authored conversation choices.'};
  }else if(a.action==='dmMode'){
   const next=a.mode;
   const allowed=role===2&&(['local','manual'].includes(next)||next==='model'&&radioAvailable(env));
   result.result=allowed?{ok:true,message:next==='model'?'Project model enabled for this realm.':'Radio mode updated.'}:{ok:false,message:'The project model is not configured.'};
   if(allowed)dir.radioMode=next;
  }else if(!['status','leave'].includes(a.action))result.result=Realms.applyRealm(g.world,role,a);
  let claimed=null;
  if(dir.radioMode!=='manual'){
   for(const report of dir.reports){
    if(report.kind!=='question'||report.reply)continue;
    if(report.radioPending&&report.radioPending<=now){Realms.applyAutomaticRadio(g.world,report.id);continue;}
    if(!['chat','speak','parley'].includes(a.action)||result.result?.ok!==true||Number(report.id.slice(1))<=before)continue;
    if(dir.radioMode==='local'||dir.radioMode==='model'&&!radioAvailable(env)){Realms.applyAutomaticRadio(g.world,report.id);continue;}
    if(dir.radioMode==='model'&&radioAvailable(env)){
     const day=Math.floor(now/86_400_000);
     if(g.radioQuota?.day!==day)g.radioQuota={day,used:0,last:0};
     const quota=g.radioQuota;
     if(quota.used>=RADIO_LIMIT||now-quota.last<3000){Realms.applyAutomaticRadio(g.world,report.id);continue;}
     quota.used++;quota.last=now;report.radioPending=now+13_000;claimed=report.id;
    }
   }
  }
  if(nonce&&a.action!=='partyInvite'){
   g.receipts[role].push({nonce,result});
   if(g.receipts[role].length>16)g.receipts[role].shift();
  }
  // D1 caps a serialized row at 2 MB. Keep spare headroom rather than corrupting a save.
  const save=await saveRealmState(g);
  if(save.length>1_600_000)return {ok:false,error:'This realm has reached the current persistent save size limit.'};
  const res=await db.prepare('UPDATE rooms SET revision=revision+1,updated=?,state=? WHERE id=? AND revision=?').bind(now,save,row.id,row.revision).run();
  if(res.meta.changes){
   if(g.party?.eventWake&&dir.radioMode==='manual'&&result.result?.ok){
    const wants=['chat','speak','parley'].includes(a.action)?dir.reports.filter(v=>v.kind==='question'&&!v.reply&&Number(v.id.slice(1))>before).map(v=>[v.id]):[];
    if(a.action==='partyEvent'&&result.result.request)wants.push([result.result.request]);
    if(wants.length){const task=dispatchWake(db,row.id,wants,env).catch(()=>{});if(ctx?.waitUntil)ctx.waitUntil(task);else void task;}
   }
   if(claimed){
    const pending=finishRadio(db,env,row.id,claimed,'model').catch(()=>{});
    if(ctx?.waitUntil)ctx.waitUntil(pending);else void pending;
   }
   if(result.result?.modelEvent){const pending=finishPartyEvent(db,env,row.id,result.result.modelEvent).catch(()=>{});if(ctx?.waitUntil)ctx.waitUntil(pending);else void pending;}
   return realmView(g,role,now,{...result,modelReady:radioAvailable(env)},row.revision+1,baseline,identity);
  }
 }
 return {ok:false,error:'Realm busy. Retry the action.'};
}
const realmsSchema={
 name:'play_ember_realms',
 description:'Read the Ashen Realms dungeon-master radio or author a reply, quest, or local event, or export the journal. The Dungeon Master has no avatar. Status shows known towns and received radio packets.',
 inputSchema:{type:'object',required:['key','action'],properties:{
  key:{type:'string',pattern:'^[0-9a-f]{32}$'},action:{type:'string',enum:['status','radioReply','dmQuest','dmPlan','dmExport','dmMessenger','dmJob','dmResolvePrompt']},
  rival:{type:'string'},
  request:{type:'string',description:'Developer prompt ID when resolving a queued event'},
  report:{type:'string',description:'Pending question ID when replying'},person:{type:'string',description:'Local NPC ID for a quest giver'},
  town:{type:'string'},job:{type:'string'},definition:{type:'object',properties:{id:{type:'string'},label:{type:'string'},batch:{type:'integer'},steps:{type:'array',items:{type:'string'}}},required:['id','label','batch','steps']},
  relation:{type:'integer',minimum:-20,maximum:20},decision:{type:'string',enum:['accepted','declined','negotiated']},after:{type:'string'},x:{type:'number'},y:{type:'number'},kind:{type:'string',enum:['supplies','scout','hunt','fair','survey','build','raid','war','earthquake']},title:{type:'string',maxLength:80},text:{type:'string',maxLength:400}
 }}
};
function realmAgent(v){
 if(!v.ok)return v;
 if(v.result?.entries)return {ok:true,result:v.result};
 return {ok:true,result:v.result,time:v.world.time,mode:'dungeon-master',...(v.developerRequests?.length?{developerRequests:v.developerRequests}:{}),...Realms.stewardView(v.world)};
}
