import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const dir=resolve(process.argv[2]),load=p=>import(pathToFileURL(resolve(dir,p)));
const {createRealm,applyRealm,advanceRealm}=await load('sim.mjs');
const {configureOoze,oozeType,oozeMass,oozeStrength,oozeTint,OOZE_PROFILES}=await load('wildlife.mjs');
const {addActorModel}=await load('assets3d.mjs');
const {RealmMesh}=await load('render3d.mjs');
function realm(){
 const s=createRealm(1234,5),p=s.players[2];
 Object.assign(p,{x:-5,y:-5,aimX:1,aimY:0});s.players[1].offline=true;
 for(let y=-5;y<=5;y++)for(let x=-5;x<=5;x++)s.nodes[x+','+y]={kind:'clear'};
 return {s,p};
}
function ooze(s,id,color,x,y,hp){
 const q=configureOoze(s,{id,x,y,x0:x,y0:y,buffs:{},quality:{},pack:{},aimX:1,aimY:0,wanderAt:s.time+50},color);
 if(hp!=null)q.hp=hp;
 s.foes[id]=q;return q;
}
assert(OOZE_PROFILES.red.damage>OOZE_PROFILES.blue.damage);
assert.equal(oozeType({wild:'slime'}),OOZE_PROFILES.green);
{
 const {s,p}=realm(),q=ooze(s,'amber','orange',0,.5);
 Object.assign(p,{x:2.5,y:.5});
 advanceRealm(s,.5,[]);
 assert.equal(q.combat,undefined,'moving at range does not attract oozes');
 assert.equal(q.x,0);
 p.x=.60;
 advanceRealm(s,.2,[]);
 assert.equal(q.combat?.w.spit,'orange','touch commits the spit');
 p.x=2.5;
 advanceRealm(s,.55,[]);
 assert(s.shots.some(v=>v.w.spit==='orange')||s.fx.some(v=>v.k==='trace'&&v.spit==='orange'),'orange spits a colored traveling projectile');
 advanceRealm(s,.5,[]);
 assert(p.hp<100,'a player staying in the path takes damage');
}
{
 const {s,p}=realm(),a=ooze(s,'alpha','red',0,.5),b=ooze(s,'beta','green',.6,.5,1);
 const sign=OOZE_PROFILES.red.color,tone=oozeTint(sign,a),size=oozeMass(a),strength=oozeStrength(a);
 const mesh0=new RealmMesh();addActorModel(mesh0,a,0,0,0);
 advanceRealm(s,.42,[]);
 assert(b.dead,'touching another ooze starts a fight');
 assert(a.maxHp>OOZE_PROFILES.red.hp&&oozeMass(a)>size&&oozeStrength(a)>strength&&oozeTint(sign,a)!==tone);
 assert.equal(Object.keys(s.drops).length,0,'an absorbed ooze leaves no carcass');
 assert(s.fx.some(v=>v.contact==='absorb'));
 const restored=JSON.parse(JSON.stringify(s)),n=restored.foes.alpha;
 const mesh1=new RealmMesh();n.combatCue=null;addActorModel(mesh1,n,0,0,0);
 assert(Math.max(...mesh1.values.filter((_,i)=>i%6===2))>Math.max(...mesh0.values.filter((_,i)=>i%6===2)),'a saved absorbed ooze has a larger model');
}
{
 const {s}=realm(),a=ooze(s,'alpha','red',0,.5),b=ooze(s,'beta','red',1,.5,1);
 advanceRealm(s,1,[]);
 assert.equal(b.hp,1,'not even two red oozes notice each other until their bodies meet');
 assert.equal(a.oozeAbsorbed,0);
}
function spellDamage(color,spell){
 const {s,p}=realm(),q=ooze(s,'target',color,1.15,.5);
 Object.assign(p,{x:0,y:.5,weapon:'wand',learnedSpells:[spell],mana:100});
 const hp=q.hp,res=applyRealm(s,2,{action:'spell',spell});
 assert(res.ok,res.message);
 advanceRealm(s,.9,[]);
 return hp-q.hp;
}
assert.equal(spellDamage('blue','ember'),0,'blue oozes are immune to real fire');
assert(spellDamage('blue','lance')>0,'arcane bolts are not fire');
assert(spellDamage('green','ember')>spellDamage('orange','ember'),'green takes extra fire damage');
assert(spellDamage('red','ember')>spellDamage('orange','ember'),'red takes modest extra fire damage');
function meleeDamage(color){
 const {s,p}=realm(),q=ooze(s,'target',color,1.15,.5);
 Object.assign(p,{x:0,y:.5});
 const hp=q.hp,res=applyRealm(s,2,{action:'attack'});
 assert(res.ok,res.message);
 advanceRealm(s,.18,[]);
 return hp-q.hp;
}
assert(meleeDamage('blue')>meleeDamage('orange'),'blue oozes are vulnerable to melee');
{
 const {s}=realm(),q=ooze(s,'feed','green',.18,.5);
 s.nodes['0,0']={kind:'tree',cap:2,amount:2};
 advanceRealm(s,.38,[]);
 assert(s.nodes['0,0'].amount<2,'a touch attack can eat into a resource node');
 assert(s.fx.some(v=>v.contact==='node'));
}
console.log('PASS: blind contact only, colored ranged spit, touching ooze duels, persisted absorption and larger darker model, fire and melee resistances, contact resource damage.');
