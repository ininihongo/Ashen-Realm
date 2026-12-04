import assert from 'node:assert/strict';
import {createWorker} from './worker.mjs';
import {MAX_SAVE} from './realm-save.mjs';
const env={PORTAL_ORIGIN:'https://backup.example.com',GAME_ORIGIN:'https://game.example.com',GITHUB_CLIENT_ID:'mock-client',GITHUB_CLIENT_SECRET:'mock-secret',GITHUB_APP_SLUG:'new-age-nights',SESSION_KEY:Buffer.alloc(32,7).toString('base64url')};
const githubToken='mock-github-user-token',a='a'.repeat(40),b='b'.repeat(40),commit='c'.repeat(40);
const repo={id:10,full_name:'charlie/realm-saves',visibility:'private',private:true};
const root='/repos/charlie/realm-saves';
const baseRealm={v:1,seed:17,time:60,players:{2:{x:1,y:2,pack:{},stats:{},vision:{}}},shots:[],fx:[],log:[]};
for(const k of ['buildings','claims','nodes','roads','drops','people','foes','markets','known','formations','earth','waters'])baseRealm[k]={};
const save={format:'new-age-nights-solo',version:1,realm:baseRealm};
let codeChecks=0,writes=0,stored=null,sha=null,usingPublic=false,all=false,challenge=null;
const ok=data=>Response.json(data);
const mock=async(url,req)=>{
 const path=new URL(url).pathname;
 if(path==='/login/oauth/access_token'){
  codeChecks++;assert.equal(req.body.get('client_secret'),env.GITHUB_CLIENT_SECRET);
  assert.equal(req.body.get('code'),'auth-code');
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(req.body.get('code_verifier')));
  assert.equal(Buffer.from(hash).toString('base64url'),challenge);
  return ok({access_token:githubToken,token_type:'bearer',expires_in:28800});
 }
 assert.equal(req.headers.Authorization,'Bearer '+githubToken);
 assert.equal(req.redirect,'error');
 if(path==='/user/installations')return ok({installations:[{id:1,repository_selection:all?'all':'selected'}]});
 if(path==='/user/installations/1/repositories')return ok({total_count:1,repositories:[usingPublic?{...repo,visibility:'public',private:false}:repo]});
 if(path===root+'/contents/new-age-nights/solo-realm.json'){
  if(req.method==='PUT'){
   writes++;const payload=JSON.parse(req.body);
   assert.equal(payload.sha,sha??undefined);
   stored=Buffer.from(payload.content,'base64').toString('utf8');sha=sha?b:a;
   return ok({commit:{sha:commit}});
  }
  return stored?ok({type:'file',size:Buffer.byteLength(stored),sha}):new Response(null,{status:404});
 }
 if(path===root+'/git/blobs/'+sha){
  assert.equal(req.headers.Accept,'application/vnd.github.raw+json');return new Response(stored);
 }
 throw Error('Unexpected endpoint '+path);
};
const worker=createWorker(mock),jar=new Map();
const connect=async(path,{verb='POST',data,origin=env.PORTAL_ORIGIN,omitCookie=false}={})=>{
 const method=verb;
 const req=new Request(env.PORTAL_ORIGIN+path,{method,headers:{
  ...(origin?{Origin:origin}:{}),
  ...(data!==undefined?{'Content-Type':'application/json'}:{}),
  ...(omitCookie?{}:{Cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')}),
 },...(data!==undefined?{body:JSON.stringify(data)}:{})});
 const res=await worker.fetch(req,env);
 for(const raw of res.headers.getSetCookie()){
  const [pair]=raw.split('; '),[key,value]=pair.split('=');
  assert.match(raw,/Secure; HttpOnly; SameSite=Lax/);
  assert(!raw.includes(githubToken));
  if(value)jar.set(key,value);else jar.delete(key);
 }
 return res;
};
await (async()=>{
 assert.equal((await connect('/api/session')).status,401);
 const config=await (await connect('/api/config',{verb:'GET'})).json();assert.equal(config.gameOrigin,env.GAME_ORIGIN);
 assert(!JSON.stringify(config).includes(env.GITHUB_CLIENT_SECRET));
 const go=async()=>new URL((await connect('/oauth/start',{verb:'GET'})).headers.get('location'));
 let goTo=await go();assert.equal(goTo.origin,'https://github.com');
 assert.equal(goTo.searchParams.get('code_challenge_method'),'S256');
 let wrong=await connect('/oauth/callback?state=forged&code=auth-code',{verb:'GET'});assert.match(wrong.headers.get('location'),/failed/);assert.equal(codeChecks,0);
 goTo=await go();challenge=goTo.searchParams.get('code_challenge');
 const cb=await connect('/oauth/callback?code=auth-code&state='+goTo.searchParams.get('state'),{verb:'GET'});
 assert.match(cb.headers.get('location'),/done/);assert.equal(codeChecks,1);
 assert.equal((await connect('/api/backup',{data:{save,expected:null},origin:env.GAME_ORIGIN})).status,403);
 all=true;assert.deepEqual((await (await connect('/api/repositories')).json()).repositories,[]);
 all=false;usingPublic=true;assert.deepEqual((await (await connect('/api/repositories')).json()).repositories,[]);
 usingPublic=false;assert.equal((await connect('/api/select',{data:{id:999}})).status,403);
 assert.equal((await connect('/api/select',{data:{id:10}})).status,200);
 assert.equal((await connect('/api/select',{data:{id:10}})).status,409);
 assert.equal((await connect('/api/restore')).status,404);
 assert.equal((await connect('/api/backup',{data:{save:{realm:'bad'},expected:null}})).status,422);
 assert.equal((await connect('/api/backup',{data:{save,expected:null}})).status,200);
 assert.equal(writes,1);
 assert.deepEqual((await (await connect('/api/restore')).json()).save,save);
 assert.equal((await connect('/api/backup',{data:{save,expected:null}})).status,409);
 assert.equal(writes,1);
 assert.equal((await connect('/api/backup',{data:{save,expected:a}})).status,200);
 assert.equal((await (await connect('/api/status')).json()).sha,b);
 assert.equal((await connect('/api/backup',{data:{save:{...save,huge:'x'.repeat(MAX_SAVE+2048)},expected:b}})).status,413);
 assert.equal(writes,2);
 usingPublic=true;assert.equal((await connect('/api/restore')).status,403);
 assert.equal((await connect('/api/backup',{data:{save,expected:b}})).status,403);
 usingPublic=false;
 assert.equal((await connect('/api/disconnect')).status,200);
 assert.equal((await connect('/api/status')).status,401);
 assert.equal(writes,2);
 console.log('PASS: OAuth state + PKCE, opaque HttpOnly sessions, one selected private repo, upload/restore, conflict and size limits, public-repo and foreign-origin rejection, disconnect');
})();
