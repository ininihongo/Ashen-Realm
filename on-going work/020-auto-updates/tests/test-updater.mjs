import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,existsSync,cpSync,statSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {chooseRelease,verifyEnvelope,unpackRelease,CHANNEL} from '../source/host-launch.mjs';
const at=fileURLToPath(new URL('../',import.meta.url));
const root=mkdtempSync('/tmp/nan-host-update-');
const exe=process.execPath;
const existing=readFileSync(join(at,'feed','releases','20.json.gz'));
const current=JSON.parse(gunzipSync(existing));
const official=verifyEnvelope(readFileSync(join(at,'feed','latest.json')));
assert.equal(official.sequence,20);assert(unpackRelease(official,existing).has('public/realms/ui.mjs'));
const pair=generateKeyPairSync('ed25519'),key=pair.publicKey.export({type:'spki',format:'pem'});
function release(sequence,edit=()=>{},pk=pair.privateKey){
 const copy=structuredClone(current);copy.sequence=sequence;edit(copy.files);
 const zip=gzipSync(JSON.stringify(copy)),m={format:1,channel:CHANNEL,saveFormat:1,sequence,size:zip.length,sha256:createHash('sha256').update(zip).digest('hex')};
 const body=Buffer.from(JSON.stringify(m));
 const meta=Buffer.from(JSON.stringify({body:body.toString('base64url'),signature:sign(null,body,pk).toString('base64url')}));
 return {m,zip,meta};
}
function editText(files,file,fn){const row=files.find(r=>r[0]===file);row[1]=Buffer.from(fn(Buffer.from(row[1],'base64').toString())).toString('base64');}
let version=release(20),mode='healthy',calls=[];
const fixture=createServer((req,res)=>{
 calls.push(req.url);
 if(mode==='unavailable')return res.writeHead(503).end();
 const latest=req.url==='/latest.json';
 if(!latest&&!req.url.startsWith('/releases/'))return res.writeHead(404).end();
 const value=latest?version.meta:mode==='tampered'?Buffer.from(version.zip.map((v,i)=>i===20?v^1:v)):version.zip;
 res.end(value);
});
await new Promise(r=>fixture.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+fixture.address().port+'/';
const select=cfg=>chooseRelease({install:root,exe,origin,key,log(){},...cfg});
const seed=join(root,'host-seed','releases');mkdirSync(seed,{recursive:true});
writeFileSync(join(seed,'20.json.gz'),version.zip);writeFileSync(join(seed,'..','latest.json'),version.meta);
const data=join(root,'Host Tools','host-data');mkdirSync(data,{recursive:true});
const marker=join(data,'save-keep');writeFileSync(marker,'persistent session marker');
try{
 assert.equal((await select({network:false}))[0].m.sequence,20);
 assert.equal((await select())[0].m.sequence,20);
 assert.deepEqual(calls.splice(0),['/latest.json'],'unchanged version checks only the small manifest');
 version=release(21,files=>editText(files,'public/realms/ui.mjs',s=>s+'\n// client updated with server\n'));
 mode='tampered';assert.equal((await select())[0].m.sequence,20);
 assert.deepEqual(calls.splice(0),['/latest.json','/releases/21.json.gz']);
 mode='healthy';const update=await select();
 assert.deepEqual(update.map(v=>v.m.sequence),[21,20]);
 const nextPath=join(update[0].root,'app','public','realms','ui.mjs');
 assert.match(readFileSync(nextPath,'utf8'),/client updated with server/);
 mode='unavailable';assert.equal((await select())[0].m.sequence,21);
 mode='healthy';version=release(20);assert.equal((await select())[0].m.sequence,21,'no downgrade');
 version=release(22,()=>{},generateKeyPairSync('ed25519').privateKey);
 assert.equal((await select())[0].m.sequence,21,'untrusted key rejected');
 version=release(23,files=>files.push(['worker/../../Host Tools/host-data/save-keep',Buffer.from('bad').toString('base64')]));
 assert.equal((await select())[0].m.sequence,21,'unapproved package path rejected, even if metadata is signed');
 version=release(24,files=>editText(files,'worker/local-host.mjs',()=>'{invalid code for validation')); 
 assert.equal((await select())[0].m.sequence,21,'rejected before activation if startup check fails');
 assert.equal(readFileSync(marker,'utf8'),'persistent session marker');
 writeFileSync(nextPath,'broken installed file');
 mode='unavailable';assert.equal((await select())[0].m.sequence,20,'fall back if latest installed content is damaged');
 console.log('PASS: official signed seed, manifest-only check, whole-build update, tamper and signature rejection, path validation, startup checks, offline fallback, validated cache and save preservation.');
}finally{fixture.close();rmSync(root,{recursive:true,force:true});}
