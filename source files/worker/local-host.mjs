import {createServer} from 'node:http';
import {networkInterfaces} from 'node:os';
import {randomBytes,createHmac,timingSafeEqual} from 'node:crypto';
import {execFileSync,execFile} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {fingerprint,makeTransfer,checkTransfer,transferKey,unwrapLocalState} from './local-transfer.mjs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {DatabaseSync} from 'node:sqlite';
import {canSync,syncCampaignSaves,backupCredentials,checkBackupRepository} from './github-saves.mjs';

const arg=process.argv.slice(2),lan=arg.includes('--lan'),syncOnly=arg.includes('--sync-now'),port=Number(process.env.ASHEN_PORT??4173);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Choose a port between 1024 and 65535.');
let addresses=[];if(lan)try{addresses=Object.values(networkInterfaces()).flat().filter(x=>x.family==='IPv4'&&!x.internal).map(x=>x.address);}catch{}
const hosts=new Set(['localhost','127.0.0.1',...(lan?addresses:[])]);
if(lan&&/^[a-z0-9.-]{1,253}$/i.test(process.env.ASHEN_GAME_HOST??''))hosts.add(process.env.ASHEN_GAME_HOST.toLowerCase());
const directory=process.env.ASHEN_DATA_DIR??'local-data';
mkdirSync(directory,{recursive:true});
const keyPath=join(directory,'installation.key');
if(!existsSync(keyPath))try{writeFileSync(keyPath,randomBytes(32),{flag:'wx',mode:0o600});}catch(err){if(err.code!=='EEXIST')throw err;}
const secret=readFileSync(keyPath);
if(secret.length!==32)throw Error('The installation key is damaged.');
const mac=s=>createHmac('sha256',secret).update(s).digest('hex');
const installation=mac('campaign save bucket').slice(0,24);
// Preview installations never replace the stable browser seat (cookies are not port scoped).
const seatCookie='ashen_preview_'+mac('preview browser seat name').slice(0,16);
const seatPattern=new RegExp('(?:^|;\\s*)'+seatCookie+'=([a-f0-9]{48})\\.([a-f0-9]{64})(?:;|$)');
const sqlite=new DatabaseSync(join(directory,'worlds.sqlite'));
sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
sqlite.exec(readFileSync('drizzle/0000_live.sql','utf8').replace('CREATE TABLE ','CREATE TABLE IF NOT EXISTS ').replace('CREATE INDEX ','CREATE INDEX IF NOT EXISTS '));
const backupPath=join(directory,'github-backup.json');
function configuredBackup(){
 if(!existsSync(backupPath))return process.env;
 try{return JSON.parse(readFileSync(backupPath,'utf8'))??{};}catch{return {};}
}
function updateBackup(config){
 const temp=backupPath+'.'+randomBytes(8).toString('hex')+'.tmp';
 try{writeFileSync(temp,JSON.stringify(config)+'\n',{flag:'wx',mode:0o600});renameSync(temp,backupPath);}
 finally{if(existsSync(temp))unlinkSync(temp);}
}
function stageTransfer(raw,expected){
 const t=checkTransfer(raw,expected),code=mac('hero or world transfer:'+t.digest).slice(0,32),id='r'+mac('transfer source:'+t.digest).slice(0,32);
 const state={at:Date.now(),seen:[0,0,0],localTransfer:t.kind,world:t.data};
 sqlite.prepare('INSERT OR IGNORE INTO rooms (id,p1,p2,revision,updated,state) VALUES (?,?,?,0,?,?)').run(id,randomBytes(16).toString('hex'),code,Date.now(),JSON.stringify(state));
 return {kind:t.kind,code};
}
if(arg[0]==='--fingerprint'){console.log(fingerprint(transferKey(directory)));sqlite.close();}
else if(arg[0]==='--stage-transfer'){
 try{
  if(!arg[1]||!arg[2])throw Error('Usage: --stage-transfer FILE VERIFIED_SENDER_FINGERPRINT');
  const file=readFileSync(arg[1]);if(file.length>2_100_000)throw Error('Transfer file is too large.');
  const {kind,code}=stageTransfer(file.toString(),arg[2]);
  console.log('Transfer type: '+kind+'\nPrivate transfer code to send back to the invited player: '+code);
 }catch(e){console.error(e.message);process.exitCode=1;}
 finally{sqlite.close();}
}
else if(syncOnly){const result=await syncCampaignSaves(sqlite,installation,configuredBackup());console.log(JSON.stringify(result));process.exitCode=result.ok?0:1;sqlite.close();}
else {
execFileSync(process.execPath,['worker/build.mjs']);
const {default:handler}=await import('../dist/server/index.js');
const DB={prepare(sql){return{bind(...a){return{first:async()=>sqlite.prepare(sql).get(...a)??null,run:async()=>({meta:sqlite.prepare(sql).run(...a)})}}}}};
// Preserve the existing SQLite gzip format. Fast native compression keeps
// local action acknowledgments out of the browser-style stream pipeline.
const localCodec={encode(raw){
 const fast=gzipSync(raw,{level:1}).toString('base64');
 return 'gz:'+(fast.length<1_599_997?fast:gzipSync(raw).toString('base64'));
},decode(base64){return gunzipSync(Buffer.from(base64,'base64')).toString('utf8');}};
const endpoint=new Set(['/','/api/realms','/api/campaign-source','/api/local-hub','/api/local-save-status','/api/local-transfer','/api/local-settings','/api/local-stage']);
const browserIdentity=cookie=>{
 const alias=cookie?.match(seatPattern);
 if(alias&&timingSafeEqual(Buffer.from(alias[2]),Buffer.from(mac(alias[1]))))return {id:alias[1]};
 const id=randomBytes(24).toString('hex');return {id,cookie:id+'.'+mac(id)};
};
let saving=false,checking=false,lastBackup=null;
const sync=()=>{
 if(saving||checking||!canSync(configuredBackup()))return false;
 saving=true;
 // Network and serialization run outside the input loop.
 execFile(process.execPath,['worker/local-host.mjs','--sync-now'],{timeout:9*60_000,maxBuffer:15_000},(_err,output)=>{
  saving=false;
  try{lastBackup=JSON.parse(output.trim());}catch{lastBackup={ok:false,message:'The GitHub backup did not finish. The local save is intact.'};}
 });
 return true;
};
setInterval(sync,10*60_000).unref();void sync();
createServer(async(req,res)=>{
 const no=(status,message)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({ok:false,error:message}));};
 try{
  const host=req.headers.host;
  if(!host||!(/^(?:localhost|127\.0\.0\.1|\[::1\]|[a-z0-9.-]+)(?::\d{1,5})?$/i).test(host))return no(400,'Invalid host.');
  const url=new URL(req.url,'http://'+host),path=url.pathname;
  if(url.host!==host.toLowerCase()||!hosts.has(url.hostname))return no(403,'Wrong game address.');
  if(!endpoint.has(path)&&!/^\/realms\/[a-z0-9-]+\.(?:mjs|css)$/.test(path))return no(404,'Not found.');
  if(req.method==='POST'&&(req.headers.origin!==url.origin||req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return no(403,'Open the game at this address before playing.');
  const {id,cookie}=browserIdentity(req.headers.cookie);
  // Identity headers from a player are never honored. The same browser/profile
  // at the same address keeps its authenticated local seat across restarts.
  const headers=new Headers({'oai-authenticated-user-id':'local:'+id});
  for(const k of ['content-type','origin','content-length'])if(req.headers[k])headers.set(k,req.headers[k]);
  const setup=['/api/local-save-status','/api/local-settings','/api/local-stage'].includes(path);
  if(setup&&(!['127.0.0.1','::ffff:127.0.0.1','::1'].includes(req.socket.remoteAddress)||!['localhost','127.0.0.1'].includes(url.hostname)||cookie))
   return no(403,'Open the host game on this PC to manage its settings.');
  const send=data=>{res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({ok:true,...data}));};
  const status=()=>{
   const config=configuredBackup(),configured=canSync(config);
   return {configured,repository:configured?config.ASHEN_SAVE_REPOSITORY:null,last:lastBackup,saving,checking};
  };
  if((path==='/api/local-save-status'||path==='/api/local-settings')&&req.method==='GET')return send(status());
  if(setup&&req.method!=='POST')return no(405,'Method not supported.');
  if(setup&&req.headers['content-type']!=='application/json')return no(415,'Open settings in the game.');
  const chunks=[];let length=0,limit=path==='/api/local-stage'?2_200_000:4096;
  if(Number(req.headers['content-length'])>limit)return no(413,'Request too large.');
  for await(const chunk of req){length+=chunk.length;if(length>limit){no(413,'Request too large.');return;}chunks.push(chunk);}
  if(path==='/api/local-settings'){
   const args=JSON.parse(Buffer.concat(chunks).toString());
   if(!args||!['connect','disconnect','sync'].includes(args.action))return no(400,'Choose a backup action.');
   if(saving||checking)return no(409,'Wait for the current backup or connection check to finish.');
   if(args.action==='sync')return sync()?send(status()):no(409,'Connect a private repository first.');
   if(args.action==='disconnect'){updateBackup({});lastBackup=null;return send(status());}
   let config;try{config=backupCredentials(args.repository,args.token);}catch(err){return no(400,err.message);}
   checking=true;
   try{
    if(!await checkBackupRepository(config))return no(400,'Could not verify a private repository. Check the link, token expiry and Contents access.');
    updateBackup(config);lastBackup=null;
   }finally{checking=false;}
   return send(status());
  }
  if(path==='/api/local-stage'){
   const args=JSON.parse(Buffer.concat(chunks).toString());
   if(typeof args?.file!=='string')return no(400,'Choose a signed transfer file.');
   try{return send(stageTransfer(args.file,args.fingerprint));}
   catch{return no(400,'Invalid transfer file or sender fingerprint. Check both with the sender.');}
  }
  if(path==='/api/local-transfer'&&req.method==='POST'){
   const args=JSON.parse(Buffer.concat(chunks).toString());
   if(!args||!['player','world'].includes(args.kind)||typeof args.key!=='string'||!(/^[a-f0-9]{32}$/).test(args.key))return no(400,'Choose a realm and export type.');
   const row=sqlite.prepare("SELECT state FROM rooms WHERE p2=? AND substr(id,1,1)='r'").get(args.key);
   const state=row&&unwrapLocalState(row.state);
   if(!state||state.party?.owner!=='local:'+id||state.localTransfer)return no(403,'Only the local realm owner can export it.');
   const result=makeTransfer(state.world,args.kind,transferKey(directory));
   res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','Content-Disposition':'attachment; filename="Ashen-'+args.kind+'.json"'});return res.end(JSON.stringify(result));
  }
  const result=await handler.fetch(new Request(url,{method:req.method,headers,body:length?Buffer.concat(chunks):undefined}),{DB,ASHEN_SELF_HOSTED:true,ASHEN_LOCAL_CODEC:localCodec});
  const render=path==='/'&&result.ok&&req.method==='GET';
  const out=Object.fromEntries(result.headers);
  if(cookie&&render)out['Set-Cookie']=seatCookie+'='+cookie+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000';
  if(render){out['Cache-Control']='no-store';out['Content-Security-Policy']="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";}
  res.writeHead(result.status,out);
  if(!render)return res.end(Buffer.from(await result.arrayBuffer()));
  const html=(await result.text()).replace('<html lang="en">','<html lang="en" data-edition="self-hosted" data-preview-storage="'+seatCookie+'">')
   .replace('Start cloud realm','Host a local realm').replace('Earlier cloud realms','Earlier hosted realms')
   .replace('Your own cloud resume code','Resume or staged transfer code')
   .replace('Daedalus runs the campaign as Dungeon Master, without an avatar. The radio keeps messages without blocking play.','Host on this PC, invite friends over a private network, and talk to NPCs using preset replies. No GPT login.')
   .replace('<a href="/expedition">Original island campaign</a>','<span>LOCAL HOST EDITION</span>').replace('id="radio">Radio','id="radio">Guide');
  res.end(html);
 }catch{no(500,'The local realm could not complete that request.');}
}).listen(port,lan?'0.0.0.0':'127.0.0.1',()=>{console.log('Ashen Realms ready at http://localhost:'+port);if(arg.includes('--open-browser')&&process.platform==='win32')execFile('rundll32.exe',['url.dll,FileProtocolHandler','http://localhost:'+port],()=>{});if(lan)for(const address of [...hosts].filter(x=>!['localhost','127.0.0.1'].includes(x)))console.log('Private-network address: http://'+address+':'+port);});
}
