import {createHash,sign} from 'node:crypto';
import {readdirSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
import {CHANNEL,verifyEnvelope,unpackRelease} from './host-launch.mjs';
const [root,out,rawSeq,keyfile]=process.argv.slice(2),sequence=Number(rawSeq);
if(!root||!out||!Number.isSafeInteger(sequence)||sequence<20||!keyfile)throw Error('Usage: node pack-release.mjs <tested app folder> <feed folder> <sequence> <publisher private key path>');
const files=[];
const add=(base,dir)=>{
 for(const entry of readdirSync(join(base,dir),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en'))){
  const relative=dir+'/'+entry.name;
  if(entry.isDirectory())add(base,relative);
  else if(entry.isFile())files.push([relative,readFileSync(join(base,relative)).toString('base64')]);
  else throw Error('Unexpected link or special file: '+relative);
 }
};
for(const dir of ['public','worker','drizzle','campaign'])add(resolve(root),dir);
files.unshift(['package.json',Buffer.from('{"type":"module"}\n').toString('base64')]);
const zip=gzipSync(Buffer.from(JSON.stringify({sequence,files})),{level:9});
const manifest={format:1,channel:CHANNEL,sequence,saveFormat:1,size:zip.length,sha256:createHash('sha256').update(zip).digest('hex')};
const body=Buffer.from(JSON.stringify(manifest));
const envelope=Buffer.from(JSON.stringify({body:body.toString('base64url'),signature:sign(null,body,readFileSync(keyfile)).toString('base64url')})+'\n');
unpackRelease(verifyEnvelope(envelope),zip);
mkdirSync(join(out,'releases'),{recursive:true});
writeFileSync(join(out,'releases',sequence+'.json.gz'),zip);
writeFileSync(join(out,'latest.json'),envelope);
console.log(JSON.stringify(manifest));
