import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=f=>import(pathToFileURL(resolve(process.argv[2],f+'.mjs')));
const {createRealm,advanceRealm,enableDirector,enableRetribution,applyRealm,isNight}=await load('sim');
const {chunkAt,cellKey,setRealmOptions}=await load('world');
function setup(){
 const s=createRealm(6159,6),d=enableDirector(s,{combat:true});
 s.localDialogue=true;enableRetribution(s);
 for(const key of ['nextEvent','nextPioneers','nextWildSurvey','nextCampSeed','nextStrategy'])d[key]=1e6;
 assert(setRealmOptions(s,{visitorRate:0,worldEvents:0,hazards:0,hunger:0,thirst:0}).ok);
 const p=s.players[2];
 const add=(id,type,flag,x,y,options={})=>s.buildings[id]={id,type,flag,owner:2,x,y,radius:type==='flag'?.35:.95,hp:100,stock:{},qualities:{},queue:[],...options};
 const f=add('f','flag','f',6.5,4.5),h=add('tent1','tent','f',9.5,4.5);
 const reserved=add('reserved','tent','f',7,3,{reservedHome:2});
 const store=add('store','store','f',4.5,7,{stock:{food:60,water:60}});
 const other=add('foreign','flag','foreign',96,96,{generated:true});
 const old=add('oldBed','tent','foreign',98,96,{generated:true});
 d.towns[f.id]={id:f.id,flag:f.id,x:f.x,y:f.y,name:'Westwatch',roster:[],structures:[f.id,h.id],kind:'settlement',faction:'hero:2',leader:p.id};
 d.towns.foreign={id:'foreign',flag:other.id,name:'Old Town',roster:[],structures:[other.id,old.id],generated:true};
 const claim=(a,f)=>s.claims[cellKey(...chunkAt(a.x,a.y))]=f.id;
 claim(f,f);claim(other,other);
 const shift=(n,x,y)=>{n.x=x;n.y=y;p.x=x-.55;p.y=y;};
 function companion(id,x=6.5,y=5.5){
  const n=s.people[id]={id,name:id,x,y,flag:other.id,town:other.id,home:old.id,job:null,settled:true,mode:'resident',party:2,
   hp:100,maxHp:100,food:100,water:100,stamina:100,mana:100,pack:{shortsword:1,gold:2},quality:{},buffs:{},
   inside:null,bed:false,mealUntil:1e5,nextHit:0,task:null};
  d.towns.foreign.roster.push(n.id);shift(n,x,y);return n;
 }
 for(let y=-8;y<25;y++)for(let x=-8;x<25;x++)s.nodes[cellKey(x,y)]={kind:'clear'};
 return {s,d,p,f,h,reserved,store,other,old,companion,shift,add,claim};
}
const release=(s,n)=>applyRealm(s,2,{action:'party',id:n.id});
{
 const {s,d,f,h,old,companion,shift}=setup(),a=companion('One');
 const pos=[a.x,a.y],pack={...a.pack};
 const r=release(s,a);assert(r.ok,r.message);assert.match(r.message,/Westwatch.*bed/);
 assert.equal(a.party,null);assert.equal(a.flag,f.id);assert.equal(a.home,h.id);assert.equal(a.job,null);
 assert.deepEqual([a.x,a.y],pos,'dismissal is not a teleport');
 assert.deepEqual(a.pack,pack);assert(!d.towns.foreign.roster.includes(a.id));assert.deepEqual(d.towns[f.id].roster,[a.id]);
 const b=companion('Two',6.6,5.6);
 assert.match(release(s,b).message,/free bed/);
 assert.equal(b.home,null,'never take an occupied or player-reserved bed');assert.equal(b.job,null);
 advanceRealm(s,2,[]);assert.equal(b.job,null,'no silent assignment despite open workplace');assert.equal(b.flag,f.id);
 shift(b,b.x,b.y);
 const job=applyRealm(s,2,{action:'dialogue',choice:'job',job:'store',id:b.id});
 assert(job.ok,job.message);assert.equal(b.job,'store','housed and homeless settlers may both be assigned');
 assert(applyRealm(s,2,{action:'endSpeak',id:b.id}).ok);
 const live=JSON.parse(JSON.stringify(s));
 delete live.people.One.talking;
 live.people.One.hp=0; // a deceased resident no longer occupies the bed.
 live.people.Two.homeSearch=0;
 advanceRealm(live,.2,[]);
 assert.equal(live.people.Two.home,h.id,'finds a freed bed after reload');
 assert.equal(live.people.Two.job,'store');assert(!Object.values(live.people).some(n=>n.home===old.id&&n.id==='Two'));
}
{
 const {s,p,f,h,companion,shift,claim}=setup(),n=companion('Far',72,70);
 assert(release(s,n).ok);assert.equal(n.flag,'foreign','dismissal in the wilderness retains prior residence');
 n.party=2;shift(n,17,5);assert(release(s,n).ok);assert.equal(n.flag,f.id,'nearby completed buildings count even outside owned chunks');
 assert.equal(n.home,h.id);
 n.party=2;shift(n,17,5);claim(n,s.buildings.foreign);assert(release(s,n).ok);
 assert.equal(n.flag,f.id,'no transfer into a foreign claim');
 const challenger=companion('Bound',17.2,5);
 assert.equal(challenger.party,2);assert(release(s,challenger).ok);assert.equal(challenger.flag,'foreign','foreign land cannot poach a new citizen into nearby player territory');
 const a=companion('Protected',6.5,5.5);a.party=3;
 assert(!release(s,a).ok);assert.equal(a.party,3,'another player cannot dismiss someone else’s companion');
}
{
 const {s,p,h,companion}=setup(),a=companion('Night Watch');
 assert(release(s,a).ok);assert.equal(a.home,h.id);
 s.time=145;assert(isNight(s));
 p.x=2;p.y=4;
 for(let i=0;i<90&&!a.bed;i++)advanceRealm(s,.2,[]);
 assert.equal(a.inside,h.id,'walked through their new doorway at night');
 assert.equal(a.bed,true,'actually rests in the claimed dwelling');
}
console.log('PASS companion settlement: proximity and ownership, identity and supplies retained, bed capacity/reservation, unemployment, job assignment and re-housing after reload');
if(process.argv.includes('--hosted')){
 const {spawn}=await import('node:child_process');
 const {mkdtempSync,rmSync}=await import('node:fs');
 const {join}=await import('node:path');
 const {createServer}=await import('node:net');
 const {DatabaseSync}=await import('node:sqlite');
 const {gzipSync,gunzipSync}=await import('node:zlib');
 const {reveal}=await load('sim');
 const state=mkdtempSync('/tmp/nan-citizen-'),listener=createServer(),pause=ms=>new Promise(r=>setTimeout(r,ms));
 await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port,url='http://127.0.0.1:'+port;
 await new Promise(r=>listener.close(r));
 const child=spawn(process.execPath,['worker/local-host.mjs'],{env:{...process.env,ASHEN_DATA_DIR:state,ASHEN_PORT:String(port)},stdio:'ignore'});
 const ended=new Promise(r=>child.once('exit',r));
 async function request(body,cookie){
  const r=await fetch(url+'/api/realms',{method:'POST',headers:{Origin:url,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert(r.ok);const v=await r.json();assert(v.ok,v.error);return v;
 }
 const seat=async()=>(await fetch(url)).headers.get('set-cookie').split(';')[0];
 try{
  for(let i=0;i<90;i++){try{if((await fetch(url)).ok)break;}catch{}await pause(70);}
  const a=await seat(),b=await seat(),realm=await request({action:'create'},a);
  const owner=q=>request({...q,key:realm.key},a);
  const invite=await owner({action:'partyInvite',kind:'player'});assert(invite.result.ok);
  const {room,token}=invite.result,guest=q=>request({...q,room},b);
  const joined=await guest({action:'partyJoin',token,name:'Witness'});assert(joined.result.ok);
  const db=new DatabaseSync(join(state,'worlds.sqlite'));
  try{
   const {state:raw}=db.prepare('SELECT state FROM rooms WHERE id=?').get(room);
   const g=JSON.parse(raw.startsWith('gz:')?gunzipSync(Buffer.from(raw.slice(3),'base64')).toString('utf8'):raw);
   const {s,d,companion}=setup(),n=companion('Recorded');
   Object.assign(g.world,{buildings:s.buildings,claims:s.claims,nodes:s.nodes,people:s.people,options:s.options});
   g.world.director.towns=d.towns;
   Object.assign(g.world.players[2],{x:n.x-.55,y:n.y,inside:null});
   Object.assign(g.world.players[joined.role],{x:n.x+.65,y:n.y,inside:null});
   reveal(g.world,g.world.players[joined.role],8);
   g.at=Date.now();g.seen[2]=g.at;g.seen[joined.role]=g.at;
   assert.equal(db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE id=?').run('gz:'+gzipSync(JSON.stringify(g),{level:1}).toString('base64'),room).changes,1);
  }finally{db.close();}
  const denied=await guest({action:'party',id:'Recorded'});assert(!denied.result.ok);
  const released=await owner({action:'party',id:'Recorded'});assert(released.result.ok,released.result.message);assert.match(released.result.message,/Westwatch/);
  for(const read of [owner,guest]){
   const status=await read({action:'status'});
   const n=status.world.people.Recorded;
   assert(n,'settler visible to both nearby seats');
   assert.equal(n.party,null);assert.equal(n.flag,'f');assert.equal(n.home,'tent1');assert.equal(n.job,null);assert.equal(n.partySettler,true);
  }
  console.log('PASS hosted companion dismissal: only the party owner can release; both nearby seats receive the settled NPC and assigned bed.');
 }finally{child.kill('SIGINT');await Promise.race([ended,pause(1500)]);rmSync(state,{recursive:true,force:true});}
}
