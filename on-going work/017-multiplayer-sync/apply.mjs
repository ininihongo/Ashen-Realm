import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,renameSync,existsSync,copyFileSync,rmSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(process.argv[2]??'.'), update=dirname(fileURLToPath(import.meta.url));
const files=JSON.parse(readFileSync(join(update,'manifest.json'),'utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const backup=join(update,'Backup of 016');
const staged=[];
try{
 let running=false;
 try{
  const probe=await fetch('http://127.0.0.1:4182/',{signal:AbortSignal.timeout(1000)});
  running=probe.ok;
 }catch{}
 if(running)throw Error('The host is still running. Close the server console and run this update again.');
 for(const [path,expected,next] of files){
  const dest=join(root,path), old=readFileSync(dest), fresh=readFileSync(join(update,'payload',path));
  if(sha(fresh)!==next)throw Error('This update ZIP is damaged: '+path);
  if(sha(old)===next)continue;
  if(sha(old)!==expected)throw Error('This folder does not match Preview 016: '+path+'. No game files changed.');
  const saved=join(backup,path);
  if(existsSync(saved)&&sha(readFileSync(saved))!==expected)throw Error('Unexpected backup file: '+path+'. No game files changed.');
  staged.push({dest,old,fresh,saved,tmp:dest+'.preview017.tmp'});
 }
 if(!staged.length)console.log('Preview 017 is already installed. Your saves were not changed.');
 else{
  for(const x of staged){
   mkdirSync(dirname(x.saved),{recursive:true});
   if(!existsSync(x.saved))writeFileSync(x.saved,x.old,{flag:'wx'});
   writeFileSync(x.tmp,x.fresh,{flag:'wx'});
  }
  const done=[];
  try{for(const x of staged){renameSync(x.tmp,x.dest);done.push(x);}}
  catch(e){for(const x of done)copyFileSync(x.saved,x.dest);throw e;}
  finally{for(const x of staged)rmSync(x.tmp,{force:true});}
  console.log('Preview 017 installed. Your saves and invite settings were not changed.');
  console.log('Reopen Host Tools > Start Multiplayer Host.exe, then reload both browsers.');
 }
}catch(e){console.error(e.message);process.exitCode=1;}
