import assert from 'node:assert/strict';
import {createRealm,enableDirector,advanceRealm,applyRealm,previewCombatCue,realmGuest} from './public/realms/sim.mjs';
import {REALM_SPELLS} from './public/realms/rules.mjs';
const s=createRealm(1234,2);enableDirector(s,{combat:true});
const p=s.players[2];
Object.assign(p,{x:0,y:0,aimX:1,aimY:0});
s.buildings.vendor={id:'vendor',type:'market',hp:100,flag:'v'};
s.director.towns.v={flag:'v'};
s.known.v={stock:{scrollEmber:2,scrollLance:1,gold:20}};
p.inside='vendor';p.pack.gold=30;p.pack.wand=1;
const act=(a,expect=true)=>{
 const res=applyRealm(s,2,a);assert.equal(res.ok,expect,res.message);return res;
};
const draft={buy:{scrollEmber:2,scrollLance:1},sell:{}},quote={buy:{scrollEmber:9,scrollLance:16},sell:{}};
act({action:'shopCheckout',id:'v',draft,quote},false);
assert.equal(p.pack.gold,30);assert.equal(s.known.v.stock.scrollEmber,2);
p.pack.gold=34;
act({action:'shopCheckout',id:'v',draft,quote});
assert.equal(p.pack.gold,undefined);assert.equal(s.known.v.stock.gold,54);
act({action:'readySpell',spell:'ember'},false);
act({action:'learnSpell',spell:'ember'});
act({action:'learnSpell',spell:'ember'},false);
assert.equal(p.pack.scrollEmber,1);
act({action:'learnSpell',spell:'lance'});
assert.equal(p.pack.scrollLance,undefined);
act({action:'readySpell',spell:'lance'});
const resumed=JSON.parse(JSON.stringify(s));
assert.equal(resumed.players[2].readySpell,'lance');
const join=realmGuest(s,3,{...p,learnedSpells:['lance','lance','__proto__','bad']});
assert.deepEqual(join.learnedSpells,['lance']);assert.equal(join.readySpell,'lance');
assert.equal(realmGuest(s,4,{...p,learnedSpells:['invalid']}).readySpell,undefined);
delete p.inside;delete s.buildings.vendor;delete s.director.towns.v;
act({action:'equip',item:'wand'});
for(let y=-3;y<=3;y++)for(let x=-4;x<=13;x++)s.nodes[x+','+y]={kind:'clear'};
function foe(id,x,y){
 return s.foes[id]={id,x,y,x0:x,y0:y,hp:120,maxHp:120,creature:'Training foe',tier:1,dead:false,stats:{},mana:100,stamina:100,buffs:{},pack:{},quality:{},nextHit:0,event:'test-freeze'};
}
const main=foe('target',3,0),near=foe('near',3,.65);
p.mana=15;
const lance={action:'spell',spell:'lance'};
assert.equal(previewCombatCue(s,p,lance),null);
act(lance,false);assert.equal(p.mana,15);
p.mana=100;
assert.equal(previewCombatCue(s,p,lance).range,12);
act(lance);assert.equal(p.mana,100-REALM_SPELLS.lance.mana);
act(lance,false);assert.equal(p.mana,84);
advanceRealm(s,1.35,[]);
assert.ok(main.hp<120);assert.equal(near.hp,120,'lance never splashes');
advanceRealm(s,.4,[]);act({action:'spell',spell:'ember'});
advanceRealm(s,1.4,[]);
assert.ok(near.hp<120,'ember splashes near an actual impact');
act({action:'readySpell',spell:null});assert.equal(p.readySpell,undefined);

function npcFixture(hostile){
 const w=createRealm(1234,2);enableDirector(w,{combat:true});
 for(let y=-5;y<=5;y++)for(let x=-5;x<=8;x++)w.nodes[x+','+y]={kind:'clear'};
 const hero=w.players[2];Object.assign(hero,{x:0,y:0});
 const hexer={id:'magic-foe',x:4,y:0,x0:4,y0:0,hp:120,maxHp:120,creature:'Ogre hexer',tier:3,dead:false,stats:{},mana:100,stamina:100,buffs:{},pack:{},quality:{},nextHit:0};
 w.foes[hexer.id]=hexer;
 if(hostile){
  advanceRealm(w,.15,[]);
  assert.equal(hexer.combat?.w?.mana,13,'enemy chooses a real mana spell');
  assert.ok(hexer.mana<90);
 }else{
  hexer.nextHit=200;
  w.buildings.flag={id:'flag',type:'flag',x:0,y:2,hp:100,flag:'flag',generated:true,radius:.7};
  const npc={id:'mage',x:0,y:1,hp:100,stamina:100,mana:100,pack:{},buffs:{},flag:'flag',settled:true,mealUntil:100,watch:{issued:'wand'}};
  w.people[npc.id]=npc;
  advanceRealm(w,.15,[]);
  assert.equal(npc.combat?.w?.mana,13,'settlement mage chooses a real mana spell');
  assert.ok(npc.mana<90);
 }
}
npcFixture(true);npcFixture(false);
console.log('PASS: merchant purchase, one-time scroll learning, readiness, reload and guest copy, validated mana and cooldown, impact/splash, allied and hostile spellcasting.');
