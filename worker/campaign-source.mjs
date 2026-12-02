const campaignAPI='/api/campaign-source';
const githubCatalog='connector_76869538009648d5b282a4bb21c3d157';
function validateCatalog(v){
 if(!v||v.schema!==1||typeof v.revision!=='string'||!(/^[A-Za-z0-9._-]{1,45}$/).test(v.revision)||!Array.isArray(v.hooks)||v.hooks.length>25)return null;
 const hooks=[];
 for(const c of v.hooks){
  if(!c||!['fair','survey','build','raid'].includes(c.kind)||typeof c.title!=='string'||!c.title.trim()||c.title.length>80||typeof c.premise!=='string'||c.premise.length>210)return null;
  hooks.push({kind:c.kind,title:c.title,premise:c.premise});
 }
 return {revision:v.revision,hooks};
}
async function campaignSource(db,connector,args){
 if(!args||!SECRET.test(args.key??''))return {ok:false,error:'A valid realm is required.'};
 const lookup=()=>db.prepare("SELECT id,revision,state FROM rooms WHERE p2=? AND substr(id,1,1)='r'").bind(args.key).first();
 const room=await lookup();if(!room)return {ok:false,error:'This is not a player realm code.'};
 const now=Date.now();
 const cur=await loadRealmState(room.state),current=Realms.enableDirector(cur.world);
 if((current.catalog?.checkedAt??0)>now-165_000)return {ok:true,revision:current.catalog.revision,cached:true};
 if(!connector?.invoke)return {ok:false,stale:current.catalog?.revision??null,error:'GitHub is not available in this session.'};
 let catalog;
 try{
  const out=await connector.invoke(githubCatalog,'fetch_file',{repository_full_name:'ininihongo/Ashen-Realm',path:'campaign/hooks.json',ref:'main'});
  if(out?.status!=='success')return {ok:false,stale:current.catalog?.revision??null,error:'GitHub did not confirm a read. Existing campaign rules are unchanged.'};
  const data=out.result?.structuredContent;
  if(typeof data?.content!=='string'||data.content.length>16000||data.encoding&&data.encoding!=='utf-8')return {ok:false,error:'Unsupported campaign catalog.'};
  catalog=validateCatalog(JSON.parse(data.content));if(!catalog)return {ok:false,error:'Campaign catalog validation failed.'};
  catalog.commitBlob=typeof data.sha==='string'?data.sha.slice(0,64):null;
 }catch{return {ok:false,stale:current.catalog?.revision??null,error:'GitHub catalog is not reachable.'};}
 for(let i=0;i<8;i++){
  const row=await lookup();if(!row)return {ok:false,error:'Realm is closed.'};
  const r=await loadRealmState(row.state),d=Realms.enableDirector(r.world);
  d.catalog={...catalog,checkedAt:now};
  const up=await db.prepare('UPDATE rooms SET revision=revision+1,state=? WHERE id=? AND revision=?').bind(await saveRealmState(r),row.id,row.revision).run();
  if(up.meta.changes)return {ok:true,revision:catalog.revision};
 }
 return {ok:false,error:'The catalog will be retried outside the movement loop.'};
}
