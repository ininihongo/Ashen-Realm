import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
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
 if(staged){
 const {state:raw}=db.prepare('SELECT state FROM rooms WHERE id=?').get(room);
 const g=JSON.parse(raw.startsWith('gz:')?gunzipSync(Buffer.from(raw.slice(3),'base64')).toString('utf8'):raw);
 const w=g.world;const origin=w.players[2];
 w.tileEarth??={};
 const known=Object.entries(w.known)[0]?.[1];
 const p=Object.values(w.people)[0],node=Object.values(w.nodes)[0];
 // Model a player who explored a long strip and nearby regions. Include
 // static resources and player terrain edits in remote chunks.
 const start=Math.floor(origin.x/16)+15,base=Math.floor(origin.y/16)+15;
 for(let i=0;i<extent;i++)for(let j=0;j<8;j++){
 const cx=i+start,cy=j+base,id=cx+','+cy;
 for(const hero of [w.players[2],w.players[joined.role]])hero.vision[id]=Array(16).fill(65535);
 if(known!==undefined)w.known[id]=known;
 for(let n=0;n<8;n++){
 const x=cx*16+n*2+.15,y=cy*16+n+.2;
 const id='perf-'+i+'-'+j+'-'+n;w.nodes[id]={...node,id,x,y,n:8,stock:8,max:8};
 w.tileEarth[Math.floor(x)+','+Math.floor(y)]=.1*((n%3)+1);
 if(n===0&&p&&j%2===0)w.people[id]={...p,id,x,y,name:'Remote '+id,home:null,flag:null,settled:false,goal:null,nav:null,rest:null};
 }
 }
 g.at=Date.now();g.seen[2]=g.at;g.seen[joined.role]=g.at;
 const payload=JSON.stringify(g);console.log('staged '+Buffer.byteLength(payload)+' raw bytes, '+Object.keys(w.nodes).length+' nodes, '+Object.keys(w.people).length+' people');
 assert.equal(db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE id=?').run('gz:'+gzipSync(payload,{level:1}).toString('base64'),room).changes,1);
 }
 db.close();
 let live=await Promise.all([owner({action:'status'}),visitor({action:'status'})]);console.log('first snapshots',live.map(v=>v.bytes));
 const sizes=live.map(r=>r.bytes),saves=live.map(r=>r.v.world),revisions=live.map(r=>r.v.revision);
 function merge(dst,{put,del}){for(const id of del)delete dst[id];Object.assign(dst,put);}
 function apply(reply,i){
  const v=reply.v;
  if(v.world){saves[i]=v.world;revisions[i]=v.revision;return;}
  assert.equal(v.from,revisions[i]);
  const {patch}=v,s=saves[i],p=s.players[v.role];
  for(const k of patch.unset??[])delete s[k];
  Object.assign(s,patch.set);
  for(const [k,c] of Object.entries(patch.maps))merge(s[k]??={},c);
  merge(p,patch.hero);merge(p.vision,patch.vision);
  if(patch.peers)merge(s.players,patch.peers);
  revisions[i]=v.revision;
 }
 if(verify){
  assert(staged&&count>=16,'Test an explored multiplayer world for at least 16 rounds');
  for(let i=0;i<2;i++){
   assert(sizes[i]>575_000,'fixture must stress the previous seat-cache cap');
   assert(/realm;dur=/.test(live[i].server));
  }
 }

 const rows=[];
 for(let i=0;i<count;i++){
  const send=(fn,ix)=>fn({action:'status',revision:live[ix].v.revision,...((i%4===0||ix===0)?{motion:{id:'bench-'+ix+'-'+i,active:false,path:[]}}:{})});
  live=await Promise.all([send(owner,0),send(visitor,1)]);
  if(verify)live.forEach(apply);
  rows.push(...live);
  await pause(50);
 }
 const pct=(f,p)=>rows.map(f).sort((a,b)=>a-b)[Math.floor((rows.length-1)*p)];
 const stats=f=>[.5,.95,1].map(p=>pct(f,p).toFixed(1));
 const timing=(r,name)=>Number((r.server??'').match(new RegExp('(?:^|, ?)' + name + ';dur=([0-9.]+)'))?.[1]??0);
 if(verify){
  assert(rows.every(r=>!r.snapshot),'warm seats must continue to receive deltas even after the world exceeds the old budget');
  assert(rows.every(r=>r.bytes<.1*Math.min(...sizes)),'delta unexpectedly approached full-state size');
  for(let i=0;i<2;i++){
   const fn=i?visitor:owner;
   // Empty Talk does not write or advance time. It puts the old seat
   // cursor and a forced fresh view on exactly the same server revision.
   const latest=await fn({action:'realmSay',text:'',revision:revisions[i]});
   apply(latest,i);
   const references=await fn({action:'realmSay',text:'',revision:-1});
   assert(references.snapshot,'stale cursor must fall back to a full exact view');
   assert.equal(references.v.world.nodes['perf-1-2-3'].id,'perf-1-2-3','distant resource remains in the authoritative snapshot');
   assert.equal(saves[i].tileEarth[Object.keys(references.v.world.tileEarth)[0]],references.v.world.tileEarth[Object.keys(references.v.world.tileEarth)[0]],'distant terrain edits survive deltas');
   assert.equal(references.v.revision,revisions[i]);
   assert.deepEqual(saves[i],references.v.world,'replayed delta stream equals a full view at the same revision');
  }
 }
 console.log(JSON.stringify({extent,samples:rows.length,snapshots:rows.filter(r=>r.snapshot).length,ms:stats(r=>r.ms),arrived:stats(r=>r.arrived),bytes:stats(r=>r.bytes),...Object.fromEntries(['realm','load','frame','save','sim','json'].map(name=>[name,stats(r=>timing(r,name))]))}));
}finally{
 const ended=new Promise(r=>child.once('exit',r));child.kill('SIGINT');await Promise.race([ended,pause(2400)]);rmSync(state,{recursive:true,force:true});
}
