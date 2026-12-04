const realmAPI='/api/realms';
const realmLifetime=60*24*60*60_000;
const realmSeen=25_000;
const realmMapFields=new Set(['players','buildings','claims','nodes','roads','roadTypes','roadLinks','roadBridges','walls','footpaths','roadJobs','construction','drops','people','foes','markets','known','formations','ballistae','earth','tileEarth','waters','voxelWater','voxelStrata','waterFeeds','snowWater','waterMotion','sedimentBed']);
const realmDirectorFields=['reports','towns','catalog','hub','journal','events','wars','alliances','jobs','messengers','disembodied','radioMode','weatherFront'];
const omitNpcState=(field,row)=>field==='people'||field==='foes'?Object.fromEntries(Object.entries(row).map(([k,n])=>{
 const {nav,tread,...publicActor}=n;return [k,publicActor];
})):row;
function worldView(s,g,role){
 const {director:full,treads:internalTracks,voxelFlow:internalTerrainFlow,plateTileOffsets:internalPlateTileOffsets,waterCycle:internalWaterCycle,riverChart:internalRiverChart,waterWaves:internalWaveSolver,sedimentLoad:internalSediment,erosion:internalErosion,waterDetail:internalWaterDetail,...view}=s;
 if(internalWaterCycle)view.oceanStock=Realms.oceanWaterAvailable(s);
 if(view.waterMotion){
  // Motion is already bounded by the wave solver. Filter by explored
  // terrain, not by a moving square that would cut waves in and out.
  const eye=s.players[role],visible=(x,y)=>eye&&Realms.explored(eye,x,y);
  view.waterMotion=Object.fromEntries(Object.entries(view.waterMotion).filter(([id])=>{
   const [x,y]=id.split(',').map(Number);return visible(x,y);
  }));
 }
 if(full)view.director=Object.fromEntries(realmDirectorFields.filter(k=>Object.hasOwn(full,k))
  .map(k=>[k,k==='reports'?full.reports.filter(r=>r.privateTo==null||r.privateTo===role):full[k]]));
 view.players=partyPublicPlayers(g,role);
 // Enrich only heroes who already passed the party visibility filter.
 for(const [key,visible] of Object.entries(view.players)){
  if(Number(key)===role)continue;
  const peer=s.players[key];
  if(peer?.inside)Object.assign(visible,{inside:peer.inside,houseHeight:peer.houseHeight??0});
  if(Number.isFinite(peer?.marchX+peer?.marchY))Object.assign(visible,{marchX:peer.marchX,marchY:peer.marchY});
 }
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
 const unset=Object.keys(before).filter(k=>!Object.hasOwn(w,k));if(unset.length)patch.unset=unset;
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
// Cache only the exact view already sent to this seat, never an unfiltered
// world. A different host isolate or a lost packet falls back to a snapshot.
const realmFrames=new Map(),realmFrameLimit=7_000_000;
let realmFrameBytes=0;
function frameBaseline(id,role,revision){
 if(!Number.isInteger(revision))return null;
 const previous=realmFrames.get(id+':'+role);
 return previous?.rev===revision?previous:null;
}
function rememberRealmFrame(id,role,rev,view){
 if(!id||role===1)return;
 const k=id+':'+role,previous=realmFrames.get(k);
 if(previous?.rev===rev)return;
 if(previous){realmFrameBytes-=previous.bytes;realmFrames.delete(k);}
 const comparable=comparableWorld(view,role);
 let bytes=0;
 for(const [field,obj] of Object.entries(comparable)){
  if(typeof obj==='string')bytes+=obj.length;
  else if(field==='players'){
   for(const record of Object.values(obj))for(const [id,v] of Object.entries(record))bytes+=id.length+(v?.length??0)+20;
  }else for(const [id,v] of Object.entries(obj))bytes+=id.length+(v?.length??0)+20;
 }
 if(bytes>650_000)return;
 while(realmFrames.size>=32||realmFrameBytes+bytes>realmFrameLimit){
  const first=realmFrames.keys().next().value;
  realmFrameBytes-=realmFrames.get(first).bytes;realmFrames.delete(first);
 }
 realmFrames.set(k,{rev,view:comparable,bytes});realmFrameBytes+=bytes;
}
function realmView(g,role,now,more={},revision=0,baseline=null,identity=null,id=null){
 const active=partyMembers(g,now).filter(id=>id===role||role<=2||!g.world.players[id]?.ghost);
 let state;
 if(baseline?.rev===revision)state={patch:{set:{},maps:{},hero:{put:{},del:[]},vision:{put:{},del:[]}},from:revision};
 else{
  const view=role===1?g.world:worldView(g.world,g,role);
  state=baseline?{patch:worldPatch(baseline.view,view,role),from:baseline.rev}:{world:view};
  rememberRealmFrame(id,role,revision,view);
 }
 return {ok:true,...state,revision,role,active,ack:g.motion?.[role]?.id??null,...more,...(role===1?{}:{party:partyView(g,role,now,identity)})};
}
async function saveRealmState(value,codec){
 const raw=JSON.stringify(value);if(raw.length<100_000)return raw;
 if(codec)return codec.encode(raw);
 const compressed=new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'));
 const bytes=new Uint8Array(await new Response(compressed).arrayBuffer());
 let out='';for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return 'gz:'+btoa(out);
}
async function loadRealmState(raw,codec){
 if(!raw.startsWith('gz:'))return JSON.parse(raw);
 if(codec)return JSON.parse(codec.decode(raw.slice(3)));
 const bytes=Uint8Array.from(atob(raw.slice(3)),c=>c.charCodeAt(0));
 const plain=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 return JSON.parse(await new Response(plain).text());
}
function readRealmMotion(a){
 const o=a.motion;
 if(!o||typeof o.id!=='string'||!(/^[a-z0-9-]{1,60}$/).test(o.id)||typeof o.active!=='boolean'||!Array.isArray(o.path)||o.path.length>32)return null;
 let ms=0;
 for(const t of o.path){
  // Relative first-person motion uses fractional axes. The server still
  // normalizes direction and enforces exactly the same elapsed-time budget.
  if(!Array.isArray(t)||t.length!==3||!Number.isFinite(t[0])||!Number.isFinite(t[1])||
     Math.abs(t[0])>1||Math.abs(t[1])>1||Math.hypot(t[0],t[1])<.01||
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
 const codec=env?.ASHEN_SELF_HOSTED?env.ASHEN_LOCAL_CODEC:null;
 if(a.action==='create'&&!requiredRole){
  const now=Date.now(),id='r'+random(),p1=random(),p2=random();
  const seed=crypto.getRandomValues(new Uint32Array(1))[0];
  const g={at:now,seen:[0,0,now],world:Realms.createRealm(seed,Realms.CURRENT_REALM_GEN),receipts:{1:[],2:[]}};Realms.enableDirector(g.world,{combat:true});
  Realms.enableDirector(g.world).radioMode='local';
  if(env?.ASHEN_SELF_HOSTED){g.world.biomeEcology=1;g.world.localDialogue=true;Realms.enableSlowerClock(g.world);Realms.enableLivingFrontier(g.world);Realms.enableOceanCycle(g.world);Realms.enableHostileFrontier(g.world);Realms.enableRetribution(g.world);}
  if(env?.ASHEN_SELF_HOSTED&&a.options!==undefined){
   if(!identity)return {ok:false,error:'Only the host can create a realm with custom rules.'};
   const adjusted=Realms.setRealmOptions(g.world,a.options);
   if(!adjusted.ok)return {ok:false,error:adjusted.message};
   Realms.applyRealmCreationOptions(g.world);
  }
  if(env?.ASHEN_SELF_HOSTED)Realms.reveal(g.world,g.world.players[2]);
  if(identity)g.party={owner:identity,room:id,members:{},invites:[],next:3};
  await db.prepare('INSERT INTO rooms (id,p1,p2,revision,updated,state) VALUES (?,?,?,0,?,?)').bind(id,p1,p2,now,await saveRealmState(g,codec)).run();
  return realmView(g,2,now,{key:p2,...(!env?.ASHEN_SELF_HOSTED?{invite:p1}:{}),modelReady:false},0,null,identity,id);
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
  const g=await loadRealmState(row.state,codec);
  if(g.localTransfer)return {ok:false,error:'Use this transfer code with the matching invite, not Continue.'};
  Realms.enableDirector(g.world,{combat:true});
  const pacePatched=!!env?.ASHEN_SELF_HOSTED&&Realms.enableSlowerClock(g.world);
  const frontierPatched=!!env?.ASHEN_SELF_HOSTED&&Realms.enableLivingFrontier(g.world);
  const hydroPatched=!!env?.ASHEN_SELF_HOSTED&&Realms.enableOceanCycle(g.world);
  if(env?.ASHEN_SELF_HOSTED){g.world.localDialogue=true;g.world.director.radioMode='local';}
  const hostilePatched=!!env?.ASHEN_SELF_HOSTED&&Realms.enableHostileFrontier(g.world);
  const buildingPatched=!!env?.ASHEN_SELF_HOSTED&&Realms.enableRetribution(g.world);
  const basePatched=pacePatched||frontierPatched||hydroPatched||hostilePatched||buildingPatched;
  if(guest){
   if(a.action==='partyJoin'){
    const result=await partyJoin(db,g,row,a,identity,now,env);
    if(!result.ok)return {ok:false,error:result.message};
    if(env?.ASHEN_SELF_HOSTED)Realms.reveal(g.world,g.world.players[result.role]);
    const saved=await saveRealmState(g,codec);
    if(saved.length>1_600_000)return {ok:false,error:'Realm save capacity reached.'};
    const updated=await db.prepare('UPDATE rooms SET revision=revision+1,updated=?,state=? WHERE id=? AND revision=?').bind(now,saved,row.id,row.revision).run();
    if(!updated.meta.changes)continue;
    return realmView(g,result.role,now,{result,modelReady:false},row.revision+1,null,identity,row.id);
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
   const update=await db.prepare('UPDATE rooms SET revision=revision+1, state=? WHERE id=? AND revision=?').bind(await saveRealmState(g,codec),row.id,row.revision).run();
   if(update.meta.changes)return realmView(g,role,now,{result});else continue;
  }
  const needsRiverSight=!!env?.ASHEN_SELF_HOSTED&&g.world.settlementGen>=3&&g.world.players[role].riverSight!==1;
  const patched=basePatched||needsRiverSight;
  const cached=!patched&&frameBaseline(row.id,role,a.revision);
  const baseline=cached||( !patched&&a.revision===row.revision?{rev:row.revision,view:comparableWorld(worldView(g.world,g,role),role)}:null);
  const motion=readRealmMotion(a);g.receipts??={1:[],2:[]};g.receipts[role]??=[];
  const nonce=typeof a.nonce==='string'&&a.nonce.length<=48?a.nonce:null;
  const hit=nonce&&g.receipts[role].find(x=>x.nonce===nonce);
  if(hit)return realmView(g,role,now,{...hit.result,modelReady:false},row.revision,baseline,identity,row.id);
  const hot=partyMembers(g,now).some(i=>Realms.combatIsHot(g.world,i));
  if(!patched&&!motion&&!a.aim&&a.action==='status'&&now-g.at<(hot?96:300)&&now-g.seen[role]<2200)return realmView(g,role,now,{modelReady:false},row.revision,baseline,identity,row.id);
  Realms.setRealmFacing(g.world.players[role],a.aim);
  const active=partyMembers(g,now);
  if(g.world.players[role].rest&&(motion?.path.length||['wake','leave'].includes(a.action)))delete g.world.players[role].rest;
  const elapsed=Math.min(2.4,Math.max(0,(now-g.at)/1000));
  for(const [id,actor] of Object.entries(g.world.players))if(Number(id)>2){actor.offline=!active.includes(Number(id));if(actor.offline)actor.guardHeld=false;}
  if(g.world.players[role])g.world.players[role].offline=false;
  const ticking=active.length&&now-g.at<6000;
  if(hot&&ticking&&motion?.path.length)applyRealmMotion(g,role,motion,now,{elapsed,active});
  else{
   if(ticking)Realms.advanceRestingRealm(g.world,elapsed,active);
   applyRealmMotion(g,role,motion,now);
  }
  // A quiet resume may skip all simulation ticks. Standalone movement
  // replay also runs after the tick; publish the matching sight either way.
  if(env?.ASHEN_SELF_HOSTED&&a.action!=='leave')Realms.reveal(g.world,g.world.players[role]);
  if(a.action==='leave'){g.seen[role]=0;g.world.players[role].goal=null;}
  else g.seen[role]=now;
  if(a.action==='leave'&&role>2)g.world.players[role].offline=true;
  g.at=now;
  const dir=Realms.enableDirector(g.world);
  const result={};
  if(a.action==='realmOptions'){
   const authorized=env?.ASHEN_SELF_HOSTED&&role===2&&identity&&identity===g.party?.owner;
   result.result=authorized?Realms.setRealmOptions(g.world,a.settings):{ok:false,message:'Only the host can change game options.'};
  }else if(a.action==='hubPreference'){
   const authorized=env?.ASHEN_SELF_HOSTED&&role===2&&identity&&identity===g.party?.owner&&typeof a.enabled==='boolean';
   if(authorized){const hub=dir.hub??={};hub.enabled=a.enabled;if(a.enabled)delete hub.checkedAt;else delete hub.error;}
   result.result=authorized?{ok:true,message:a.enabled?'Ashen Hub enabled for this realm.':'Ashen Hub turned off. Existing quests stay in your journal.'}:{ok:false,message:'Only the host can change Ashen Hub settings.'};
  }else if(a.action==='partyWake'||(a.action==='partyEvent'&&a.mode!=='direct')){
   result.result={ok:false,message:'Choose a preset world event.'};
  }else if(a.action.startsWith('party')&&a.action!=='party'){
   result.result=await partyAction(db,g,row,a,role,identity,now,env);
  }else if(env?.ASHEN_SELF_HOSTED&&['chat','speak','parley','dmMode'].includes(a.action)){
   result.result={ok:false,message:'Use the authored conversation choices.'};
  }else if(a.action==='dmMode'){
   result.result={ok:false,message:'This build uses preset dialogue.'};
  }else if(!['status','leave'].includes(a.action))result.result=Realms.applyRealm(g.world,role,a);
  if(nonce&&a.action!=='partyInvite'){
   g.receipts[role].push({nonce,result});
   if(g.receipts[role].length>16)g.receipts[role].shift();
  }
  // D1 caps a serialized row at 2 MB. Keep spare headroom rather than corrupting a save.
  const save=await saveRealmState(g,codec);
  if(save.length>1_600_000)return {ok:false,error:'This realm has reached the current persistent save size limit.'};
  const res=await db.prepare('UPDATE rooms SET revision=revision+1,updated=?,state=? WHERE id=? AND revision=?').bind(now,save,row.id,row.revision).run();
  if(res.meta.changes){
   return realmView(g,role,now,{...result,modelReady:false},row.revision+1,baseline,identity,row.id);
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
