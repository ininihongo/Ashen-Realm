import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
const sha=value=>createHash('sha256').update(value).digest('hex');
const catalogPattern=/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const dirPattern=/^[a-f0-9]{24}$/;
const maxCheckpointBytes=8_000_000;
let lastRun=null;
export const syncStatus=()=>lastRun;
export const canSync=env=>catalogPattern.test(env.ASHEN_SAVE_REPOSITORY??'')&&!!env.ASHEN_GITHUB_TOKEN;

// The only accepted destinations are GitHub repositories, never arbitrary URLs.
export function backupCredentials(repository,token){
 let name=typeof repository==='string'?repository.trim():'';
 name=name.replace(/^https:\/\/github\.com\//i,'').replace(/\/$/,'');
 token=typeof token==='string'?token.trim():'';
 if(!/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?\/[a-z0-9_.-]{1,100}$/i.test(name)||/\/(?:\.|\.\.)$/.test(name))
  throw Error('Enter a GitHub repository link or owner/repository.');
 if(!/^[a-z0-9_]{20,512}$/i.test(token))throw Error('Enter your GitHub access token.');
 return {ASHEN_SAVE_REPOSITORY:name,ASHEN_GITHUB_TOKEN:token};
}
export async function checkBackupRepository(env,fetcher=fetch){
 try{
  const response=await github(fetcher,'/repos/'+env.ASHEN_SAVE_REPOSITORY,env.ASHEN_GITHUB_TOKEN);
  if(!response.ok)throw Error();
  const repo=await response.json();
  return repo.private===true&&repo.permissions?.push!==false;
 }catch{return false;}
}
async function github(fetcher,path,token,options={}){
 return fetcher('https://api.github.com'+path,{...options,redirect:'error',signal:AbortSignal.timeout(12_000),
  headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28',...options.headers}});
}
export async function syncCampaignSaves(db,installation,env=process.env,fetcher=fetch){
 if(!canSync(env)){lastRun={ok:false,message:'GitHub saves have not been configured.'};return lastRun;}
 if(!dirPattern.test(installation))throw Error('Bad installation identifier');
 const repo='/repos/'+env.ASHEN_SAVE_REPOSITORY, token=env.ASHEN_GITHUB_TOKEN;
 let phase='check private repository';
 let written=0,unchanged=0,skipped=0;
 try{
  if(!await checkBackupRepository(env,fetcher))throw Error('Only a confirmed private GitHub repository is accepted.');
  const rows=db.prepare("SELECT id,revision,state FROM rooms WHERE substr(id,1,1)='r' ORDER BY updated DESC").all();
  phase='save campaign checkpoints';
  for(const row of rows){
   if(!/^r[a-f0-9]{32}$/.test(row.id))continue;
   const raw=row.state.startsWith('gz:')?gunzipSync(Buffer.from(row.state.slice(3),'base64'),{maxOutputLength:24_000_000}).toString():row.state;
   const {world:w,localTransfer}=JSON.parse(raw);if(!w||localTransfer)continue;
   // Only game state. Never publish resume keys, roles, IPs, joins, permission
   // credentials, or old free-input radio transcripts in an archive.
   const {director={},...data}=w;
   const {reports, ...campaign}=director;
   const snapshot={schema:1,realm:row.id,world:{...data,director:campaign}};
   const checksum=sha(JSON.stringify(snapshot));
   const content=Buffer.from(JSON.stringify({...snapshot,checksum})+'\n');
   // Leave its last good GitHub checkpoint in place and back up the other realms.
   if(content.length>maxCheckpointBytes){skipped++;continue;}
   const relative='/contents/campaign-saves/'+installation+'/'+row.id+'.json';
   const current=await github(fetcher,repo+relative,token,{headers:{Accept:'application/vnd.github.object+json'}});
   if(!current.ok&&current.status!==404)throw Error('Cannot read checkpoint metadata.');
   const file=current.ok?await current.json():null;
   if(file&&file.sha===createHash('sha1').update('blob '+content.length+'\0').update(content).digest('hex')){unchanged++;continue;}
   const response=await github(fetcher,repo+relative,token,{method:'PUT',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({message:'Checkpoint Ashen Realms campaign',content:content.toString('base64'),...(file?{sha:file.sha}:{})})});
   if(!response.ok)throw Error('GitHub did not accept the checkpoint.');
   written++;
  }
  const at=new Date().toISOString();
  if(skipped){
   return lastRun={ok:false,partial:written+unchanged>0,written,unchanged,skipped,at,
    message:'GitHub backup: '+written+' uploaded, '+unchanged+' unchanged, '+skipped+' skipped (over 8 MB). Previous checkpoints and local saves are intact.'};
  }
  return lastRun={ok:true,written,unchanged,skipped,at};
 }catch{
  return lastRun={ok:false,partial:written+unchanged>0,written,unchanged,skipped,at:new Date().toISOString(),
   message:phase==='check private repository'?'Confirm the repository is private and the local token can read and write its contents.':'Could not finish '+phase+' ('+written+' uploaded, '+unchanged+' unchanged, '+skipped+' skipped). Local game saves are intact.'};
 }
}
