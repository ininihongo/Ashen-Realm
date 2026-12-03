import assert from 'node:assert/strict';
import {rememberMarchBearing,marchHeading,marchBanner,marchPosition,marchBanners,marchPace,drawMarchPennant} from './public/realms/march.mjs';

const exact=(n,k)=>assert(Math.abs(n-k)<.00001,`${n} != ${k}`);
const mk=(id,role)=>({id,role,hp:100,x:4,y:9,aimX:0,aimY:-1});
const king=mk('p2',2),guest=mk('p3',3);
const squad={id:'f1',order:'follow',role:2,members:['s1','s2','s3','s4','s5','s6','s7'],followOffset:{x:0,y:3}};
const flank={...squad,id:'f2',followOffset:{x:4.2,y:6.9}};
const second={...squad,id:'f3',role:3,members:['s8']};
const world={time:14,players:{2:king,3:guest},people:Object.fromEntries([...squad.members,'s8'].map(id=>[id,{hp:100}])),formations:{squad,flank,second}};

assert.deepEqual(marchHeading(king),{x:1,y:0},'no movement uses a neutral bearing, not aim');
assert(rememberMarchBearing(king,0,8));
const south=marchBanner(king);
exact(south.x,4);exact(south.y,10.45);
king.aimX=1;king.aimY=0;king.face=1;
assert(!rememberMarchBearing(king,0,0));
assert.deepEqual(marchBanner(king),south,'aiming and stopping never rotate the pennant');
const first=marchPosition(squad,'s3',king);
exact(first.x,4);exact(first.y,6.95);
assert(marchPosition(squad,'s4',king).x>first.x);
const back1=marchPosition(squad,'s6',king),back2=marchPosition(squad,'s7',king);
exact((back1.x+back2.x)/2,4);exact(back1.y,6.22);
assert(marchPosition(flank,'s3',king).y<first.y-3);
assert.equal(marchPosition(squad,'stranger',king),null);

const before=marchPosition(squad,'s3',king);king.y+=2;
const after=marchPosition(squad,'s3',king);
exact(after.y-before.y,2);exact(after.x,before.x);
assert(rememberMarchBearing(king,-3,0));
exact(marchBanner(king).x,2.55);exact(marchPosition(squad,'s3',king).x,6.05);

assert(rememberMarchBearing(guest,1,1));
const marks=marchBanners(world);
assert.deepEqual(marks.map(a=>a.role),[2,3]);
const drawn=marchBanners(world,new Map([['p2',{x:12,y:11,marchX:0,marchY:1}]]))[0];
exact(drawn.x,12);exact(drawn.y,12.45);
assert.equal(king.x,4,'rendering does not mutate authoritative player');
guest.ghost=true;
assert.deepEqual(marchBanners(world).map(a=>a.role),[2]);
king.hp=0;
assert(!marchBanners(world).length&&marchPosition(squad,'s1',king)==null);

const healthy=mk('p2',2),slot={x:4,y:9};
const pace=(gap,option=()=>1)=>marchPace(world,healthy,{x:4-gap,y:9},slot,option);
assert(pace(12)>pace(0)&&pace(12)<8);
assert(pace(2,()=>2)>pace(2));
const trace=[],ctx=new Proxy({save(){trace.push('save');},restore(){trace.push('restore');},fill(){trace.push('cloth');}},
 {get:(target,key)=>target[key]??(()=>{})});
drawMarchPennant(ctx,100,130,24);
assert.deepEqual(trace,['save','cloth','restore']);
drawMarchPennant(ctx,100,130,4);
assert.deepEqual(trace,['save','cloth','restore'],'cloud-level zoom hides small pennants');
console.log('PASS: march heading independent of mouse aim and idle, close rotating ranks, two hosts with one banner each, ghost/downed handling, and terrain-pinned pennant drawing.');

// Use the genuine solo and host motion entry points and a recruited soldier,
// rather than asserting only geometry in this module.
const {createRealm,enableDirector,applyRealm,advanceRealm,predictRealmStep,advanceRealmCombatMotion,setRealmFacing}=await import('./public/realms/sim.mjs');
const {wallRun,setRealmOptions}=await import('./public/realms/world.mjs');
{
 const s=createRealm(2026,3);enableDirector(s);
 assert(setRealmOptions(s,{visitorRate:0,worldEvents:0,hazards:0}).ok);
 const p=s.players[2];Object.assign(p,{x:0,y:0});
 for(let x=-8;x<13;x++)for(let y=-8;y<14;y++)s.nodes[x+','+y]={kind:'clear'};
 s.buildings.banner={id:'banner',type:'flag',flag:'banner',owner:2,hp:100,x:0,y:0,radius:.8,stock:{}};
 s.buildings.hall={id:'hall',type:'barracks',flag:'banner',hp:100,x:12,y:12,radius:.8,stock:{}};
 const soldier=s.people.a={id:'a',name:'Troop',x:1,y:1,flag:'banner',hp:100,pack:{quarterstaff:1,armor:1},quality:{},stats:{},buffs:{},settled:true,mealUntil:300,weapon:'quarterstaff',armor:'armor',unit:{kind:'melee',base:'hall'}};
 assert(applyRealm(s,2,{action:'muster',id:'banner'}).ok);
 assert(applyRealm(s,2,{action:'order',kind:'melee',order:'follow'}).ok);
 const f=Object.values(s.formations)[0];
 assert(setRealmFacing(p,[0,-1]));
 for(let i=0;i<12;i++)predictRealmStep(s,p,0,1,.02);
 assert(p.y>.18&&p.aimY===-1&&marchHeading(p).y>.99,'visible aim and march orientation are independent');
 const start={x:soldier.x,y:soldier.y};
 advanceRealm(s,.12,[]);assert(Math.hypot(soldier.x-start.x,soldier.y-start.y)<1,'no instant repositioning');
 advanceRealm(s,2.2,[]);
 const slot=marchPosition(f,soldier.id,p);
 assert(Math.hypot(soldier.x-slot.x,soldier.y-slot.y)<.3&&soldier.aimY>.98,'soldier physically settles at the trailing slot facing the travel direction');
 const held={x:soldier.x,y:soldier.y};
 assert(applyRealm(s,2,{action:'order',kind:'melee',order:'hold'}).ok);
 const copy=JSON.parse(JSON.stringify(s));
 advanceRealmCombatMotion(copy,.5,[2],2,[[1,0,500]],500);
 assert(copy.players[2].x>p.x+.4&&marchHeading(copy.players[2]).x>.99,'host combat motion accepts and saves a new bearing');
 assert(Math.hypot(copy.people.a.x-held.x,copy.people.a.y-held.y)<.15&&copy.people.a.aimY>.98,'hold preserves rally position and facing despite new king movement');

 const w=wallRun({x:0,y:2},{x:0,y:4})[0];s.walls[w.id]=w;
 Object.assign(p,{x:-.205,y:3});
 for(let i=0;i<10;i++)predictRealmStep(s,p,1,0,.02);
 assert(p.x<-.20&&marchHeading(p).y>.99,'walking into a wall cannot update the standard bearing');
}
console.log('PASS: wired movement, physical company follow and hold, same bearing under independent aiming, saved host motion and a blocked walk.');
