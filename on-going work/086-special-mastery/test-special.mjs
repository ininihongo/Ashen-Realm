import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const file=id=>import(pathToFileURL(resolve(process.argv[2],id+'.mjs')));
const {createRealm,applyRealm,realmGuest,advanceRealm,predictRealmStep,setRealmFacing}=await file('sim');
const {SPECIAL_TREES,SPECIAL_MAX,specialBranch,specialBuff,ownsSpecial,equippedSpecial,specialNode}=await file('special-tree');
const {renderSpecialTree}=await file('special-panel'),{unlockedMoves}=await file('hud-ui');
const all=Object.values(SPECIAL_TREES).flat();
const opts={hunger:0,thirst:0,worldEvents:0,hazards:0,visitorRate:0};
const state=()=>{const s=createRealm(6159,6);s.localDialogue=true;s.options=opts;return s;};
const go=(s,type,extra={},role=2)=>applyRealm(s,role,{action:type,...extra});
const learned=(s,stat,picks)=>{const p=s.players[2];p.stats[stat]=60;for(const i of picks){const r=go(s,'specialLearn',{id:stat+'-'+i});assert(r.ok,r.message);}return p;};
assert.equal(Object.keys(SPECIAL_TREES).length,7);
assert.equal(all.length,SPECIAL_MAX/5*7);assert.equal(new Set(all.map(x=>x.effect)).size,all.length);
assert.equal(new Set(all.map(x=>x.name)).size,all.length);assert.equal(all.filter(x=>x.cooldown).length,21);
assert.equal(specialNode('__proto__'),null);
{
 const s=state(),p=s.players[2],u=id=>go(s,'specialLearn',{id});
 p.stats.strength=4;p.points=55;
 assert.match(renderSpecialTree(p),/\?\?\?\?/);assert(!renderSpecialTree(p).includes('Earthshaker'));assert(!renderSpecialTree(p).includes('Hold Fast'));
 assert(!u('strength-1').ok);assert(go(s,'stat',{stat:'strength'}).ok);
 assert.equal(specialBranch(p,'strength').bank,1);assert.equal(p.points,54);
 assert(!u('strength-4').ok);assert(!u('luck-1').ok);assert(u('strength-2').ok);
 assert(!u('strength-2').ok);assert(!u('strength-3').ok);assert.equal(specialBuff(p,'meleeEffort'),.06);
 assert(renderSpecialTree(p).includes('Hold Fast'));assert(!renderSpecialTree(p).includes('Earthshaker'));
 for(let i=5;i<20;i++)assert(go(s,'stat',{stat:'strength'}).ok);
 assert(!u('strength-10').ok);assert(u('strength-6').ok);assert(u('strength-9').ok);assert(u('strength-10').ok);
 assert(!u('strength-11').ok);assert.equal(specialBranch(p,'strength').bank,0);
 assert(!go(s,'specialSlot',{id:'strength-11',slot:0}).ok);
 assert(!go(s,'specialSlot',{id:'strength-10',slot:6}).ok);
 assert(go(s,'specialSlot',{id:'strength-10',slot:0}).ok);
 assert(go(s,'specialSlot',{id:'strength-10',slot:2}).ok);
 assert.deepEqual(equippedSpecial(p),[null,null,'strength-10']);assert.equal(unlockedMoves(p,s.time).find(x=>x.id==='strength-10').hotkey,0);
 const reloaded=JSON.parse(JSON.stringify(s));assert(ownsSpecial(reloaded.players[2],'strength-10'));
 const guest=realmGuest(reloaded,3,reloaded.players[2]);assert.deepEqual(guest.specialPicks,p.specialPicks);
 assert.deepEqual(equippedSpecial(guest),equippedSpecial(p));assert.equal(guest.cooldowns,undefined);
 p.stats.strength=SPECIAL_MAX;assert(!go(s,'stat',{stat:'strength'}).ok);
 for(const n of SPECIAL_TREES.strength)if(!ownsSpecial(p,n.id))assert(u(n.id).ok);
 assert.equal(specialBranch(p,'strength').bank,0);
 // Transferring a malformed profile cannot insert an unearned capstone.
 const bad=realmGuest(s,4,{stats:{strength:1},specialPicks:['strength-10'],specialSlots:['strength-10']});
 assert(!ownsSpecial(bad,'strength-10'));assert(equippedSpecial(bad).every(x=>x===null));
}
const fake=(id,p,dx,dy)=>({id,x:p.x+dx,y:p.y+dy,creature:'Goblin',hp:500,maxHp:500,stamina:100,tier:1,buffs:{},pack:{},quality:{},nextHit:0});
for(const list of Object.values(SPECIAL_TREES))for(const n of list.filter(x=>x.cooldown)){
 const s=state(),p=learned(s,n.stat,[1,4,7,Number(n.id.split('-').at(-1))]),peer=realmGuest(s,3);
 Object.assign(peer,{x:p.x+.4,y:p.y+.25,hp:50,stamina:10});
 s.players[3]=peer;p.hp=45;p.stamina=35;p.mana=50;
 for(let y=-10;y<=10;y++)for(let x=-10;x<=10;x++){s.earth[x+','+y]=0;s.nodes[x+','+y]={kind:'clear'};}
 const foe=s.foes.foe=fake('foe',p,.8,0),side=s.foes.side=fake('side',p,-.8,.05);
 setRealmFacing(p,[1,0]);
 assert(!go(s,'specialMove',{id:n.id},3).ok);
 const r=go(s,'specialMove',{id:n.id});assert(r.ok,n.name+': '+r.message);
 assert.equal(p.cooldowns[n.id],s.time+n.cooldown);assert(!go(s,'specialMove',{id:n.id}).ok);
 assert.equal(foe.hp<500,['quake','break','pin','burst'].includes(n.effect));
 assert.equal(side.hp<500,['quake','burst'].includes(n.effect));
 if(n.effect==='mark')assert(foe.buffs.treeMarked>s.time);
 if(n.effect==='pin')assert(foe.buffs.treeSlow>s.time);
 if(n.effect==='mercy')assert(peer.hp>50);else assert.equal(peer.hp,50);
 if(n.effect==='aegis')assert.equal(peer.wardHP,45);
 if(n.effect==='rally')assert.equal(peer.stamina,45);
 if(n.effect==='banner')assert(peer.buffs.treeBanner>s.time);
}
{
 const s=state(),p=learned(s,'endurance',[1,2,3,4,5,6,7,8,9]);
 const plain=JSON.parse(JSON.stringify(s));plain.players[2].specialPicks=[];
 p.food=p.water=60;p.hp=40;p.stamina=20;
 Object.assign(plain.players[2],{food:60,water:60,hp:40,stamina:20});
 s.options=plain.options={...opts,hunger:1,thirst:1};
 advanceRealm(s,.1,[2]);advanceRealm(plain,.1,[2]);
 assert(p.food>plain.players[2].food);assert(p.water>plain.players[2].water);
 assert(p.hp>plain.players[2].hp);assert(p.stamina>plain.players[2].stamina);
}
{
 const s=state(),p=learned(s,'agility',[1,4,5]),other=structuredClone(p);other.specialPicks=[];
 predictRealmStep(s,p,1,0,.02);predictRealmStep(s,other,1,0,.02);
 assert(p.x>other.x,'movement perks run in shared prediction');
}
console.log('PASS SPECIAL: unique upgrades, four gated tiers, old-save unlocks, persistence, all 21 moves, host-owned state, movement and survival effects.');
