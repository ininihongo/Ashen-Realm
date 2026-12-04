import {createHash,verify,createPublicKey} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,existsSync,lstatSync,renameSync,rmSync,readdirSync,realpathSync} from 'node:fs';
import {resolve,join,dirname,sep} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {spawn} from 'node:child_process';

export const FEED='https://raw.githubusercontent.com/ininihongo/New-Age-Nights--Death-of-Retribution/refs/heads/browser-preview/on-going%20work/host-release-v2/feed/';
const LEGACY_PUBLIC_KEY=`-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEA9qlmZDVgZ1dwgGRMLo1LviDkTXkGld+UZks0xPQ8zbQ=
-----END PUBLIC KEY-----`;
export const PUBLIC_KEY=`-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEA8OJzUXkfXJAGhwLQ9S01NKSsLajKJtwTTuBDvL8Y5Kw=
-----END PUBLIC KEY-----`;
export const CHANNEL='new-age-nights/windows-x64/host-preview-v1';
export const MAX_ZIP=6*1024*1024,MAX_PAYLOAD=20*1024*1024,MAX_FILES=500;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=(path,limit)=>{if(lstatSync(path).size>limit)throw Error('Release file is too large.');return readFileSync(path);};
const shortError=e=>String(e?.message??e).slice(0,220).replace(/[\r\n\x00-\x1f]/g,' ');
const permitted=/^(?:package\.json|(?:public|worker|drizzle|campaign)\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:mjs|css|html|sql|json|md))$/;
const must=['package.json','worker/local-host.mjs','worker/build.mjs','public/realms/index.html','public/realms/ui.mjs','drizzle/0000_live.sql'];

