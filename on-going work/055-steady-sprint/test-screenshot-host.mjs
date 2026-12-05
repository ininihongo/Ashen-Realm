import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync} from 'node:fs';
import {createServer} from 'node:net';
import {join,resolve} from 'node:path';
import {mkdtempSync} from 'node:fs';
import {crc32,deflateSync} from 'node:zlib';

const base=mkdtempSync('/tmp/nan-shot-'),tools=join(base,'Host Tools'),app=join(tools,'host-updates','release-55','app');
const src=resolve(process.argv[2]??'.');mkdirSync(app,{recursive:true});
for(const name of ['campaign','drizzle','package.json','public','worker'])cpSync(join(src,name),join(app,name),{recursive:true});
const state=join(base,'test-save-data'),folder=join(tools,'Screenshots');
const sock=createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));
const port=sock.address().port,url='http://127.0.0.1:'+port;await new Promise(r=>sock.close(r));
const child=spawn(process.execPath,['worker/local-host.mjs'],{cwd:app,env:{...process.env,ASHEN_PORT:String(port),ASHEN_DATA_DIR:state},stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const createChunk=(type,data)=>{const len=Buffer.alloc(4),crc=Buffer.alloc(4),body=Buffer.concat([Buffer.from(type),data]);len.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(body));return Buffer.concat([len,body,crc]);};
const pngHeader=Buffer.alloc(13);pngHeader.writeUInt32BE(1,0);pngHeader.writeUInt32BE(1,4);pngHeader[8]=8;pngHeader[9]=2;
const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),createChunk('IHDR',pngHeader),createChunk('IDAT',deflateSync(Buffer.from([0,23,34,98]))),createChunk('IEND',Buffer.alloc(0))]);
const pngPost=(cookie,key,body=png,headers={})=>fetch(url+'/api/local-screenshot',{method:'POST',headers:{Origin:url,Cookie:cookie,'Content-Type':'image/png','X-Nan-Realm-Key':key,...headers},body});
try{
 let initial;
 for(let i=0;i<100&&!initial;i++){try{const r=await fetch(url);if(r.ok)initial=r;}catch{}if(!initial)await delay(65);}
 assert(initial,'host started');
 const owner=initial.headers.get('set-cookie').split(';')[0];
 const other=(await fetch(url)).headers.get('set-cookie').split(';')[0];
 const req=await fetch(url+'/api/realms',{method:'POST',headers:{Origin:url,Cookie:owner,'Content-Type':'application/json'},body:'{"action":"create"}'});
 const realm=await req.json();assert(realm.ok,realm.error);const key=realm.key;
 assert(!existsSync(folder),'no screenshot before pressing/POST');
 assert.equal((await pngPost(other,key)).status,403,'another browser may not write');
 assert.equal((await pngPost(owner,key,png,{Origin:'https://other.example'})).status,403,'cross-origin request refused');
 assert.equal((await pngPost(owner,key,png,{'Sec-Fetch-Site':'cross-site'})).status,403);
 assert.equal((await pngPost(owner,'x'.repeat(32))).status,403);
 assert.equal((await pngPost(owner,key,png,{'Content-Type':'application/octet-stream'})).status,415);
 const wrong=Buffer.from(png);wrong[wrong.length-1]^=1;
 assert.equal((await pngPost(owner,key,wrong)).status,400,'invalid PNG refused');
 assert(!existsSync(folder),'invalid requests never create a folder');
 await delay(700);
 const accept=await pngPost(owner,key);const result=await accept.json();assert.equal(accept.status,200,result.error);
 assert.match(result.name,/^New-Age-Nights-[0-9TZ-]+-[a-f0-9]{8}\.png$/);
 assert.deepEqual(readdirSync(folder),[result.name]);assert.deepEqual(readFileSync(join(folder,result.name)),png);
 assert.equal((await pngPost(owner,key)).status,429,'rapid second write refused');
 assert(!existsSync(join(state,'Screenshots')),'custom saves directory does not change destination');
 await delay(700);
 const next=await pngPost(owner,key);assert.equal(next.status,200);assert.notEqual((await next.json()).name,result.name);assert.equal(readdirSync(folder).length,2);
 assert((await(await fetch(url+'/realms/screenshot.mjs')).text()).includes('createScreenshotControl'),'served asset matches release');
 console.log('PASS: authenticated host owner save beside the EXE; exact PNG, no idle write, unique filenames, and blocked guest/cross-origin/invalid/rate-limited writes.');
}finally{
 if(child.exitCode===null){const exited=once(child,'exit');child.kill();await Promise.race([exited,delay(2500)]);}
 rmSync(base,{recursive:true,force:true});
}
