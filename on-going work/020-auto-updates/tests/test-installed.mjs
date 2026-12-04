import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,cpSync,mkdirSync,existsSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
const dir=mkdtempSync(join(tmpdir(),'nan-host020-boot-')),listener=createServer();
await new Promise(r=>listener.listen(0,'127.0.0.1',r));
const port=listener.address().port,url='http://127.0.0.1:'+port;await new Promise(r=>listener.close(r));
const base=fileURLToPath(new URL('../',import.meta.url));
mkdirSync(join(dir,'worker'));
for(const name of ['local-host.mjs','host-launch.mjs'])cpSync(join(base,'source',name),join(dir,'worker',name));
cpSync(join(base,'feed'),join(dir,'host-seed'),{recursive:true});
const shim=join(dir,'offline-shim.mjs');
writeFileSync(shim,"const real=globalThis.fetch;globalThis.fetch=(u,...a)=>String(u).startsWith('https://raw.githubusercontent.com/')?Promise.reject(Error('offline test')):real(u,...a);\n");
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let child,lines='';
delete process.env.ASHEN_DATA_DIR;
async function start(){
 lines='';
 child=spawn(process.execPath,['--import',shim,'worker/local-host.mjs','--direct'],{cwd:dir,env:{...process.env,ASHEN_PORT:String(port)},stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',d=>lines+=d);child.stderr.on('data',d=>lines+=d);
 for(let i=0;i<100;i++){
  try{const r=await fetch(url);if(r.ok)return r;}catch{}
  if(child.exitCode!==null)throw Error(lines);await pause(70);
 }
 throw Error(lines);
}
async function stop(){
 if(!child||child.exitCode!==null)return;
 const done=new Promise(resolve=>child.once('exit',resolve));child.kill('SIGINT');await done;
}
try{
 const page=await start();assert.match(await page.text(),/PREVIEW 020/);assert.match(lines,/Update not applied.*offline test/);
 const cookie=page.headers.get('set-cookie')?.split(';')[0];assert(cookie);
 const script=await fetch(url+'/realms/ui.mjs?host=020');assert(script.ok);
 assert.match(script.headers.get('cache-control'),/no-store/);
 assert.match((await fetch(url+'/realms/world.mjs')).headers.get('cache-control'),/no-store/);
 const doCall=async body=>fetch(url+'/api/realms',{method:'POST',headers:{origin:url,cookie,'Content-Type':'application/json'},body:JSON.stringify(body)}).then(r=>r.json());
 const realm=await doCall({action:'create'});assert(realm.ok,realm.error);
 const before=readFileSync(join(dir,'Host Tools','host-data','installation.key'));
 assert(existsSync(join(dir,'Host Tools','host-data','worlds.sqlite')));
 assert(existsSync(join(dir,'Host Tools','host-updates','release-20','app','worker','local-host.mjs')));
 await stop();await start();
 assert(before.equals(readFileSync(join(dir,'Host Tools','host-data','installation.key'))));
 const restored=await doCall({action:'status',key:realm.key});
 assert(restored.ok,restored.error);
 console.log('PASS: shipped bootstrap starts an offline host, serves current uncached browser files, and reopens the same hosted realm after restart.');
}finally{await stop();rmSync(dir,{recursive:true,force:true});}
