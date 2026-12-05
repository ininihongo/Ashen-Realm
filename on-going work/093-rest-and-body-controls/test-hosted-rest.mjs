import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const hostRoot=resolve(process.argv[2]??'host');
const {unwrapLocalState}=await import(pathToFileURL(resolve(hostRoot,'worker/local-transfer.mjs')));
const temp=mkdtempSync(resolve('rest-host-')),lease=createServer(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>lease.listen(0,'127.0.0.1',r));const port=lease.address().port,url='http://127.0.0.1:'+port;
await new Promise(r=>lease.close(r));
const proc=spawn(process.execPath,['worker/local-host.mjs'],{cwd:hostRoot,env:{...process.env,ASHEN_DATA_DIR:temp,ASHEN_HOST_RELEASE:'094',ASHEN_PORT:String(port)},stdio:'inherit'});
let db;
async function call(body,cookie){
 return (await fetch(url+'/api/realms',{method:'POST',headers:{Origin:url,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)})).json();
}
const seat=async()=>{const r=await fetch(url);assert(r.ok);return r.headers.get('set-cookie').split(';')[0];};
const ok=v=>{assert(v.ok,v.error);assert(v.result?.ok,v.result?.message??JSON.stringify(v.result));return v;};
const denied=v=>{assert(v.ok,v.error);assert.equal(v.result?.ok,false);return v;};
const appearance={hair:'braid',head:'round',body:'athletic',height:180,gender:'female',skin:'bronze'};
try{
 for(let i=0;i<70;i++){try{if((await fetch(url)).ok)break;}catch{}await sleep(90);}

 const own=await seat(),friend=await seat();
 const start=await call({action:'create',appearance},own);assert(start.ok,start.error);
 const host=a=>call({...a,key:start.key},own);
 const {room,token}=ok(await host({action:'partyInvite',kind:'player'})).result;
 const guest=a=>call({...a,room},friend);
 const g=await guest({action:'partyJoin',token,name:'Alder',appearance});assert(g.ok,g.error);
 const {heroBed}=await import(pathToFileURL(resolve(hostRoot,'public/realms/sim.mjs')));
 db=new DatabaseSync(temp+'/worlds.sqlite');
 const read=()=>unwrapLocalState(db.prepare('SELECT state FROM rooms WHERE id=?').get(room).state);
 const edit=fn=>{const q=read();fn(q.world);db.prepare('UPDATE rooms SET revision=revision+1,state=? WHERE id=?').run(JSON.stringify(q),room);};
 edit(s=>{
  for(const k of ['nextEvent','nextCampSeed','nextWildSurvey','nextPioneers'])s.director[k]=1e6;
  s.foes={};s.people={};s.drops={};s.buildings={};
  delete s.waterBodyVolume;
  (s.voxelWater??={})['312,415']=19;
  const h=s.buildings.h={type:'house',familyCot:true,id:'h',flag:'f',x:8.5,y:5.5,radius:1.2,hp:100,owner:2,stock:{},queue:[],qualities:{},door:{hp:45,open:true}};
  s.buildings.f={id:'f',type:'flag',flag:'f',x:5.5,y:5.5,owner:2,hp:100,stock:{},queue:[],qualities:{}};
  const p=s.players[2];
  Object.assign(p,{x:h.x,y:h.y,inside:h.id,houseHeight:0,offline:false,pack:{},combat:null,houseRamp:null,goal:null});
  const bed=heroBed(s,p);assert(bed);Object.assign(p,{x:bed.x,y:bed.y});
  Object.assign(s.players[g.role],{x:h.x,y:h.y,inside:h.id,houseHeight:0,offline:false,pack:{},houseRamp:null});
  s.drops.body={id:'body',x:p.x,y:p.y,inside:h.id,houseHeight:0,unclaimed:true,pack:{hide:2},corpse:{name:'Ash wolf',wild:'wolf',shape:'wolf',meat:2,angle:0,fadesAt:1e7}};
 });
 ok(await host({action:'sleep',mode:'hour'}));
 assert.equal(read().world.waterBodyVolume,2);
 assert.equal(read().world.voxelWater['312,415'],38);
 const hero=()=>read().world.players[2],xy=()=>[hero().x,hero().y],origin=xy();
 assert(hero().rest);
 const motion=id=>({id,active:true,path:[[1,0,65,true],[0,1,60,'auto']]});
 for(let i=0;i<3;i++){
  const a=await host({action:'status',motion:motion('sleep-'+i)});
  assert(a.ok,a.error);
  assert(hero().rest);assert.deepEqual(xy(),origin);assert.equal(read().world.voxelWater['312,415'],38);
 }
 denied(await host({action:'move',x:origin[0]+1,y:origin[1]}));
 denied(await host({action:'attack'}));
 assert(hero().rest);
 ok(await host({action:'wake',motion:motion('wake-with-queued-movement')}));
 assert(!hero().rest);assert.deepEqual(xy(),origin,'wake must not replay movement from the bed');
 ok(await host({action:'carryCorpse',id:'body'}));
 const initial=hero();ok(await host({action:'attack',aim:[1,0]}));
 const end=hero(),view=await guest({action:'status'});
 assert(view.ok,view.error);
 assert.deepEqual([view.world.drops.body.x,view.world.drops.body.y,view.world.drops.body.inside,view.world.drops.body.houseHeight],[end.x,end.y,'h',0]);
 assert.equal(view.world.drops.body.carriedByRole,undefined);
 assert.deepEqual(view.world.drops.body.pack,{hide:2});assert.equal(view.world.drops.body.corpse.meat,2);
 assert(!end.bodyCarry);assert.equal(end.combat,initial.combat);
 console.log('PASS hosted co-op: real movement packets do not wake or move a resting hero; Wake discards queued bed movement; Attack drops one intact body on the same floor for both players.');
}finally{
 db?.close();const end=new Promise(r=>proc.once('exit',r));proc.kill('SIGINT');await Promise.race([end,sleep(2000)]);rmSync(temp,{recursive:true,force:true});
}
