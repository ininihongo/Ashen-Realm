import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]);
const get=p=>import(pathToFileURL(resolve(root,p)));
const {createRealm,enableDirector,applyRealm,advanceRealm,REALM_PLAY_RATE}=await get('sim.mjs');
const {createCombatPresentation}=await get('motion.mjs');
const {attackAnimationClock}=await get('assets3d.mjs');
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
function arena(){
 const s=createRealm(1234,2);enableDirector(s,{combat:true});const p=s.players[2];
 Object.assign(p,{x:0,y:0,aimX:1,aimY:0});
 for(let x=-3;x<12;x++)for(let y=-5;y<5;y++)s.nodes[x+','+y]={kind:'clear'};
 return {s,p};
}
function target(s,id,x,y,guard=false){
 const a={id,x,y,x0:x,y0:y,creature:'Sparring target',hp:150,maxHp:150,tier:1,dead:false,stats:{},mana:100,stamina:100,buffs:{},pack:{},quality:{},nextHit:0,event:'test-freeze',guardHeld:guard,aimX:-1,aimY:0};
 s.foes[id]=a;return a;
}
const hit={action:'attack'};
{
 const {s,p}=arena(),one=target(s,'front',1.1,0),dodger=target(s,'dodge',1.1,.2),late=target(s,'late',1.1,2.3),guard=target(s,'guard',1.1,-.25,true);
 assert(applyRealm(s,2,hit).ok);
 const c=p.combatCue,lock=p.nextHit;
 near(c.hitAt,(c.impact+c.contactEnd)/2);
 near(attackAnimationClock(c,c.hitAt),c.hitAt);
 advanceRealm(s,c.hitAt-s.time-.014,[]);assert.equal(one.hp,150);
 dodger.y=2.3;
 advanceRealm(s,.014+(c.contactEnd-c.hitAt)*.25,[]);
 assert(one.hp<150);assert.equal(dodger.hp,150);assert.equal(guard.hp,150);assert(guard.stamina<100);
 near(s.fx.find(q=>q.k==='melee').t,c.hitAt);near(s.fx.find(q=>q.k==='block').t,c.hitAt);
 assert(!applyRealm(s,2,{action:'guard',held:true}).ok,'guard remains locked until the contact pose ends');
 late.y=0;
 const damage=one.hp;advanceRealm(s,.12,[]);
 assert.equal(one.hp,damage);assert.equal(late.hp,150);near(p.nextHit,lock);
 assert(!applyRealm(s,2,hit).ok);
}
{
 const {s,p}=arena(),t=target(s,'resumed',1.1,0);
 assert(applyRealm(s,2,hit).ok);
 const {hitAt}=p.combatCue;
 advanceRealm(s,hitAt-s.time-.03,[]);
 const saved=JSON.parse(JSON.stringify(s));advanceRealm(saved,.2,[]);
 assert(saved.foes[t.id].hp<t.hp);near(saved.fx.find(e=>e.k==='melee').t,hitAt);
 const hp=saved.foes[t.id].hp;advanceRealm(saved,.43,[]);assert.equal(saved.foes[t.id].hp,hp);
}
{
 const {s,p}=arena();p.weapon='bow';p.pack.arrows=5;
 assert(applyRealm(s,2,hit).ok);assert.equal(p.combatCue.hitAt,undefined);
 advanceRealm(s,.3,[]);assert.equal(s.shots.length,0);
 advanceRealm(s,.06,[]);assert.equal(s.shots.length,1);assert.equal(s.shots[0].speed,12);
}
{
 const {s,p}=arena();assert(applyRealm(s,2,hit).ok);
 const cue=p.combatCue,local=createCombatPresentation(),at=1000,id=local.begin(cue,at);
 const late=at+Math.ceil((cue.hitAt-cue.start)*1000/REALM_PLAY_RATE)+200;
 assert(local.frame(late,null,cue.start).time<cue.hitAt,'unconfirmed local pose cannot show a hit');
 const confirm=Object.fromEntries(Object.entries(cue).map(([k,v])=>[['start','impact','contactEnd','hitAt','end'].includes(k)?k:k,['start','impact','contactEnd','hitAt','end'].includes(k)?v+.1:v]));
 local.settle(id,true,confirm);
 assert(local.frame(late,confirm,confirm.hitAt-.01).time<confirm.hitAt);
 near(local.frame(late,confirm,confirm.hitAt).time,confirm.hitAt);
 near(local.frame(late,confirm,confirm.hitAt+.01).time,confirm.hitAt+.01);
}
console.log('PASS: melee damage, guard effects and playback align at the exact middle of the swing; no early or repeated hit, late entry misses, and ranged remains unchanged.');
