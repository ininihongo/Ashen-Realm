const campaignAPI='/api/campaign-source';
const githubCatalog='https://raw.githubusercontent.com/ininihongo/Ashen-Realm/main/campaign/hooks.json';
function validateCatalog(v){
 if(!v||v.schema!==1||typeof v.revision!=='string'||!(/^[A-Za-z0-9._-]{1,45}$/).test(v.revision)||!Array.isArray(v.hooks)||v.hooks.length>25)return null;
 const hooks=[];
 for(const c of v.hooks){
  if(!c||!['fair','survey','build','raid'].includes(c.kind)||typeof c.title!=='string'||!c.title.trim()||c.title.length>80||typeof c.premise!=='string'||c.premise.length>210)return null;
  hooks.push({kind:c.kind,title:c.title,premise:c.premise});
 }
 if(v.jobs!=null&&(!Array.isArray(v.jobs)||v.jobs.length>24))return null;
 const jobs=(v.jobs??[]).map(Realms.validateJob);
 if(jobs.some(x=>!x)||new Set(jobs.map(j=>j.id)).size!==jobs.length)return null;
 return {revision:v.revision,hooks,jobs};
}
const githubConversations='https://raw.githubusercontent.com/ininihongo/Ashen-Realm/main/campaign/conversations.json';
const conversationKeys=new Set(['leaderWork','unassigned','tradeDirections','noMarket','gift','pact','letterAccept','letterDecline','letterNegotiate']);
function validateConversations(v){
 if(v?.schema!==1||!(/^[A-Za-z0-9._-]{1,45}$/).test(v.revision??'')||!v.replies||typeof v.replies!=='object'||Array.isArray(v.replies))return null;
 const entries=Object.entries(v.replies);
 if(!entries.length||entries.some(([k,t])=>!conversationKeys.has(k)||typeof t!=='string'||!t.trim()||t.length>240||/[\p{Cc}\p{Cf}]/u.test(t)))return null;
 return {revision:v.revision,replies:Object.fromEntries(entries)};
}
async function githubConversationPack(){
 try{
  const r=await fetch(githubConversations,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(5000),redirect:'error'});
  if(!r.ok||!r.body)return null;
  const reader=r.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let raw='',bytes=0;
  try{
   for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>8192){await reader.cancel();return null;}raw+=decoder.decode(part.value,{stream:true});}
   raw+=decoder.decode();
  }finally{reader.releaseLock();}
  return validateConversations(JSON.parse(raw));
 }catch{return null;}
}
async function campaignSource(db,args,identity,localHost=false){
 if(localHost)return pullHostHub(db,args,identity);
 if(!args||!SECRET.test(args.key??''))return {ok:false,error:'A valid realm is required.'};
 const lookup=()=>db.prepare("SELECT id,revision,state FROM rooms WHERE p2=? AND substr(id,1,1)='r'").bind(args.key).first();
 const room=await lookup();if(!room)return {ok:false,error:'This is not a player realm code.'};
 const now=Date.now();
 const cur=await loadRealmState(room.state);if(cur.party?.owner&&identity!==cur.party.owner)return {ok:false,error:'Sign into the realm owner account.'};
 const current=Realms.enableDirector(cur.world);
 if((current.catalog?.checkedAt??0)>now-165_000)return {ok:true,revision:current.catalog.revision,cached:true};

 let catalog;
 const dialogue=localHost?githubConversationPack():null;
 try{
  const out=await fetch(githubCatalog,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!out.ok||!out.body) return {ok:false,stale:current.catalog?.revision??null,error:'GitHub did not confirm a read. Existing campaign rules are unchanged.'};
  const reader=out.body.getReader(),utf=new TextDecoder('utf-8',{fatal:true});
  let size=0,raw='';
  try{
   for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>16000){await reader.cancel();return {ok:false,error:'Campaign catalog is too large.'};}raw+=utf.decode(part.value,{stream:true});}
   raw+=utf.decode();
  }finally{reader.releaseLock();}
  catalog=validateCatalog(JSON.parse(raw));if(!catalog)return {ok:false,error:'Campaign catalog validation failed.'};
  catalog.sourceTag=out.headers.get('etag')?.slice(0,80)??null;
 }catch{return {ok:false,stale:current.catalog?.revision??null,error:'GitHub catalog is not reachable.'};}
 const conversations=await dialogue;
 for(let i=0;i<8;i++){
  const row=await lookup();if(!row)return {ok:false,error:'Realm is closed.'};
  const r=await loadRealmState(row.state),d=Realms.enableDirector(r.world);
  d.catalog={...catalog,checkedAt:now,...(conversations||d.catalog?.conversations?{conversations:conversations??d.catalog.conversations}:{})};
  const up=await db.prepare('UPDATE rooms SET revision=revision+1,state=? WHERE id=? AND revision=?').bind(await saveRealmState(r),row.id,row.revision).run();
  if(up.meta.changes)return {ok:true,revision:catalog.revision};
 }
 return {ok:false,error:'The catalog will be retried outside the movement loop.'};
}

