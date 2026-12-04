import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {gunzipSync} from 'node:zlib';
const dir=mkdtempSync('/tmp/nan-warchronicle-'),srv=createServer(),wait=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const port=srv.address().port,url='http://127.0.0.1:'+port;
await new Promise(r=>srv.close(r));
const proc=spawn(process.execPath,['worker/local-host.mjs','--direct'],{env:{...process.env,ASHEN_DATA_DIR:dir,ASHEN_PORT:String(port)},stdio:'ignore'});
async function send(cookie,body){
 const r=await fetch(url+'/api/realms',{method:'POST',headers:{Origin:url,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert(r.ok,String(r.status));return r.json();
}
async function seat(){
 const r=await fetch(url);assert(r.ok);return r.headers.get('set-cookie').split(';')[0];
}
try{
 for(let k=0;k<60;k++){try{if((await fetch(url)).ok)break;}catch{}await wait(80);}
 const owner=await seat(),guest=await seat();
 const realm=await send(owner,{action:'create'});assert(realm.ok);
 const run=a=>send(owner,{...a,key:realm.key});
 const invite=await run({action:'partyInvite',kind:'player'});assert(invite.result.ok);
 const {room,token}=invite.result, visit=a=>send(guest,{...a,room});
 assert((await visit({action:'partyJoin',token,name:'Ledger tester'})).result.ok);
 const db=new DatabaseSync(join(dir,'worlds.sqlite'));
 const {state:raw}=db.prepare('SELECT state FROM rooms WHERE id=?').get(room);
 const g=JSON.parse(raw.startsWith('gz:')?gunzipSync(Buffer.from(raw.slice(3),'base64')).toString('utf8'):raw);
 const d=g.world.director;
 const towns={a:{id:'a',name:'Bramble hold',x:1,y:1,generated:true},b:{id:'b',name:'Hidden hold',x:400,y:400,generated:true},c:{id:'c',x:450,y:455,generated:true},e:{id:'e',x:550,y:550,generated:true}};
 for(const t of Object.values(towns))Object.assign(t,{kind:'warcamp',warKind:'Orc',roster:[],stage:'cleared'});
 Object.assign(d.towns,towns);
 d.orcPacts={joint:{leaders:['a','b'],state:'campaign',goal:2,captures:['private-target'],factions:['a','b'],challenge:{rally:{x:1,y:2}}},
  unseen:{leaders:['c','e'],state:'feud',goal:1,captures:[],factions:['c','e']}};
 d.nextEvolution=1e8;d.nextCampLabor=1e8;
 db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE id=?').run(JSON.stringify(g),room);
 db.close();
 const a=await run({action:'status'}),b=await visit({action:'status'});
 for(const out of [a,b]){
  const q=out.world.director.orcPacts;
  assert.deepEqual(q,{joint:{leaders:['a','b'],state:'campaign',goal:2,captured:1}});
 }
 console.log('PASS: host and guest chronicle views show known campaign progress, not undiscovered feuds, rally points or captured IDs.');
}finally{
 const end=new Promise(r=>proc.once('exit',r));proc.kill('SIGINT');await Promise.race([end,wait(1500)]);rmSync(dir,{recursive:true,force:true});
}
