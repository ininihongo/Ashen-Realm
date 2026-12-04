import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,renameSync,existsSync,rmSync,copyFileSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyEnvelope,unpackRelease} from './host-launch.mjs';

const place=resolve(process.argv[2]??'.'),source=dirname(fileURLToPath(import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const manifest=JSON.parse(readFileSync(join(source,'install.json')));
const paths=['worker/host-launch.mjs','host-seed/releases/20.json.gz','host-seed/latest.json','worker/local-host.mjs'];
const saved=join(source,'Original host program');
const staged=[];
try{
 if(!existsSync(join(place,'runtime','node.exe'))||!existsSync(join(place,'Host Tools','Start Multiplayer Host.exe')))
  throw Error('Extract this update into your New Age Nights host folder, the one with runtime and Host Tools.');
 const live=await fetch('http://127.0.0.1:4182/',{signal:AbortSignal.timeout(650)}).then(r=>r.ok,()=>false);
 if(live)throw Error('Close the server console before applying this update.');
 const loader=join(place,'worker','local-host.mjs'),oldLoader=readFileSync(loader);
 const prior=sha(oldLoader);
 const installed=prior===manifest.files['worker/local-host.mjs'];
 if(!installed&&!manifest.prior.includes(prior))throw Error('This update expects a dedicated host Preview 016, 017, 018, or 019.');
 const archive=readFileSync(join(source,'host-seed','releases','20.json.gz'));
 unpackRelease(verifyEnvelope(readFileSync(join(source,'host-seed','latest.json'))),archive);
 for(const name of paths){
  const from=name.startsWith('worker/')?name.slice(7):name;
  const dest=join(place,name),bytes=readFileSync(join(source,from));
  if(sha(bytes)!==manifest.files[name])throw Error('The installer package is incomplete or damaged.');
  const old=existsSync(dest)?readFileSync(dest):null;
  if(old?.equals(bytes))continue;
  if(old&&name!=='worker/local-host.mjs')throw Error('Existing updater file differs: '+name+'; no changes made.');
  if(old){
   mkdirSync(saved,{recursive:true});const backup=join(saved,prior.slice(0,12)+'-local-host.mjs');
   if(!existsSync(backup))writeFileSync(backup,old,{flag:'wx'});
   else if(!readFileSync(backup).equals(old))throw Error('The installer backup does not match. No changes made.');
  }
  staged.push({dest,old,bytes,tmp:dest+'.020.tmp'});
 }
 for(const q of staged){
  mkdirSync(dirname(q.dest),{recursive:true});writeFileSync(q.tmp,q.bytes,{flag:'wx'});q.written=true;
 }
 for(const q of staged){renameSync(q.tmp,q.dest);q.replaced=true;}
 console.log(staged.length?'Automatic updates installed. Saves and invite settings were not touched.':'Automatic updates were already installed.');
 console.log('Open Host Tools > Start Multiplayer Host.exe as usual.');
}catch(e){
 for(const q of staged.reverse())if(q.replaced){if(q.old)writeFileSync(q.dest,q.old);else rmSync(q.dest,{force:true});}
 console.error(e.message);process.exitCode=1;
}finally{for(const q of staged)if(q.written)rmSync(q.tmp,{force:true});}
