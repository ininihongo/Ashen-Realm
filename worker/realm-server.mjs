const realmAPI='/api/realms';
const realmLifetime=60*24*60*60_000;
const realmSeen=25_000;
const realmMapFields=new Set(['players','buildings','claims','nodes','roads','roadTypes','roadLinks','walls','footpaths','roadJobs','drops','people','foes','markets','known','formations','ballistae','earth','waters']);
const realmDirectorFields=['reports','towns','catalog','journal','events','jobs','messengers','disembodied','radioMode'];
const omitNpcState=(field,row)=>field==='people'||field==='foes'?Object.fromEntries(Object.entries(row).map(([k,n])=>{
 const {nav,tread,...publicActor}=n;return [k,publicActor];
})):row;
function worldView(s){
 const {director:full,treads:internalTracks,...view}=s;
 if(full)view.director=Object.fromEntries(realmDirectorFields.filter(k=>Object.hasOwn(full,k)).map(k=>[k,full[k]]));
 for(const k of ['people','foes'])view[k]=omitNpcState(k,s[k]);
 return view;
}
const asText=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,JSON.stringify(v)]));
function comparableWorld(w){
 return Object.fromEntries(Object.entries(w).map(([k,v])=>[k,k==='players'?{hero:asText(v[2]),vision:asText(v[2].vision)}:
  k==='director'||realmMapFields.has(k)?asText(v):JSON.stringify(v)]));
}
function diffRecord(before,now,omit=null){
 const put={},del=Object.keys(before).filter(id=>!Object.hasOwn(now,id));
 for(const [id,o] of Object.entries(now))if(id!==omit&&before[id]!==JSON.stringify(o))put[id]=o;
 return {put,del};
}
function worldPatch(before,w){
 const patch={set:{},maps:{}};
 const players=w.players[2];patch.hero=diffRecord(before.players.hero,players,'vision');
 patch.vision=diffRecord(before.players.vision,players.vision);
 for(const [k,v] of Object.entries(w)){
  if(k==='players')continue;
  if(k!=='director'&&!realmMapFields.has(k)){if(before[k]!==JSON.stringify(v))patch.set[k]=v;continue;}
  const changes=diffRecord(before[k]??{},v);
  if(changes.del.length||Object.keys(changes.put).length)patch.maps[k]=changes;
 }
 return patch;
}
function realmView(g,role,now,more={},revision=0,baseline=null){
 const active=[2].filter(i=>now-g.seen[i]<realmSeen);
 const view=role===1?g.world:worldView(g.world);
 const state=baseline?{patch:worldPatch(baseline.view,view),from:baseline.rev}:{world:view};
 return {ok:true,...state,revision,role,active,ack:g.motion?.[role]?.id??null,...more};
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
function applyRealmMotion(g,role,o,now){
 if(!o)return;
 g.motion??={};
 const prior=g.motion[role];if(prior?.id===o.id||prior?.recent?.includes(o.id))return;
 const p=g.world.players[role];
 // Give a modest first-packet allowance and replenish only with elapsed real time.
 let credit=Math.min(Realms.REALM_MOTION_MS,(prior?.credit??130)+Math.max(0,now-(prior?.at??g.seen[role]??now)));
 if(p.hp>0){
  if(o.path.length||o.active)p.goal=null;
  credit-=Realms.replayRealmMotion(g.world,p,o.path,credit);
 }
 g.motion[role]={id:o.id,at:now,credit,recent:[...(prior?.recent??[]),o.id].slice(-14)};
}
async function routeRealm(db,a,requiredRole=false,env=null,ctx=null){
 if(a.action==='create'&&!requiredRole){
  const now=Date.now(),id='r'+random(),p1=random(),p2=random();
  const seed=crypto.getRandomValues(new Uint32Array(1))[0];
  const g={at:now,seen:[0,0,now],world:Realms.createRealm(seed,3),receipts:{1:[],2:[]}};Realms.enableDirector(g.world,{combat:true});
  Realms.enableDirector(g.world).radioMode='local';
  await db.prepare('INSERT INTO rooms (id,p1,p2,revision,updated,state) VALUES (?,?,?,0,?,?)').bind(id,p1,p2,now,JSON.stringify(g)).run();
  return realmView(g,2,now,{key:p2,invite:p1,modelReady:radioAvailable(env)});
 }
 if(typeof a.key!=='string'||!SECRET.test(a.key)||typeof a.action!=='string')return {ok:false,error:'Use a valid realm invite.'};
 for(let n=0;n<5;n++){
  const now=Date.now();
  const row=await db.prepare("SELECT id,p1,p2,revision,updated,state FROM rooms WHERE (p1=? OR p2=?) AND substr(id,1,1)='r'").bind(a.key,a.key).first();
  if(!row||now-row.updated>realmLifetime)return {ok:false,error:'This realm is missing or expired.'};
  const role=row.p1===a.key?1:2;
  if(requiredRole&&role!==1)return {ok:false,error:'Use the DM radio code.'};
  const g=await loadRealmState(row.state);
  Realms.enableDirector(g.world,{combat:true});
  if(role===1){
   if(!requiredRole)return {ok:false,error:'This is a DM radio code, not a player resume code.'};
   const result=Realms.applyDirector(g.world,a);
   if(['status','dmExport'].includes(a.action)||!result.ok)return realmView(g,role,now,{result});
   // A DM authoring write never advances the sim, updates presence, or changes either avatar.
   const update=await db.prepare('UPDATE rooms SET revision=revision+1, state=? WHERE id=? AND revision=?').bind(await saveRealmState(g),row.id,row.revision).run();
   if(update.meta.changes)return realmView(g,role,now,{result});else continue;
  }
  const baseline=a.revision===row.revision?{rev:row.revision,view:comparableWorld(worldView(g.world))}:null;
  const motion=readRealmMotion(a);g.receipts??={1:[],2:[]};
  const nonce=typeof a.nonce==='string'&&a.nonce.length<=48?a.nonce:null;
  const hit=nonce&&g.receipts[role].find(x=>x.nonce===nonce);
  if(hit)return realmView(g,role,now,{...hit.result,modelReady:radioAvailable(env)},row.revision,baseline);
  if(!motion&&a.action==='status'&&now-g.at<300&&now-g.seen[role]<2200)return realmView(g,role,now,{modelReady:radioAvailable(env)},row.revision,baseline);
  const active=[2].filter(i=>now-g.seen[i]<realmSeen);
  const elapsed=Math.min(2.4,Math.max(0,(now-g.at)/1000));
  if(active.length&&now-g.at<6000)Realms.advanceRealm(g.world,elapsed,active);
  applyRealmMotion(g,role,motion,now);
  if(a.action==='leave'){g.seen[role]=0;g.world.players[role].goal=null;}
  else g.seen[role]=now;
  g.at=now;
  const dir=Realms.enableDirector(g.world),before=dir.serial;
  const result={};
  if(a.action==='dmMode'){
   const next=a.mode;
   const allowed=['local','manual'].includes(next)||next==='model'&&radioAvailable(env);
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
  if(nonce){
   g.receipts[role].push({nonce,result});
   if(g.receipts[role].length>16)g.receipts[role].shift();
  }
  // D1 caps a serialized row at 2 MB. Keep spare headroom rather than corrupting a save.
  const save=await saveRealmState(g);
  if(save.length>1_600_000)return {ok:false,error:'This realm has reached the current persistent save size limit.'};
  const res=await db.prepare('UPDATE rooms SET revision=revision+1,updated=?,state=? WHERE id=? AND revision=?').bind(now,save,row.id,row.revision).run();
  if(res.meta.changes){
   if(claimed){
    const pending=finishRadio(db,env,row.id,claimed,'model').catch(()=>{});
    if(ctx?.waitUntil)ctx.waitUntil(pending);else void pending;
   }
   return realmView(g,role,now,{...result,modelReady:radioAvailable(env)},row.revision+1,baseline);
  }
 }
 return {ok:false,error:'Realm busy. Retry the action.'};
}
const realmsSchema={
 name:'play_ember_realms',
 description:'Read the Ashen Realms dungeon-master radio or author a reply, quest, or local event, or export the journal. The Dungeon Master has no avatar. Status shows known towns and received radio packets.',
 inputSchema:{type:'object',required:['key','action'],properties:{
  key:{type:'string',pattern:'^[0-9a-f]{32}$'},action:{type:'string',enum:['status','radioReply','dmQuest','dmPlan','dmExport','dmMessenger','dmJob']},
  report:{type:'string',description:'Pending question ID when replying'},person:{type:'string',description:'Local NPC ID for a quest giver'},
  town:{type:'string'},job:{type:'string'},definition:{type:'object',properties:{id:{type:'string'},label:{type:'string'},batch:{type:'integer'},steps:{type:'array',items:{type:'string'}}},required:['id','label','batch','steps']},
  relation:{type:'integer',minimum:-20,maximum:20},decision:{type:'string',enum:['accepted','declined','negotiated']},after:{type:'string'},x:{type:'number'},y:{type:'number'},kind:{type:'string',enum:['supplies','scout','hunt','fair','survey','build','raid']},title:{type:'string',maxLength:80},text:{type:'string',maxLength:400}
 }}
};
function realmAgent(v){
 if(!v.ok)return v;
 if(v.result?.entries)return {ok:true,result:v.result};
 return {ok:true,result:v.result,time:v.world.time,mode:'dungeon-master',...Realms.stewardView(v.world)};
}
