import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const app=resolve(process.argv[2]??'host'),load=f=>import(pathToFileURL(resolve(app,f)));
const {unwrapLocalState}=await load('worker/local-transfer.mjs');
const temp=mkdtempSync('/tmp/nan-crown-'),lease=createServer(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>lease.listen(0,'127.0.0.1',r));const port=lease.address().port,url='http://127.0.0.1:'+port;
await new Promise(r=>lease.close(r));
const child=spawn(process.execPath,['worker/local-host.mjs'],{cwd:app,env:{...process.env,ASHEN_DATA_DIR:temp,ASHEN_HOST_RELEASE:'081',ASHEN_PORT:String(port)},stdio:'inherit'});
let db;
const action=async(body,cookie)=>await(await fetch(url+'/api/realms',{method:'POST',headers:{Origin:url,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)})).json();
async function seat(){const r=await fetch(url);assert(r.ok);return r.headers.get('set-cookie').split(';')[0];}
const fixtureNpc=(id,flag,x,y,data={})=>({id,name:id,flag,x,y,settled:true,hp:95,mana:35,home:null,job:null,unit:null,bed:false,pack:{},mealUntil:1e8,...data});
try{
 for(let i=0;i<120;i++){try{if((await fetch(url)).ok)break;}catch{}await sleep(100);}
 const ho=await seat(),gu=await seat(),start=await action({action:'create'},ho);assert(start.ok,start.error);
 assert.equal(start.world.royalRealms,1);
 const owner=a=>action({...a,key:start.key},ho);
 const inv=await owner({action:'partyInvite',kind:'player'});assert(inv.ok,inv.error);
 const room=inv.result.room,guest=a=>action({...a,room},gu);
 const joined=await guest({action:'partyJoin',token:inv.result.token,name:'Great Witness'});assert(joined.ok,joined.error);
 const oldDb=db=new DatabaseSync(temp+'/worlds.sqlite');
 const row=oldDb.prepare('SELECT state FROM rooms WHERE id=?').get(room),game=unwrapLocalState(row.state),s=game.world;
 delete s.royalRealms;delete s.crowns; // Existing realm predating 081.
 s.people={};s.buildings={};s.foes={};s.construction={};s.formations={};s.director.events={};s.director.towns={};s.director.lastSurvey=1e8;s.director.nextPioneers=1e8;s.director.nextEvent=1e8;s.director.nextWildSurvey=1e8;s.director.nextRoyalSeat=0;s.director.nextRoyalCommission=0;
 const f=s.buildings.flag={id:'flag',type:'flag',flag:'flag',owner:0,generated:true,hp:100,maxHp:100,radius:.25,x:2.5,y:2.5,nextVisitor:1e8};
 const box=s.buildings.depot={id:'depot',type:'store',flag:f.id,generated:true,x:4.5,y:2.8,radius:.75,hp:100,stock:{food:24,water:20,wood:11,fiber:8}};
 const king=s.people.king=fixtureNpc('king','flag',2,4,{town:'crownSeat',leader:true}),a=s.people.captain=fixtureNpc('captain','flag',3.7,5,{town:'crownSeat',unit:{kind:'melee',stage:'ready'},weapon:'quarterstaff',civicRank:{version:1,xp:765,baseHp:100}});
 s.people.soldier=fixtureNpc('soldier','flag',4.8,5,{town:'crownSeat',unit:{kind:'melee',stage:'ready'},weapon:'quarterstaff'});
 s.people.heir=fixtureNpc('heir','flag',4,4,{town:'crownSeat',parents:['king'],child:true,ageOrigin:-4,bornDay:0});
 s.people.weaver=fixtureNpc('weaver','flag',4.2,4,{town:'crownSeat'});
 s.director.towns.crownSeat={id:'crownSeat',name:'The Seat',generated:true,kind:'town',flag:f.id,leader:king.id,faction:'Silver Test',x:f.x,y:f.y,kind:'town',stage:'established',streetPlan:2,structures:[box.id],roster:Object.keys(s.people)};
 const unknown=s.buildings.secret={...f,id:'secret',flag:'secret',x:500,y:500};
 s.people.hidden=fixtureNpc('hidden','secret',500,500,{town:'hidden',leader:true});
 s.director.towns.hidden={id:'hidden',name:'Uncharted',generated:true,kind:'village',flag:unknown.id,leader:'hidden',faction:'Hidden Test',x:500,y:500,streetPlan:2,structures:[],roster:['hidden']};
 for(const p of Object.values(s.players)){p.vision={'0,0':Array(16).fill(65535)};p.x=7.5;p.y=7.5;}
 const write=()=>oldDb.prepare('UPDATE rooms SET revision=revision+1,updated=?,state=? WHERE id=?').run(Date.now(),JSON.stringify(game),room);
 write();
 let pair;
 for(let i=0;i<18;i++){
  pair=[await owner({action:'status'}),await guest({action:'status'})];
  if(pair.every(p=>p.world?.people?.captain?.militaryRank==='captain'&&p.world?.crowns?.['Silver Test']?.king==='king'&&Object.values(p.world?.director?.royalRegiments??{}).some(r=>r.captain==='captain')))break;
  await sleep(420);
 }
 for(const p of pair){
  assert(p.ok,p.error);assert.equal(p.world.royalRealms,1);assert.equal(p.world.people.captain.civicRank.xp,765);
  assert.equal(p.world.people.captain.militaryRank,'captain');assert.equal(p.world.people.weaver.civicRank.level,1);
  assert.equal(p.world.crowns['Silver Test'].king,'king');assert(!p.world.crowns['Hidden Test']);
  assert(Object.values(p.world.director.royalRegiments).some(r=>r.flag===f.id&&r.captain==='captain'));
 }
 const living=unwrapLocalState(db.prepare('SELECT state FROM rooms WHERE id=?').get(room).state);assert.equal(living.world.crowns['Silver Test'].king,'king');
 living.world.people.king.hp=0;
 oldDb.prepare('UPDATE rooms SET revision=revision+1,updated=?,state=? WHERE id=?').run(Date.now(),JSON.stringify(living),room);
 for(let i=0;i<15;i++){
  pair=[await owner({action:'status'}),await guest({action:'status'})];
  if(pair.every(p=>p.world?.crowns?.['Silver Test']?.king==='heir'))break;
  await sleep(420);
 }
 for(const p of pair){assert(p.ok,p.error);assert.equal(p.world.crowns['Silver Test'].king,'heir');assert.equal(p.world.people.heir.royalTitle,'King');}
 console.log('PASS actual host: both seats see resident levels, earned Captain, NPC commission and heir succession; unexplored crowns are not disclosed.');
}finally{
 db?.close();const ended=new Promise(r=>child.once('exit',r));child.kill('SIGINT');await Promise.race([ended,sleep(1000)]);rmSync(temp,{recursive:true,force:true});
}
