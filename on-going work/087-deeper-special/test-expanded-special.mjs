import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const file=id=>import(pathToFileURL(resolve(process.argv[2],id+'.mjs')));
const {createRealm,applyRealm,enableDirector,advanceRealm,realmGuest,predictRealmStep,setRealmFacing}=await file('sim');
const {SPECIAL_MAX,SPECIAL_TIER_SIZES,SPECIAL_TREES,specialBuff,specialBranch,equippedSpecial}=await file('special-tree');
const {renderSpecialTree}=await file('special-panel');
assert.equal(SPECIAL_MAX,90);assert.deepEqual(SPECIAL_TIER_SIZES,[3,5,7,3]);
const s=createRealm(6159,6),p=s.players[2],act=(id,action='specialLearn')=>applyRealm(s,2,{action,id});
const all=Object.values(SPECIAL_TREES).flat();assert.equal(all.length,126);
for(const [stat,tree] of Object.entries(SPECIAL_TREES)){
 assert.deepEqual([0,1,2,3].map(t=>tree.filter(n=>n.tier===t).length),[3,5,7,3]);
 assert.deepEqual(tree.filter(n=>n.tier===3).map(n=>n.id),[10,11,12].map(i=>stat+'-'+i));
 const initial=renderSpecialTree(p,stat);
 assert.equal((initial.match(/\?\?\?\?/g)??[]).length,15);
 assert(!initial.includes(tree[3].name));assert(!initial.includes(tree[8].description));
 p.stats[stat]=5;assert(act(stat+'-1').ok);
 assert(renderSpecialTree(p,stat).includes(tree[7].name));
 assert(!act(stat+'-13').ok);p.stats[stat]=10;assert(act(stat+'-13').ok);
 assert(renderSpecialTree(p,stat).includes(tree[14].name));
 p.stats[stat]=15;assert(act(stat+'-18').ok);
 p.stats[stat]=20;assert(act(stat+'-10').ok);
 p.stats[stat]=SPECIAL_MAX;
 for(const n of tree)if(!p.specialPicks.includes(n.id))assert(act(n.id).ok,n.id);
 assert.equal(specialBranch(p,stat).bank,0);
}
assert.equal(p.specialPicks.length,126);
assert(applyRealm(s,2,{action:'specialSlot',id:'strength-10',slot:0}).ok);
const clone=JSON.parse(JSON.stringify(p)),guest=realmGuest(s,3,clone);
assert.equal(guest.specialPicks.length,126);
assert.deepEqual(new Set(guest.specialPicks),new Set(p.specialPicks));
assert.equal(equippedSpecial(guest)[0],'strength-10');
assert.equal(specialBuff(p,'melee'),.04);
assert.equal(specialBuff(p,'meleeFresh'),.08);
assert.equal(specialBuff(p,'meleeReprisal'),.12);
assert(specialBuff(p,'meleeReprisal')>specialBuff(p,'meleeFresh')&&specialBuff(p,'meleeFresh')>specialBuff(p,'melee'));
assert(specialBuff(p,'manaLow')>specialBuff(p,'indoorMana')&&specialBuff(p,'indoorMana')>specialBuff(p,'manaRegen'));
{
 const game=createRealm(6159,6),hero=game.players[2],baseline=structuredClone(hero);
 hero.specialPicks=['agility-1','agility-4','agility-14','agility-17'];
 hero.lastHurt=game.time-1;
 predictRealmStep(game,hero,1,0,.04,true);
 predictRealmStep(game,baseline,1,0,.04,true);
 assert(hero.x>baseline.x);
 const next=structuredClone(hero);next.x=hero.x=-.2;next.y=hero.y=0;
 hero.armor='armor';predictRealmStep(game,hero,1,0,.04,true);predictRealmStep(game,next,1,0,.04,true);
 assert(next.x>hero.x,'Spring Step activates on unarmored sprint only');
}
{
 const game=createRealm(6159,6),hero=game.players[2];
 hero.stats.endurance=15;hero.specialPicks=['endurance-3','endurance-13','endurance-17'];
 const baseline=structuredClone(game);
 baseline.players[2].specialPicks=['endurance-3','endurance-13'];
 hero.water=baseline.players[2].water=20;
 advanceRealm(game,.5,[2]);advanceRealm(baseline,.5,[2]);
 assert(hero.water>baseline.players[2].water,'Desert Conditioning adds its low-water benefit');
}
{
 const game=createRealm(6159,6),hero=game.players[2];
 hero.stats.intelligence=15;hero.specialPicks=['intelligence-2','intelligence-13','intelligence-15','intelligence-16','intelligence-17'];
 // Owned passive fixtures intentionally include more cards than this hero
 // can normally hold: not for progression, only to compare runtime effects.
 hero.weapon='wand';hero.pack.wand=1;hero.learnedSpells=['lance'];hero.mana=32;setRealmFacing(hero,[1,0]);
 const plain=structuredClone(game);
 plain.players[2].specialPicks=['intelligence-2','intelligence-13'];
 assert(applyRealm(game,2,{action:'spell',spell:'lance'}).ok);
 assert(applyRealm(plain,2,{action:'spell',spell:'lance'}).ok);
 assert(hero.mana>plain.players[2].mana,'low-mana cost reduction uses the active simulator');
 assert(hero.combat.w.range>plain.players[2].combat.w.range,'Long Channel extends actual projectile travel');
}
console.log('PASS 3/5/7/3 layout and gating, stronger effects, stable capstones, 126-node maxed saves, validated transfers, and new runtime perks.');
