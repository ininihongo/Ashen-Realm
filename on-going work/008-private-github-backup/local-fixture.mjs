import {createServer} from 'node:https';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createWorker} from './worker.mjs';
const tls={key:readFileSync('key.pem'),cert:readFileSync('cert.pem')};
const PORTAL='https://127.0.0.1:19561',GAME='https://127.0.0.1:19560';
const env={PORTAL_ORIGIN:PORTAL,GAME_ORIGIN:GAME,GITHUB_CLIENT_ID:'mock',GITHUB_CLIENT_SECRET:'mock',GITHUB_APP_SLUG:'mock',SESSION_KEY:Buffer.alloc(32,5).toString('base64url')};
const repo={private:true,visibility:'private',id:29,full_name:'mock/solo-backup'};
let blob=null;
const worker=createWorker(async(u,req)=>{
 const path=new URL(u).pathname;
 const J=data=>Response.json(data);
 if(path.includes('/login/oauth/access_token'))return J({access_token:'mock-test-token',token_type:'bearer'});
 if(path==='/user/installations')return J({installations:[{id:1,repository_selection:'selected'}]});
 if(path==='/user/installations/1/repositories')return J({total_count:1,repositories:[repo]});
 if(path.endsWith('/contents/new-age-nights/solo-realm.json')){
  if(req.method==='PUT'){blob=Buffer.from(JSON.parse(req.body).content,'base64');return J({commit:{sha:'a'.repeat(40)}});}
  return blob?J({size:blob.length,sha:'c'.repeat(40),type:'file'}):new Response('',{status:404});
 }
 if(path.endsWith('/git/blobs/'+'c'.repeat(40)))return new Response(blob);
 return new Response('',{status:404});
});
createServer(tls,async(req,res)=>{
 try{
  const url=new URL(req.url,PORTAL);
  let result;
  if(url.pathname==='/fake-session'){
   const begin=await worker.fetch(new Request(PORTAL+'/oauth/start'),env);
   const state=new URL(begin.headers.get('location')).searchParams.get('state');
   const cookie=begin.headers.getSetCookie()[0].split(';')[0];
   result=await worker.fetch(new Request(PORTAL+'/oauth/callback?code=mock&state='+state,{headers:{cookie}}),env);
  }else{
   const buffers=[];for await(const part of req)buffers.push(part);
   result=await worker.fetch(new Request(url,{method:req.method,headers:req.headers,...(buffers.length?{body:Buffer.concat(buffers)}:{})}),env);
  }
  for(const [key,value] of result.headers)if(key!=='set-cookie')res.setHeader(key,value);
  if(result.headers.getSetCookie().length)res.setHeader('Set-Cookie',result.headers.getSetCookie());
  res.statusCode=result.status;res.end(Buffer.from(await result.arrayBuffer()));
 }catch(e){res.writeHead(500);res.end('fixture error '+e.message);}
}).listen(19561,'127.0.0.1');
const dist=resolve('test-fixture-docs');
createServer(tls,(req,res)=>{
 const url=new URL(req.url,GAME),p=resolve(dist,'.'+(url.pathname==='/'?'/index.html':url.pathname));
 if(!p.startsWith(dist+'/')||!existsSync(p)){res.statusCode=404;res.end();return;}
 res.setHeader('Content-Type',p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'application/javascript');
 res.end(readFileSync(p));
}).listen(19560,'127.0.0.1');
