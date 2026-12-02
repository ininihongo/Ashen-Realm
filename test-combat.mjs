import assert from 'node:assert/strict';
import {createRealm,enableDirector,applyRealm,advanceRealm,predictRealmStep} from './public/realms/sim.mjs';

function arena(seed=1234){
 const s=createRealm(seed,2);enableDirector(s,{combat:true});const p=s.players[2];
 p.x=0;p.y=0;p.aimX=1;p.aimY=0;
 for(let x=-2;x<15;x++)for(let y=-5;y<5;y++)s.nodes[x+','+y]={kind:'clear'};
 return {s,p};
}
function foe(s,id,x,y,hp=150,autonomous=false,tier=1){
 const n={id,x,y,x0:x,y0:y,creature:'Test foe',hp,maxHp:hp,tier,dead:false,stats:{},mana:100,stamina:100,buffs:{},pack:{},quality:{},nextHit:0,event:autonomous?null:'test-freeze'};
 s.foes[id]=n;return n;
}
function order(s,args,ok=true){
 const r=applyRealm(s,2,args);assert.equal(r.ok,ok,r.message);return r;
}
const swing={action:'attack'};

{
 const {s,p}=arena(),behind=foe(s,'behind',-1,0),ahead=foe(s,'ahead',1.3,0),side=foe(s,'side',.05,1.0);
 order(s,{...swing,target:behind.id});
 assert.equal(ahead.hp,150,'the animation must wind up before impact');
 assert.equal(p.combatCue.kind,'melee');
 advanceRealm(s,.20,[]);assert.equal(ahead.hp,150);
 advanceRealm(s,.10,[]);assert.ok(ahead.hp<150);
 assert.equal(behind.hp,150,'a clicked target behind the player is not hit');
 assert.equal(side.hp,150,'side target stays outside the swing arc');
 order(s,swing,false);
 advanceRealm(s,1.6,[]);
 ahead.y=2;order(s,swing);advanceRealm(s,.31,[]);
 assert.equal(side.hp,150,'an empty swing misses instead of snapping to a target');
 advanceRealm(s,1.5,[]);predictRealmStep(s,p,0,1,.04);
 assert.equal(p.aimY,1);order(s,swing);advanceRealm(s,.31,[]);
 assert.ok(side.hp<150,'WASD sets vertical as well as horizontal aim');
}

{
 const {s,p}=arena(),attacker=foe(s,'attacker',1.02,0,100,true);
 order(s,{action:'guard',held:true});advanceRealm(s,.65,[]);
 assert.equal(p.hp,100,'a block turns away a front strike');
 assert.ok(p.stamina<96);assert.ok(s.fx.some(e=>e.k==='block'));
 order(s,{action:'guard',held:false});advanceRealm(s,2.5,[]);assert.ok(p.hp<100);
 // The enemy can block the same way. Choose a deterministic seed where it elects to parry.
 let guarded=false;
 for(let i=1;i<=18;i++){
  const f=arena(i),g=foe(f.s,'goblin',1.13,0,150,true);
  g.nextHit=f.s.time+5;order(f.s,swing);advanceRealm(f.s,.31,[]);
  if(f.s.fx.some(q=>q.k==='block')){assert.equal(g.hp,150);guarded=true;break;}
 }
 assert.ok(guarded,'a melee hostile also reads telegraphed strikes and can block');
}

{
 const {s,p}=arena(),target=foe(s,'target',7,0),interceptor=foe(s,'crossing',3.1,1.5);
 p.weapon='bow';p.pack.arrows=8;order(s,{...swing,target:target.id});
 advanceRealm(s,.36,[]);assert.equal(s.shots.length,1);assert.equal(p.pack.arrows,7);
 assert.equal(s.shots[0].vy,0);
 target.y=2;advanceRealm(s,.95,[]);assert.equal(target.hp,150,'projectiles never steer after launch');
 target.y=0;interceptor.y=0;advanceRealm(s,1.5,[]);order(s,{...swing,target:target.id});advanceRealm(s,.82,[]);
 assert.ok(interceptor.hp<150,'the first unit intersecting the trajectory takes the hit');assert.equal(target.hp,150);
 advanceRealm(s,1.5,[]);interceptor.y=2;s.walls['v:2,-2']={id:'v:2,-2',kind:'stone'};
 order(s,swing);advanceRealm(s,.85,[]);assert.equal(target.hp,150,'terrain/walls absorb a swept projectile');
 assert.ok(s.fx.some(q=>q.k==='trace'));
}

{
 const {s,p}=arena(),caster=foe(s,'caster',4.2,0,150,true,3);
 p.weapon='wand';order(s,{action:'spell',spell:'shield'});const ward=p.wardHP;
 advanceRealm(s,1.40,[]);assert.ok(p.wardHP<ward&&p.hp===100,'incoming fireball damages the ward instead of HP');
 delete s.foes.caster;advanceRealm(s,1.5,[]);p.hp=40;
 order(s,{action:'spell',spell:'heal'});assert.ok(p.hp>40);
 const ally={id:'ally',x:2,y:.6,hp:30,buffs:{},pack:{}};s.people.ally=ally;
 advanceRealm(s,2,[]);order(s,{action:'spell',spell:'heal',target:ally.id});assert.ok(ally.hp>30);
 const enemy=foe(s,'spell-target',4,0),neighbor=foe(s,'spell-neighbor',4.2,.7);
 ally.y=2;advanceRealm(s,2,[]);order(s,swing);advanceRealm(s,1.25,[]);
 assert.ok(enemy.hp<150&&neighbor.hp<150,'fireballs travel and explode at actual impact points');
}

