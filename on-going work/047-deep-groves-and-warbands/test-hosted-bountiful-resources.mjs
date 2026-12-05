import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {gzipSync,gunzipSync} from 'node:zlib';
const verify=process.argv.includes('--verify'),cwd=resolve(process.argv[2]??'.'),extent=Number(process.argv[3]??60),count=Number(process.argv[4]??36),staged=extent>0;
const state=mkdtempSync('/tmp/nan-prof-'),listener=createServer(),pause=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port,url='http://127.0.0.1:'+port;
await new Promise(r=>listener.close(r));
const child=spawn(process.execPath,['worker/local-host.mjs'],{cwd,env:{...process.env,ASHEN_DATA_DIR:state,ASHEN_PORT:String(port)},stdio:'inherit'});
async function request(body,cookie){
 const start=performance.now();
 const r=await fetch(url+'/api/realms',{method:'POST',headers:{Origin:url,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert(r.ok);const arrived=performance.now();const raw=await r.text(),v=JSON.parse(raw);assert(v.ok,v.error);
 return {v,ms:performance.now()-start,arrived:arrived-start,bytes:Buffer.byteLength(raw),server:r.headers.get('server-timing'),snapshot:!!v.world};
}
async function browserSeat(){
 const r=await fetch(url+'/');assert(r.ok);
 return r.headers.get('set-cookie').split(';')[0];
}
try{
 for(let i=0;i<90;i++){try{if((await fetch(url)).ok)break;}catch{}await pause(70);}
 const host=await browserSeat(),guest=await browserSeat();
 const {v:realm}=await request({action:'create'},host);
 const owner=a=>request({...a,key:realm.key},host);
 const {v:invite}=await owner({action:'partyInvite',kind:'player'});assert(invite.result.ok,invite.result.message);
 const {room,token}=invite.result;const visitor=a=>request({...a,room},guest);
 const {v:joined}=await visitor({action:'partyJoin',token,name:'Second Seat'});assert(joined.result.ok);
 const db=new DatabaseSync(join(state,'worlds.sqlite'));
 const {state:raw}=db.prepare('SELECT state FROM rooms WHERE id=?').get(room);
 const g=JSON.parse(raw.startsWith('gz:')?gunzipSync(Buffer.from(raw.slice(3),'base64')).toString('utf8'):raw);
 delete g.world.resourceRich;delete g.world.resourceRichSince;
 g.world.nodes['4,1']={kind:'stone',deposit:'crystal',cap:3,amount:1};
 g.world.nodes['4,2']={kind:'clear',ready:0};
 g.at=Date.now();g.seen[2]=g.at;g.seen[joined.role]=g.at;
 assert.equal(db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE id=?').run('gz:'+gzipSync(JSON.stringify(g),{level:1}).toString('base64'),room).changes,1);
 db.close();
 const {resourceNodeAt}=await import(pathToFileURL(join(cwd,'public/realms/world.mjs')));
 assert.equal(realm.world.resourceRich,1,'normal create enables the expansion');
 const states=[];
 for(const f of [owner,visitor,owner]){
  const reply=await f({action:'status'});
  assert.equal(reply.v.world?.resourceRich,1);
  const stock=resourceNodeAt(reply.v.world,4,1,{raw:true});
  assert(stock.cap>=6);
  assert.equal(stock.amount,1);
  assert.equal(resourceNodeAt(reply.v.world,4,2,{raw:true}),null);
  states.push(stock);
 }
 assert.deepEqual(states[0],states[1]);assert.deepEqual(states[1],states[2]);
 console.log('PASS: real host and guest retain the migrated node balance, new capacity, and previously cleared tile without a second upgrade.');
}finally{
 const exit=new Promise(r=>child.once('exit',r));
 child.kill('SIGINT');await exit;rmSync(state,{recursive:true,force:true});
}