export function verifyEnvelope(bytes,key=PUBLIC_KEY){
 const e=JSON.parse(bytes);
 if(!e||typeof e.body!=='string'||!/^[A-Za-z0-9_-]+$/.test(e.body)||typeof e.signature!=='string'||!/^[A-Za-z0-9_-]{86}$/.test(e.signature))
  throw Error('Invalid release signature format.');
 const body=Buffer.from(e.body,'base64url');
 if(!verify(null,body,createPublicKey(key),Buffer.from(e.signature,'base64url')))throw Error('The update is not signed by the New Age Nights publisher.');
 const m=JSON.parse(body);
 if(m.channel!==CHANNEL||!Number.isSafeInteger(m.sequence)||m.sequence<20||m.sequence>999999||
    typeof m.sha256!=='string'||!/^[0-9a-f]{64}$/.test(m.sha256)||!Number.isSafeInteger(m.size)||m.size<10||m.size>MAX_ZIP||
    m.format!==1||m.saveFormat!==1)
  throw Error('This release is incompatible with the installed launcher.');
 return m;
}
export function unpackRelease(m,zip){
 if(m.size!==zip.length||hash(zip)!==m.sha256)throw Error('The release download did not match its signed checksum.');
 const pack=JSON.parse(gunzipSync(zip,{maxOutputLength:MAX_PAYLOAD}));
 if(pack?.sequence!==m.sequence||!Array.isArray(pack.files)||pack.files.length>MAX_FILES)
  throw Error('Invalid package contents.');
 const files=new Map(),seen=new Set();
 for(const row of pack.files){
  if(!Array.isArray(row)||row.length!==2)throw Error('Invalid package file.');
  const [name,b64]=row,normalized=typeof name==='string'?name.toLowerCase():'';
  if(typeof name!=='string'||name.length>160||!permitted.test(name)||seen.has(normalized)||
     name.split('/').some(p=>/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p))||
     typeof b64!=='string'||! /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(b64))
   throw Error('Unexpected release file path or content.');
  files.set(name,Buffer.from(b64,'base64'));seen.add(normalized);
 }
 if(must.some(name=>!files.has(name)))throw Error('The update is missing required game files.');
 return files;
}
const blobName=seq=>'releases/'+seq+'.json.gz';
const entry=v=>join(v.root,'app','worker','local-host.mjs');
const flavor=v=>String(v.m.sequence).padStart(3,'0');
// Keep the originally signed releases only as local fallback after migration.
// A network release must always validate against the new pinned key.
function verifyInstalled(envelope,key){
 try{return verifyEnvelope(envelope,key);}catch(err){
  const legacy=verifyEnvelope(envelope,LEGACY_PUBLIC_KEY);
  if(legacy.sequence>26)throw err;
  return legacy;
 }
}
function loadSlot(root,key){
 const envelope=read(join(root,'signed.json'),8192),m=verifyInstalled(envelope,key);
 const payload=read(join(root,'release.json.gz'),MAX_ZIP),files=unpackRelease(m,payload);
 const app=join(root,'app'),real=realpathSync(app);
 for(const [path,bytes] of files){
  const there=join(app,path),stat=lstatSync(there),actual=realpathSync(there);
  if(!actual.startsWith(real+sep)||!stat.isFile()||stat.size!==bytes.length||!bytes.equals(readFileSync(there)))throw Error('An installed game file was changed or is incomplete.');
 }
 return {m,root};
}
function spawnWait(cmd,args,opts,ms){
 return new Promise((done,reject)=>{
  const cp=spawn(cmd,args,opts);
  const alarm=setTimeout(()=>{cp.kill();},ms);
  cp.once('error',e=>{clearTimeout(alarm);reject(e);});
  cp.once('exit',code=>{clearTimeout(alarm);code===0?done():reject(Error('The new server did not pass its startup check.'));});
 });
}
async function stage(base,envelope,m,zip,key,exe,validate){
 const dest=join(base,'release-'+m.sequence);
 if(existsSync(dest))try{return loadSlot(dest,key);}catch{rmSync(dest,{recursive:true,force:true});}
 const files=unpackRelease(m,zip),temp=join(base,'stage-'+process.pid);
 mkdirSync(temp,{recursive:false});const ctx={m,root:temp};
 try{
  const app=join(temp,'app');
  for(const [path,bytes] of files){
   const file=join(app,path);mkdirSync(dirname(file),{recursive:true});
   writeFileSync(file,bytes,{flag:'wx'});
  }
  writeFileSync(join(temp,'signed.json'),envelope,{flag:'wx'});
  writeFileSync(join(temp,'release.json.gz'),zip,{flag:'wx'});
  await validate(exe,entry(ctx),app);
  renameSync(temp,dest);return {m,root:dest};
 }finally{if(existsSync(temp))rmSync(temp,{recursive:true,force:true});}
}
async function fetchBytes(origin,path,limit,signal,fetcher){
 const url=new URL(path,origin);
 const r=await fetcher(url,{cache:'no-store',redirect:'error',signal,headers:{Accept:'application/octet-stream','Cache-Control':'no-cache'}});
 if(!r.ok||!r.body)throw Error('GitHub update file is unavailable (HTTP '+r.status+').');
 const declared=r.headers.get('Content-Length');
 if(declared&&Number(declared)>limit)throw Error('The update file is too large.');
 let n=0;const out=[];
 const reader=r.body.getReader();
 try{
  for(;;){const q=await reader.read();if(q.done)break;
   n+=q.value.byteLength;if(n>limit)throw Error('The update file is too large.');
   out.push(Buffer.from(q.value));
  }
 }finally{await reader.cancel().catch(()=>{});}
 return Buffer.concat(out,n);
}
const validateDefault=(exe,server,cwd)=>spawnWait(exe,[server,'--validate-release'],{cwd,stdio:['ignore','ignore','inherit'],windowsHide:true},12000);
export async function chooseRelease({install,exe=process.execPath,origin=FEED,key=PUBLIC_KEY,fetcher=fetch,log=console.log,
                                   validate=validateDefault,network=true,budget=7500}){
 const base=join(install,'Host Tools','host-updates');
 const seed=join(install,'host-seed');
 mkdirSync(base,{recursive:true});
 const skipped=seq=>existsSync(join(base,'failed-'+seq));
 const all=[];
 for(const name of readdirSync(base).filter(n=>/^release-\d{2,6}$/.test(n)).sort()){
  try{const q=loadSlot(join(base,name),key);if(name==='release-'+q.m.sequence)all.push(q);}
  catch{log('Ignoring a damaged cached release.');}
 }
 const have=new Set(all.map(q=>q.m.sequence));
 try{
  const env=read(join(seed,'latest.json'),8192),m=verifyInstalled(env,key);
  if(!have.has(m.sequence)&&!skipped(m.sequence)){
   const q=await stage(base,env,m,read(join(seed,blobName(m.sequence)),MAX_ZIP),key,exe,validate);
   all.push(q);have.add(m.sequence);
  }
 }catch(err){log('Bundled update could not be prepared: '+shortError(err));}
 const highest=Math.max(0,...have);
 if(network){
  log('Checking GitHub for a newer signed host and game build…');
  try{
   const signal=AbortSignal.timeout(budget);
   const envelope=await fetchBytes(origin,'latest.json',8192,signal,fetcher);
   const m=verifyEnvelope(envelope,key);
   if(m.sequence<27)throw Error('The new feed starts at Preview 027.');
   if(m.sequence>highest&&!skipped(m.sequence)){
    const zip=await fetchBytes(origin,blobName(m.sequence),m.size,signal,fetcher);
    all.push(await stage(base,envelope,m,zip,key,exe,validate));
    log('Installed host and browser game Preview '+String(m.sequence).padStart(3,'0')+'.');
   }else if(m.sequence>highest)log('A build that failed to start was skipped. Waiting for a newer one.');
   else log('No newer signed update.');
  }catch(e){log('Update not applied. Using the last verified local build. '+shortError(e));}
 }
 return all.filter(q=>!skipped(q.m.sequence)).sort((a,b)=>b.m.sequence-a.m.sequence);
}
function takeLock(base){
 mkdirSync(base,{recursive:true});const lock=join(base,'launch.lock');
 const claim=()=>{
  mkdirSync(lock);writeFileSync(join(lock,'pid'),String(process.pid),{flag:'wx'});
  return ()=>rmSync(lock,{recursive:true,force:true});
 };
 try{return claim();}catch(e){if(e.code!=='EEXIST')throw e;}
 let pid=0;try{pid=Number(readFileSync(join(lock,'pid'),'utf8'));}catch{}
 if(Number.isInteger(pid)&&pid>0){
  try{process.kill(pid,0);}catch(e){if(e.code==='ESRCH'){rmSync(lock,{recursive:true,force:true});return claim();}}
 }else if(Date.now()-lstatSync(lock).mtimeMs>60000){
  rmSync(lock,{recursive:true,force:true});return claim();
 }
 throw Error('The host or another update check is already running. Close its console before launching again.');
}
function startSlot(v,install,exe,args){
 return new Promise((finish,reject)=>{
  const app=join(v.root,'app');
  const env={...process.env,ASHEN_HOST_RELEASE:flavor(v),ASHEN_DATA_DIR:resolve(process.env.ASHEN_DATA_DIR??join(install,'Host Tools','host-data')),
   ASHEN_HTTPS_BIN:resolve(process.env.ASHEN_HTTPS_BIN??join(install,'runtime',process.platform==='win32'?'caddy.exe':'caddy'))};
  const flags=process.platform==='win32'?['--use-system-ca']:[];
  const controls=[...args];
  if(controls[0]==='--stage-transfer'&&controls[1])controls[1]=resolve(controls[1]);
  const cp=spawn(exe,[...flags,entry(v),...controls],{cwd:app,env,stdio:['inherit','inherit','inherit','ipc']});
  let ready=false,cancelled=false,portInUse=false;
  const alarm=setTimeout(()=>{if(!ready)cp.kill();},18000);
  const stop=()=>{cancelled=true;if(!cp.killed)cp.kill();};
  for(const sig of ['SIGTERM','SIGINT'])process.once(sig,stop);
  const clean=()=>{clearTimeout(alarm);for(const sig of ['SIGTERM','SIGINT'])process.removeListener(sig,stop);};
  cp.on('message',msg=>{if(msg?.ready&&msg.release===flavor(v)){ready=true;clearTimeout(alarm);}
   if(msg?.failure==='port-in-use')portInUse=true;});
  cp.once('error',e=>{clean();reject(e);});
  cp.once('exit',(code,signal)=>{clean();finish({ready,cancelled,portInUse,code:code??(signal?0:1)});});
 });
}
export async function runHost(install,args,exe=process.execPath){
 const base=join(install,'Host Tools','host-updates'),releaseLock=takeLock(base);
 try{
  const releases=await chooseRelease({install,exe});
  if(!releases.length)throw Error('No verified local build is available. Re-extract the official portable host package.');
  // Keep the active build and its immediate fallback; successful updates do
  // not leave a separate permanent copy of the entire game every launch.
  for(const old of releases.slice(2))rmSync(old.root,{recursive:true,force:true});
  for(const v of releases.slice(0,2)){
   console.log('Starting verified Preview '+flavor(v)+'…');
   const result=await startSlot(v,install,exe,args);
   if(result.ready||result.cancelled||args.includes('--sync-now')||['--fingerprint','--stage-transfer'].includes(args[0]))return result.code;
   if(result.portInUse)throw Error('The host port is already in use. Close the other host console and try again.');
   // A failure before the listening event never serves a mixed-version UI.
   // Do not permanently quarantine the only clean local install.
   if(releases.length>1&&v===releases[0]){
    writeFileSync(join(base,'failed-'+v.m.sequence),'The server exited before announcing readiness.\n');
    rmSync(v.root,{recursive:true,force:true});
    console.log('The new build did not start. Trying the previous verified build.');
   }
  }
  throw Error('The host did not start. Check the console above for details, including whether the port is already in use.');
 }finally{releaseLock();}
}
