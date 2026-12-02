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
