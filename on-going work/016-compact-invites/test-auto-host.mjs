import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {request} from 'node:https';
import {checkServerIdentity} from 'node:tls';
import {mkdtempSync,readFileSync,existsSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {request as httpRequest} from 'node:http';
const qa=mkdtempSync(join(tmpdir(),'nan-direct-fixture-'));
const dir=mkdtempSync(join(tmpdir(),'nan-direct-test-')),port=25177,local='http://127.0.0.1:'+port,publicAddress='8.8.4.4',https='https://'+publicAddress;
const realCaddy=process.env.TEST_CADDY;
assert(realCaddy,'Set TEST_CADDY to the absolute path of the Caddy Linux executable.');
const openssl=args=>execFileSync('openssl',args,{cwd:qa,stdio:'ignore'});
openssl(['req','-x509','-newkey','rsa:2048','-nodes','-subj','/CN=New Age Nights Test CA','-days','2','-keyout','ca.key','-out','ca.crt']);
openssl(['req','-new','-newkey','rsa:2048','-nodes','-subj','/CN=fixture','-keyout','server.key','-out','server.csr']);
writeFileSync(join(qa,'server.ext'),'subjectAltName=IP:8.8.4.4\nextendedKeyUsage=serverAuth\n');
openssl(['x509','-req','-in','server.csr','-CA','ca.crt','-CAkey','ca.key','-CAcreateserial','-days','1','-extfile','server.ext','-out','server.crt']);
writeFileSync(join(qa,'patchos.mjs'),`import os from 'node:os'; import {syncBuiltinESMExports} from 'node:module';
os.networkInterfaces=()=>({Ethernet:[{family:'IPv4',internal:false,address:'192.168.2.12'}]});syncBuiltinESMExports();
const old=globalThis.fetch;globalThis.fetch=(url,...args)=>url==='https://api.ipify.org?format=json'?Promise.resolve(new Response('{"ip":"8.8.4.4"}')):old(url,...args);`);
const helper=`#!${process.execPath}
import {readFileSync,writeFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
const source=readFileSync(process.argv[process.argv.indexOf('--config')+1],'utf8');
writeFileSync('fixture.Caddyfile',source.replace(/ tls \\{[^]*?\\n \\}/,' tls "${join(qa,'server.crt')}" "${join(qa,'server.key')}"\\n bind 127.0.0.1'));
const child=spawn(${JSON.stringify(realCaddy)},['run','--config','./fixture.Caddyfile','--adapter','caddyfile'],{stdio:'inherit'});
const quit=()=>child.kill();process.on('SIGTERM',quit);process.on('SIGINT',quit);child.on('exit',code=>process.exit(code??0));
`;
writeFileSync(join(qa,'fake-caddy.mjs'),helper,{mode:0o700});
const ca=readFileSync(join(qa,'ca.crt'));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let child;function launch(){
 child=spawn(process.execPath,['--import',join(qa,'patchos.mjs'),'worker/local-host.mjs','--direct'],{env:{...process.env,ASHEN_PORT:String(port),ASHEN_DATA_DIR:dir,ASHEN_HTTPS_BIN:join(qa,'fake-caddy.mjs'),NODE_EXTRA_CA_CERTS:join(qa,'ca.crt')},stdio:'inherit'});
}
async function status(state){
 for(let i=0;i<120;i++){
  try{const r=await fetch(local+'/api/internet-link').then(r=>r.json());if(r.state===state)return r;}catch{}
  await wait(150);
 }
 throw Error('Did not reach '+state);
}
const remote=(path,method='GET',cookie='',body)=>new Promise((resolve,reject)=>{
 const r=request({host:'127.0.0.1',port:28443,path,method,agent:false,servername:'',ca,
  checkServerIdentity:(_name,c)=>checkServerIdentity(publicAddress,c),headers:{Host:publicAddress,cookie,...(body?{'Origin':https,'Content-Type':'application/json'}:{})}},res=>{
   const out=[];res.on('data',v=>out.push(v));res.on('end',()=>resolve({code:res.statusCode,headers:res.headers,body:Buffer.concat(out).toString()}));
  });
  r.on('error',reject);r.end(body?JSON.stringify(body):undefined);
});
function infoSet(cookie,address){return fetch(local+'/api/internet-link',{method:'POST',headers:{cookie,origin:local,'Content-Type':'application/json'},body:JSON.stringify(typeof address==='object'&&address?address:{address})});}
async function stop(){
 const done=new Promise(r=>child.once('exit',r));
 child.kill('SIGINT');await done;await wait(500);
}
try{
 launch();
 const base=await status('local');assert(['detecting','found'].includes(base.addressLookup));assert.equal(base.lan[0].address,'192.168.2.12');
 const cookie=(await fetch(local)).headers.get('set-cookie').split(';')[0];
 assert.equal((await infoSet(cookie,'192.168.2.12')).status,400);
 assert.equal((await infoSet(cookie,'8.8.4.4\nfoo')).status,400);
 assert.equal(base.detectedIPv4,publicAddress);
 assert.equal((await infoSet(cookie,{mode:'auto'})).status,200);
 const ready=await status('ready');assert.equal(ready.origin,https);
 assert(existsSync(join(dir,'worlds.sqlite')));
 let calls=async args=>fetch(local+'/api/realms',{method:'POST',headers:{cookie,origin:local,'Content-Type':'application/json'},body:JSON.stringify(args)}).then(r=>r.json());
 const realm=await calls({action:'create'});assert(realm.ok,realm.error);
 const lanAddress='192.168.2.12:'+port;
 const lanReq=(path,params={},data)=>new Promise((ok,fail)=>{
  const r=httpRequest(local+path,{...params,headers:{...params.headers,host:lanAddress}},res=>{
   const b=[];res.on('data',c=>b.push(c));res.on('end',()=>ok({status:res.statusCode,headers:res.headers,body:Buffer.concat(b).toString()}));
  });r.on('error',fail);r.end(data?JSON.stringify(data):undefined);
 });
 const la=(await lanReq('/')).headers['set-cookie'][0].split(';')[0];
 const lanCall=async args=>JSON.parse((await lanReq('/api/realms',{method:'POST',headers:{cookie:la,origin:'http://'+lanAddress,'Content-Type':'application/json'}},args)).body);
 const li=await calls({key:realm.key,action:'partyInvite',kind:'player'});
 const lg=await lanCall({action:'partyJoin',room:realm.party.room,short:li.result.short,name:'LAN fixture'});
 assert(lg.ok&&lg.role>=3,lg.error);
 const out=await calls({key:realm.key,action:'partyInvite',kind:'player'});assert(out.result.ok);
 assert.match(out.result.short,/^[pw][A-Za-z0-9_-]{16}$/);
 const page=await remote('/');assert.equal(page.code,200);
 assert.match(page.headers['set-cookie'][0],/Secure/);
 assert.match(page.body,/data-internet-guest="true"/);
 const guestCookie=page.headers['set-cookie'][0].split(';')[0];
 assert.equal((await remote('/api/local-settings')).code,404);
 assert.equal((await remote('/api/internet-link')).code,404);
 const joined=JSON.parse((await remote('/api/realms','POST',guestCookie,{action:'partyJoin',short:out.result.short,name:'Cellular fixture'})).body);
 assert(joined.ok&&joined.role>=3,joined.error);
 const statusGuest=async()=>{const r=await remote('/api/realms','POST',guestCookie,{action:'status',room:realm.party.room});assert.equal(r.code,200,JSON.stringify(r));assert(r.body,JSON.stringify(r));return JSON.parse(r.body);};
 assert.equal((await statusGuest()).role,joined.role);
 assert((await lanCall({action:'status',room:realm.party.room})).world.players[joined.role]);
 assert((await statusGuest()).world.players[lg.role]);
 await stop();launch();await status('ready');
 assert.equal((await statusGuest()).role,joined.role,'direct guests resume the same seat after a restart');
 assert.equal((await infoSet(cookie,null)).status,200);await status('local');
 assert.equal((await infoSet(cookie,{mode:'manual',address:publicAddress})).status,200);
 assert.equal((await status('ready')).addressMode,'manual');
 assert.equal((await infoSet(cookie,null)).status,200);await status('local');
 assert.equal((await lanCall({action:'status',room:realm.party.room})).role,lg.role,'stopping HTTPS leaves LAN running');
 console.log('PASS: automatic IPv4 and override, compact LAN and HTTPS invites, real Caddy and trusted TLS, same-seat restart and no LAN disconnect when stopping HTTPS.');
}finally{
 if(child?.exitCode===null)await stop();
 rmSync(dir,{force:true,recursive:true});rmSync(qa,{force:true,recursive:true});
}
