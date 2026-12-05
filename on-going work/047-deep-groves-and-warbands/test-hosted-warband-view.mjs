import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {createServer} from 'node:net';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {gzipSync,gunzipSync} from 'node:zlib';

const dir=mkdtempSync('/tmp/nan-047-host-'),listener=createServer(),pause=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port,url='http://127.0.0.1:'+port;
await new Promise(r=>listener.close(r));
const child=spawn(process.execPath,['worker/local-host.mjs','--direct'],{env:{...process.env,ASHEN_PORT:String(port),ASHEN_DATA_DIR:dir},stdio:'ignore'});
const post=(cookie,a)=>fetch(url+'/api/realms',{method:'POST',headers:{Origin:url,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(a)}).then(r=>r.json());
const seat=async()=> (await fetch(url)).headers.get('set-cookie').split(';')[0];
try{
 for(let i=0;i<100;i++){try{if((await fetch(url)).ok)break;}catch{}await pause(60);}
 const owner=await seat(),guest=await seat(),first=await post(owner,{action:'create'});
 assert(first.ok);assert.equal(first.world.resourceRich,1);
 const invite=await post(owner,{action:'partyInvite',key:first.key,kind:'player'}),{room,token}=invite.result;
 const joined=await post(guest,{action:'partyJoin',room,token,name:'Warband observer'});assert(joined.result.ok);
 const db=new DatabaseSync(join(dir,'worlds.sqlite'));
 try{
  const raw=db.prepare('SELECT state FROM rooms WHERE id=?').get(room).state;
  const g=JSON.parse(raw.startsWith('gz:')?gunzipSync(Buffer.from(raw.slice(3),'base64')).toString('utf8'):raw),w=g.world;
  const p=w.players[2],other=w.players[joined.role];
  const {explored}=await import(pathToFileURL(join(process.cwd(),'public','realms','sim.mjs')));
  let visible;
  for(let i=-5;!visible&&i<=5;i++)for(let j=-5;!visible&&j<=5;j++){
   const x=p.x+i,y=p.y+j;if(explored(p,x,y)&&explored(other,x,y))visible={x,y};
  }
  assert(visible,'joined heroes share nearby vision');
  const t=w.time,loc={...visible,tx:visible.x,ty:visible.y,t,inside:null};
  w.fx=[{...loc,k:'rally',contact:'orc',impactId:1},
   {...loc,x:10000,y:10000,tx:10000,ty:10000,k:'rally',contact:'goblin',impactId:2}];
  w.impactSerial=2;g.at=Date.now();g.seen[2]=g.at;g.seen[joined.role]=g.at;
  w.foes.cryFixture={...visible,id:'cryFixture',x0:visible.x,y0:visible.y,warKind:'Orc',creature:'Orc warrior',tier:1,hp:64,maxHp:64,
   food:100,water:100,nextBattleCry:t+12,nextBandJoin:t+12,battleRally:{target:p.id,fromX:p.x,fromY:p.y,x:p.x,y:p.y,until:t+6}};
  assert.equal(db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE id=?').run('gz:'+gzipSync(JSON.stringify(g),{level:1}).toString('base64'),room).changes,1);
 }finally{db.close();}
 for(const v of [await post(owner,{action:'status',key:first.key}),await post(guest,{action:'status',room})]){
  assert(v.ok);assert(v.world.fx.some(f=>f.k==='rally'&&f.impactId===1));
  assert(!v.world.fx.some(f=>f.k==='rally'&&f.impactId===2),'unseen call locations are not sent');
  const foe=v.world.foes.cryFixture;assert(foe);
  for(const k of ['battleRally','nextBattleCry','nextBandJoin'])assert(!Object.hasOwn(foe,k));
  assert.equal(v.world.resourceRich,1);
 }
 console.log('PASS: both real hosted seats receive visible rally cues and common resource generation without receiving unseen calls or private AI state.');
}finally{
 const e=new Promise(r=>child.once('exit',r));child.kill('SIGINT');await Promise.race([e,pause(1500)]);rmSync(dir,{recursive:true,force:true});
}
