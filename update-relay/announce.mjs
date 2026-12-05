import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {verifyEnvelope} from '../on-going work/host-release-v2/host-launch.mjs';
import {normalizePatchAnnouncement} from './relay.mjs';

const root=new URL('../',import.meta.url);
const pages='https://ininihongo.github.io/New-Age-Nights--Death-of-Retribution/';
const feedPath='on-going work/host-release-v2/feed/latest.json';
const publicFeed='https://raw.githubusercontent.com/ininihongo/New-Age-Nights--Death-of-Retribution/refs/heads/browser-preview/on-going%20work/host-release-v2/feed/latest.json';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const cleanOrigin = value => {
 const url=new URL(value);
 if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('PATCH_RELAY_URL must be an HTTPS origin with no path, query or credentials.');
 return url.origin;
};

export async function announcePatch({
 notesBytes,configBytes,shellBytes,signedBytes,sequence,notesSequence=sequence,relayUrl,token,
 network=fetch,pause=wait,maxChecks=24,
}){
 const origin=cleanOrigin(relayUrl);
 if(!/^[a-f0-9]{64}$/i.test(token??'')) throw Error('PATCH_RELAY_TOKEN must be 64 hexadecimal characters.');
 const config=JSON.parse(configBytes.toString('utf8'));
 if(typeof config.url!=='string'||cleanOrigin(config.url)!==origin) throw Error('PATCH_RELAY_URL must match the URL in docs/patch-stream.json.');
 const note=normalizePatchAnnouncement(JSON.parse(notesBytes.toString('utf8')));
 if(!Number.isSafeInteger(notesSequence)||notesSequence<1||notesSequence>sequence||!note||note.version!==notesSequence||verifyEnvelope(signedBytes).sequence!==sequence)throw Error('Patch notes or signed build do not match the pinned release numbers.');
 const artifacts=[
  [pages+'patch-history.json',notesBytes],
  [pages+'patch-stream.json',configBytes],
  [pages+'sw.js',shellBytes],
  [publicFeed,signedBytes],
 ];
 if(!Number.isInteger(maxChecks)||maxChecks<1)throw Error('Invalid readiness check limit.');
 let ready=false;
 for(let attempt=0;attempt<maxChecks;attempt++){
  ready=(await Promise.all(artifacts.map(async ([url,expected])=>{
   try{
    const response=await network(url,{cache:'no-store',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(5000),redirect:'error'});
    return response.ok&&Buffer.from(await response.arrayBuffer()).equals(expected);
   }catch{return false;}
  }))).every(Boolean);
  if(ready)break;
  if(attempt+1<maxChecks)await pause(6000);
 }
 if(!ready)throw Error('No live alert sent: the exact browser cache, release notes, relay config and signed feed are not all public yet.');

 const response=await network(origin+'/publish',{
  method:'POST',redirect:'error',
  headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
  signal:AbortSignal.timeout(10_000),body:JSON.stringify(note),
 });
 if(!response.ok)throw Error('The relay rejected the release notification (HTTP '+response.status+').');
 const result=await response.json();
 if(!result?.ok||!Number.isSafeInteger(result.version)||result.version<notesSequence)throw Error('The relay did not acknowledge this release.');
 return {version:result.version,accepted:result.accepted===true};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
  const [notesBytes,configBytes,shellBytes,signedBytes,release]=await Promise.all([
   'docs/patch-history.json','docs/patch-stream.json','docs/sw.js',feedPath,'on-going work/host-release-v2/release.json',
  ].map(path=>readFile(new URL(path,root))));
  const {sequence,notesSequence,quiet}=JSON.parse(release.toString());
  if(quiet===true){
   if(verifyEnvelope(signedBytes).sequence!==sequence)throw Error('Quiet release does not match the signed host build.');
   console.log('This release has no public patch announcement.');
   process.exit(0);
  }
  const result=await announcePatch({
   notesBytes,configBytes,shellBytes,signedBytes,sequence,notesSequence,
   relayUrl:process.env.PATCH_RELAY_URL,token:process.env.PATCH_RELAY_TOKEN,
  });
  console.log(result.accepted?'Live patch alert published.':'The relay already has this or a newer patch.');
 }catch(error){
  // Do not print errors from fetch or other external responses that could quote configured credentials.
  if(error instanceof TypeError||error instanceof SyntaxError)console.error('Could not announce this patch. Verify the relay URL, token and release artifacts.');
  else console.error(error.message);
  process.exitCode=1;
 }
}