const localHubAPI='/api/local-hub';
const githubHubQuests='https://raw.githubusercontent.com/ininihongo/Ashen-Realm/main/campaign/hub/quests.json';
const HUB_AUTO_MS=165_000,HUB_MANUAL_MS=6000;
let hubInflight=null,hubRecent=null;
async function readHubJson(url,limit){
 const r=await fetch(url,{headers:{Accept:'application/json'},cache:'no-cache',redirect:'error',signal:AbortSignal.timeout(7000)});
 if(!r.ok||!r.body)throw Error('download');
 const decoder=new TextDecoder('utf-8',{fatal:true}),reader=r.body.getReader();let raw='',bytes=0;
 try{
  for(;;){const p=await reader.read();if(p.done)break;bytes+=p.value.byteLength;if(bytes>limit){await reader.cancel();throw Error('size');}
   raw+=decoder.decode(p.value,{stream:true});}
  raw+=decoder.decode();return JSON.parse(raw);
 }finally{reader.releaseLock();}
}
async function pullPublicHub(){
 if(hubRecent&&Date.now()-hubRecent.at<HUB_MANUAL_MS)return hubRecent.result;
 if(hubInflight)return hubInflight;
 hubInflight=(async()=>{
  let result;
  try{
   const [q,other,voices]=await Promise.all([readHubJson(githubHubQuests,65_536),
    readHubJson(githubCatalog,16_000).catch(()=>null),githubConversationPack()]);
   const pack=Realms.validateHubQuests(q);
   result=pack?{ok:true,pack,catalog:validateCatalog(other),conversations:voices}:{ok:false,error:'The public quest pack did not pass validation.'};
  }catch{result={ok:false,error:'The public Ashen Hub could not be read. The previous quests are unchanged.'};}
  hubRecent={at:Date.now(),result};return result;
 })();
 try{return await hubInflight;}finally{hubInflight=null;}
}
function localHubView(d,cached=false){
 const h=d.hub;
 return {ok:true,enabled:h?.enabled===true,revision:h?.pack?.revision??null,total:h?.pack?.quests?.length??0,
  importedAt:h?.importedAt??null,error:h?.error??null,cached};
}
async function pullHostHub(db,args,identity){
 if(!args||!SECRET.test(args.key??'')||!identity)return {ok:false,error:'Open this realm as the host.'};
 const lookup=()=>db.prepare("SELECT id,revision,state FROM rooms WHERE p2=? AND substr(id,1,1)='r'").bind(args.key).first();
 const row=await lookup();if(!row)return {ok:false,error:'Could not find that realm.'};
 const initial=await loadRealmState(row.state);
 if(initial.localTransfer||initial.party?.owner!==identity)return {ok:false,error:'Only the host can sync this realm.'};
 const h=initial.world.director?.hub;
 if(!h?.enabled)return {ok:false,enabled:false,error:'Ashen Hub is off. Enable it under developer options.'};
 const now=Date.now(),limit=args.force===true?HUB_MANUAL_MS:HUB_AUTO_MS;
 if((h.checkedAt??0)>now-limit)return localHubView(initial.world.director,true);
 const update=await pullPublicHub();
 for(let i=0;i<8;i++){
  const latest=await lookup();if(!latest)return {ok:false,error:'Realm closed.'};
  const g=await loadRealmState(latest.state),d=g.world.director;
  if(g.party?.owner!==identity||!d?.hub?.enabled)return {ok:false,enabled:false,error:'Ashen Hub was turned off. No content was imported.'};
  if((d.hub.checkedAt??0)>now)return localHubView(d,true);
  d.hub.checkedAt=now;
  if(update.ok){
   if(d.hub.pack?.revision!==update.pack.revision||JSON.stringify(d.hub.pack)!==JSON.stringify(update.pack)){
    d.hub.pack=update.pack;d.hub.importedAt=now;
    Realms.noteWorld(g.world,'hub.pack_imported',{revision:update.pack.revision,quests:update.pack.quests.length});
   }
   delete d.hub.error;
   if(update.catalog||update.conversations)d.catalog={...d.catalog,...update.catalog,checkedAt:now,
    ...(update.conversations?{conversations:update.conversations}:{})};
  }else d.hub.error=update.error;
  const saved=await saveRealmState(g);
  if(saved.length>1_600_000)return {ok:false,error:'There is not enough space in this realm for the Hub pack. The old pack is intact.'};
  const wrote=await db.prepare('UPDATE rooms SET revision=revision+1,state=? WHERE id=? AND revision=?').bind(saved,latest.id,latest.revision).run();
  if(wrote.meta.changes)return localHubView(d);
 }
 return {ok:false,error:'The realm is busy. Try again shortly.'};
}