{
 const {s,p}=arena(),worker={id:'worker',x:1.7,y:1,hp:100,pack:{},buffs:{},settled:true};
 p.x=-30;s.people.worker=worker;foe(s,'orc',3.25,1,150,true);
 advanceRealm(s,2,[]);assert.ok(worker.hp<100,'a hostile attacks a civilian even outside the player’s vicinity');
}

{
 const {s}=arena();s.buildings.watchFlag={id:'watchFlag',type:'flag',x:7,y:2,hp:100,flag:'watchFlag',generated:true,radius:.7};
 for(let i=0;i<6;i++){
  const id='Resident'+i;s.people[id]={id,x:7,y:2,hp:100,pack:{},buffs:{},flag:'watchFlag',settled:true,mealUntil:100,leader:i===0};
 }
 advanceRealm(s,.5,[]);assert.ok(Object.values(s.people).some(n=>n.watch),'towns can staff a watch before any attack');
 const raider=foe(s,'raid-goblin',8.9,2,150,true);advanceRealm(s,7.0,[]);
 assert.ok(raider.hp<150,'the standing watch engages a hostile in town');
}
console.log('PASS: directional wind-up/misses, cooldowns, player and enemy blocks, nontracking missiles, first unit/wall interception, fireball, heal, shields, civilian targets and standing town guards.');

{
 const {previewCombatCue}=await import('./public/realms/sim.mjs');
 const {createCombatPresentation}=await import('./public/realms/motion.mjs');
 const {s,p}=arena();
 const notes=createCombatPresentation(),snapshot=JSON.stringify(s);
 const cue=previewCombatCue(s,p,swing);
 assert.equal(JSON.stringify(s),snapshot,'prediction only produces art cues, never changes game state');
 const id=notes.begin(cue,1000);
 assert.ok(id);
 assert.equal(notes.frame(1016,null).cue.kind,'melee','first paint does not wait for network');
 assert.ok(notes.frame(1400,null).time>cue.impact);
 assert.equal(notes.begin(cue,1401),null,'avoid multiple speculative attacks while waiting for one acknowledgement');
 const server={...cue,start:32};notes.settle(id,true,server);
 assert.equal(notes.frame(2000,server).cue,null,'do not replay the same action after a late authoritative update');
 p.weapon='bow';p.pack.arrows=2;p.nextHit=0;
 const bow=previewCombatCue(s,p,swing);
 assert.equal(bow.kind,'ranged');assert.equal(p.pack.arrows,2);
 const retry=notes.begin(bow,2500);notes.settle(retry,false);
 assert.equal(notes.frame(2530,null),null,'a rejected action clears unconfirmed art');
 p.weapon='wand';p.mana=100;assert.equal(previewCombatCue(s,p,{action:'spell',spell:'shield'}).kind,'shield');
 assert.equal(p.mana,100);assert.equal(p.wardHP,undefined);
}

{
 process.env.EMBER_SELFTEST='1';
 const {handler,DB}=await import('./worker/preview.mjs');
 const {s,p}=arena();p.x=0;p.y=0;p.aimX=1;s.time=35;
 const source=foe(s,'source',-2.05,0);source.event='fixture-do-not-step';
 s.shots=[{free:true,ref:'test-bolt',source:source.id,x:source.x,y:source.y,x0:source.x,y0:source.y,vx:1,vy:0,left:10,born:35,
  w:{line:'ranged',damage:17,range:10,stat:'agility'},k:'bow',mult:1,speed:12,expires:38}];
 const stamp=Date.now(),key='b'.repeat(32),invite='a'.repeat(32);
 await DB.prepare('INSERT INTO rooms (id,p1,p2,revision,updated,state) VALUES (?,?,?,0,?,?)').bind('r-combat-dodge',invite,key,stamp,JSON.stringify({at:stamp-175,seen:[0,0,stamp],world:s,receipts:{1:[],2:[]}})).run();
 const request=action=>handler.fetch(new Request('https://realm.example/api/realms',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({key,...action})}),{DB}).then(r=>r.json());
 const update=await request({action:'status',motion:{id:'dodge-1',active:true,path:[[0,1,175]]}});
 assert.equal(update.ack,'dodge-1');
 assert.ok(update.world.players[2].y>.60,'the Worker applied the received evade movement');
 assert.equal(update.world.players[2].hp,100,'Worker interleaves movement before nearby projectile impact, not afterward');
 const dup=await request({action:'status',motion:{id:'dodge-1',active:true,path:[[0,1,175]]}});
 assert.equal(dup.world.players[2].y,update.world.players[2].y,'replayed packet does not move twice');
 const row=await DB.prepare('SELECT revision FROM rooms WHERE p2=?').bind(key).first();
 assert.ok(row.revision>=1);
}
console.log('PASS: immediate and non-mutating melee, ranged, and spell cues, no replay of confirmed art, and bundled cloud Worker dodge with once-only motion.');
