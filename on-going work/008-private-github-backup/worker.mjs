import {MAX_SAVE,parseSave} from './realm-save.mjs';
import {page,style,script} from './portal.mjs';
const enc=new TextEncoder(),dec=new TextDecoder();
const file='new-age-nights/solo-realm.json';
const shaRE=/^[0-9a-f]{40}$/;
const repoRE=/^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9_.-]{1,100}$/i;
const b64=bytes=>{
 let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.slice(i,i+16384));
 return btoa(binary);
};
const b64url=bytes=>b64(bytes).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const unb64=text=>Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0));
const random=()=>b64url(crypto.getRandomValues(new Uint8Array(32)));
const nonceRE=/^[A-Za-z0-9_-]{43}$/;
const common={'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY"};
const err=(status,message)=>Object.assign(new Error(message),{status});
const reply=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers:{...common,'Content-Type':'application/json; charset=utf-8',...headers}});
const asset=(body,type)=>new Response(body,{headers:{...common,'Content-Type':type+'; charset=utf-8'}});
const cookie=(name,value,life)=>'__Host-nan-'+name+'='+value+'; Path=/; Max-Age='+life+'; Secure; HttpOnly; SameSite=Lax';
const getCookie=(request,name)=>request.headers.get('cookie')?.split(/;\s*/).find(c=>c.startsWith('__Host-nan-'+name+'='))?.split('=')[1];
async function key(env){return crypto.subtle.importKey('raw',unb64(env.SESSION_KEY),'AES-GCM',false,['encrypt','decrypt']);}
async function seal(env,type,value){
 const iv=crypto.getRandomValues(new Uint8Array(12)),cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(type)},await key(env),enc.encode(JSON.stringify(value))));
 const token=new Uint8Array(iv.length+cipher.length);token.set(iv);token.set(cipher,iv.length);return b64url(token);
}
async function unseal(env,type,value){
 try{
  if(!value||value.length>3900)return null;
  const bytes=unb64(value),iv=bytes.slice(0,12);
  const result=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:enc.encode(type)},await key(env),bytes.slice(12))));
  return result.exp>Date.now()?result:null;
 }catch{return null;}
}
function redirect(url,cookies=[]){
 const headers=new Headers({...common,Location:url});
 for(const value of cookies)headers.append('Set-Cookie',value);
 return new Response(null,{status:303,headers});
}
async function readBounded(response,limit){
 const nominal=Number(response.headers.get('content-length'));if(nominal>limit)throw err(413,'This save is too large.');
 if(!response.body)throw err(400,'The save was empty.');
 const reader=response.body.getReader();const buffers=[];let size=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){void reader.cancel();throw err(413,'This save is too large.');}buffers.push(value);}
 }finally{reader.releaseLock();}
 const all=new Uint8Array(size);let off=0;for(const data of buffers){all.set(data,off);off+=data.length;}return dec.decode(all);
}
async function body(request){
 if(!request.headers.get('content-type')?.startsWith('application/json'))throw err(415,'Send JSON.');
 const text=await readBounded(request,MAX_SAVE+1024);
 try{return JSON.parse(text);}catch{throw err(400,'Invalid JSON.');}
}
export function createWorker(upstream=(...a)=>fetch(...a)){
 async function api(token,path,opts={}){
  const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'New-Age-Nights-Backup',...opts.headers};
  const res=await upstream('https://api.github.com'+path,{...opts,headers,redirect:'error',signal:AbortSignal.timeout(12000)});
  if(res.status===401)throw err(401,'GitHub authorization expired. Connect again.');
  return res;
 }
 async function list(session){
  const available=[];
  for(let page=1;page<=3;page++){
   const res=await api(session.token,'/user/installations?per_page=30&page='+page);
   if(!res.ok)throw err(502,'GitHub could not list your app installations.');
   const installs=(await res.json()).installations??[];
   for(const i of installs){
    if(i.repository_selection!=='selected'||i.suspended_at||!Number.isSafeInteger(i.id))continue;
    const rr=await api(session.token,'/user/installations/'+i.id+'/repositories?per_page=2');
    if(!rr.ok)continue;
    const {total_count,repositories=[]}=await rr.json(),r=repositories[0];
    if(total_count===1&&r?.private&&r.visibility==='private'&&!r.archived&&repoRE.test(r.full_name)&&Number.isSafeInteger(r.id))
     available.push({id:r.id,repo:r.full_name,installation:i.id});
   }
   if(installs.length<30)break;
  }
  return available;
 }
 async function checkRepo(session){
  const picked=session.repo;
  if(!picked?.repo||!repoRE.test(picked.repo))throw err(400,'Choose a private repository first.');
  const a=await api(session.token,'/user/installations/'+picked.installation+'/repositories?per_page=2');
  const l=a.ok?await a.json():null,r=l?.repositories?.[0];
  if(l?.total_count!==1||r?.id!==picked.id||r.full_name!==picked.repo||!r.private||r.visibility!=='private'||r.archived)
   throw err(403,'The selected repository is no longer eligible. Reconnect GitHub.');
  return '/repos/'+picked.repo.split('/').map(encodeURIComponent).join('/');
 }
 async function existing(token,base){
  const v=await api(token,base+'/contents/'+file,{headers:{Accept:'application/vnd.github.object+json'}});
  if(v.status===404)return null;
  if(!v.ok)throw err(502,'Could not check the backup on GitHub.');
  const data=await v.json();
  if(data.type!=='file'||!shaRE.test(data.sha)||!Number.isSafeInteger(data.size)||data.size>MAX_SAVE)
   throw err(409,'The backup path contains something other than a supported save file.');
  return data;
 }
 return {async fetch(request,env){
  try{
   if(!env.GITHUB_CLIENT_ID||!env.GITHUB_CLIENT_SECRET||!nonceRE.test(env.SESSION_KEY??'')||!/^[a-z0-9-]+$/.test(env.GITHUB_APP_SLUG??''))
    return reply({error:'Backup service is not configured.'},503);
   const origin=new URL(env.PORTAL_ORIGIN).origin,gameOrigin=new URL(env.GAME_ORIGIN).origin,url=new URL(request.url),path=url.pathname;
   if(!origin.startsWith('https://')||!gameOrigin.startsWith('https://')||url.origin!==origin)throw err(421,'Wrong backup service address.');
   if(request.method==='GET'&&path==='/')return asset(page,'text/html');
   if(request.method==='GET'&&path==='/portal.css')return asset(style,'text/css');
   if(request.method==='GET'&&path==='/portal.js')return asset(script,'text/javascript');
   if(request.method==='GET'&&path==='/api/config')return reply({gameOrigin,appInstall:'https://github.com/apps/'+env.GITHUB_APP_SLUG+'/installations/new'});
   if(request.method==='GET'&&path==='/oauth/start'){
    const state=random(),verifier=random(),challenge=b64url(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(verifier))));
    const q=new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,redirect_uri:origin+'/oauth/callback',state,code_challenge:challenge,code_challenge_method:'S256',scope:'offline_access',allow_signup:'false'});
    return redirect('https://github.com/login/oauth/authorize?'+q,[cookie('oauth',await seal(env,'oauth',{state,verifier,exp:Date.now()+600000}),600)]);
   }
   if(request.method==='GET'&&path==='/oauth/callback'){
    const txn=await unseal(env,'oauth',getCookie(request,'oauth'));
    const code=url.searchParams.get('code');
    if(!txn||txn.state!==url.searchParams.get('state')||!code||code.length>256)
     return redirect('/?authorization=failed',[cookie('oauth','',0)]);
    const p=new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,client_secret:env.GITHUB_CLIENT_SECRET,code,code_verifier:txn.verifier,redirect_uri:origin+'/oauth/callback'});
    const token=await upstream('https://github.com/login/oauth/access_token',{method:'POST',body:p,headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(12000)});
    const data=await token.json();
    if(!token.ok||typeof data.access_token!=='string'||data.access_token.length>512||data.token_type?.toLowerCase()!=='bearer')
     return redirect('/?authorization=failed',[cookie('oauth','',0)]);
    const life=Math.max(1,Math.min(900,Number(data.expires_in)||900));
    const session=await seal(env,'session',{token:data.access_token,exp:Date.now()+life*1000});
    return redirect('/?authorization=done',[cookie('oauth','',0),cookie('session',session,life)]);
   }
   if(request.method!=='POST'||!path.startsWith('/api/'))throw err(404,'Not found.');
   if(request.headers.get('origin')!==origin)throw err(403,'Open the backup window to continue.');
   if(path==='/api/disconnect')return reply({ok:true},200,{'Set-Cookie':cookie('session','',0)});
   const session=await unseal(env,'session',getCookie(request,'session'));
   if(!session)throw err(401,'Connect GitHub to continue.');
   if(path==='/api/session')return reply({repository:session.repo?.repo??null});
   if(path==='/api/repositories')return reply({repositories:await list(session)});
   if(path==='/api/select'){
    if(session.repo)throw err(409,'Disconnect before choosing a different repository.');
    const {id}=await body(request);
    const repo=(await list(session)).find(r=>r.id===id);
    if(!repo)throw err(403,'Install the GitHub App on only one private repository.');
    const value=await seal(env,'session',{...session,repo});
    return reply({repository:repo.repo},200,{'Set-Cookie':cookie('session',value,Math.max(1,Math.floor((session.exp-Date.now())/1000)))});
   }
   if(!['/api/status','/api/backup','/api/restore'].includes(path))throw err(404,'Not found.');
   const base=await checkRepo(session);
   const previous=await existing(session.token,base);
   if(path==='/api/status')return reply({sha:previous?.sha??null,path:file});
   if(path==='/api/restore'){
    if(!previous)throw err(404,'There is no backup in this repository yet.');
    const blob=await api(session.token,base+'/git/blobs/'+previous.sha,{headers:{Accept:'application/vnd.github.raw+json'}});
    if(!blob.ok)throw err(502,'Could not read the backup from GitHub.');
    const save=parseSave(await readBounded(blob,MAX_SAVE));
    if(!save)throw err(422,'The GitHub file is not a valid New Age Nights solo save.');
    return reply({save});
   }
   const {save,expected}=await body(request);
   if(expected!==(previous?.sha??null))throw err(409,'The backup changed. Review it before trying again.');
   const serialized=JSON.stringify(save),clean=parseSave(serialized);
   if(!clean)throw err(422,'Unsupported or oversized solo save. Use Export Save instead.');
   const write=await api(session.token,base+'/contents/'+file,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:'Back up New Age Nights solo realm',content:b64(enc.encode(JSON.stringify(clean))),...(previous?{sha:previous.sha}:{})})});
   if(write.status===409||write.status===422)throw err(409,'GitHub rejected the update. Check the repo is initialized and the branch allows commits, then refresh.');
   if(!write.ok)throw err(502,'GitHub rejected the backup. Check access to the repository.');
   const data=await write.json();return reply({ok:true,commit:data.commit?.sha??null,path:file});
  }catch(e){return reply({error:e.status?e.message:'Backup unavailable. No automatic retry was made.'},e.status??502);}
 }};
}
export default createWorker();
