import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {gzipSync,gunzipSync} from 'node:zlib';
const dir=mkdtempSync(join(process.cwd(),'special-host-')),bind=createServer(),pause=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>bind.listen(0,'127.0.0.1',r));
const port=bind.address().port,url='http://127.0.0.1:'+port;
await new Promise(r=>bind.close(r));
const child=spawn(process.execPath,['worker/local-host.mjs'],{env:{...process.env,ASHEN_DATA_DIR:dir,ASHEN_PORT:String(port)},stdio:'ignore'});
const done=new Promise(r=>child.once('exit',r));
async function api(body,cookie){
 const r=await fetch(url+'/api/realms',{method:'POST',headers:{Origin:url,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert(r.ok,(await r.clone().text()));const v=await r.json();assert(v.ok,v.error);return v;
}
const cookie=async()=>(await fetch(url)).headers.get('set-cookie').split(';')[0];
try{
 for(let i=0;i<80;i++){try{if((await fetch(url)).ok)break;}catch{}await pause(65);}
 for(const m of ['special-tree','special-panel']){
  const r=await fetch(url+'/realms/'+m+'.mjs');assert(r.ok);
 }
 const a=await cookie(),b=await cookie(),realm=await api({action:'create'},a);
 const host=q=>api({...q,key:realm.key},a),{result:invite}=await host({action:'partyInvite',kind:'player'}),room=invite.room;
 const guest=q=>api({...q,room},b);
 const joined=await guest({action:'partyJoin',token:invite.token,name:'Special witness'});
 assert(joined.result.ok);
 const db=new DatabaseSync(join(dir,'worlds.sqlite'));
 try{
  const {state}=db.prepare('SELECT state FROM rooms WHERE id=?').get(room);
  const g=JSON.parse(state.startsWith('gz:')?gunzipSync(Buffer.from(state.slice(3),'base64')).toString('utf8'):state);
  Object.assign(g.world.players[2].stats,{endurance:19});g.world.players[2].points=1;
  const w=g.world.players[joined.role];w.x=g.world.players[2].x+.5;w.y=g.world.players[2].y;
  g.at=Date.now();g.seen[2]=g.at;g.seen[joined.role]=g.at;
  db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE id=?').run('gz:'+gzipSync(JSON.stringify(g),{level:1}).toString('base64'),room);
 }finally{db.close();}
 const learn=id=>host({action:'specialLearn',id});
 assert(!(await learn('endurance-12')).result.ok);
 for(const id of ['endurance-1','endurance-4','endurance-7'])assert((await learn(id)).result.ok);
 assert(!(await learn('endurance-12')).result.ok);
 assert((await host({action:'stat',stat:'endurance'})).result.ok);
 assert((await learn('endurance-12')).result.ok);
 assert((await host({action:'specialSlot',id:'endurance-12',slot:1})).result.ok);
 assert(!(await guest({action:'specialMove',id:'endurance-12',role:2})).result.ok);
 assert((await host({action:'specialMove',id:'endurance-12'})).result.ok);
 assert(!(await host({action:'specialMove',id:'endurance-12'})).result.ok);
 const h=(await host({action:'status'})).world.players[2],g=(await guest({action:'status'})).world.players;
 assert.equal(h.stats.endurance,20);assert.equal(h.specialSlots[1],'endurance-12');assert(h.buffs.treeMarch>0);
 assert(!g[joined.role].specialPicks?.length);assert(!g[2]?.specialPicks);
 const {makeTransfer,checkTransfer,transferKey,fingerprint}=await import(pathToFileURL(join(process.cwd(),'worker/local-transfer.mjs')));
 const k=transferKey(dir),payload=makeTransfer({players:{2:h}},'player',k);
 const profile=checkTransfer(JSON.stringify(payload),fingerprint(k)).data.players[2];
 assert.deepEqual(profile.specialPicks,h.specialPicks);
 assert.deepEqual(profile.specialSlots,h.specialSlots);
 assert.equal(profile.cooldowns,undefined);

 console.log('PASS hosted SPECIAL: two seats, separate progress, authoritative learn/equip/activate, cooldown and module serving.');
}finally{child.kill('SIGINT');await Promise.race([done,pause(1500)]);rmSync(dir,{recursive:true,force:true});}
