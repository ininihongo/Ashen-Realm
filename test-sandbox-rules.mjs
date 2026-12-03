import assert from 'node:assert/strict';
import {createRealm,enableDirector,enableSlowerClock,enableLivingFrontier,applyRealmCreationOptions,reveal,explored,predictRealmStep,realmGuest,realmTradePrice,realmCommissionSeconds,applyRealm,advanceRealm} from './public/realms/sim.mjs';
import {REALM_OPTIONS,realmOption,setRealmOptions,realmCalendarTime,realmDayLength,realmCost,foundationFootprint,tideLevel} from './public/realms/world.mjs';
import {BUILD,itemPrice} from './public/realms/rules.mjs';

const setup=()=>{
 const s=createRealm(123,3);
 enableDirector(s,{combat:true});enableSlowerClock(s);
 s.director.nextEvent=1e8;s.director.nextCampSeed=1e8;
 for(let x=-10;x<=10;x++)for(let y=-10;y<=10;y++)s.nodes[x+','+y]={kind:'clear',ready:0};
 return s;
};
const set=(s,o)=>{const r=setRealmOptions(s,o);assert(r.ok,r.message);};
const act=(s,a)=>applyRealm(s,2,a);
const ok=(s,a)=>{const r=act(s,a);assert(r.ok,r.message);return r;};
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} != ${b}`);
for(const [k,def] of Object.entries(REALM_OPTIONS)){
 assert(def.label&&def.group&&def.description,k);
 assert(def.default>=def.min&&def.default<=def.max&&def.step>0,k);
 assert.equal(realmOption(setup(),k),def.default,k);
}
{
 const s=setup();s.time+=350;
 const at=realmCalendarTime(s);s.director.geoAt=s.time+20;
 const before=structuredClone(s);
 for(const bad of [[],0,{hunger:'0'},{dayLengthMinutes:1},{npcSpeed:1.23},{dayLengthMinutes:35,typo:1},JSON.parse('{"__proto__":0}')]){
  assert(!setRealmOptions(s,bad).ok);assert.deepEqual(s,before);
 }
 set(s,{dayLengthMinutes:30,tideStrength:0,hunger:0,thirst:2});close(realmCalendarTime(s),at);
 assert.equal(s.director.geoAt,s.time+40);assert.equal(realmDayLength(s),1800);assert.equal(tideLevel(s),0);
 set(s,{experience:0});assert.equal(realmOption(s,'hunger'),0);
 const read=JSON.parse(JSON.stringify(s));assert.equal(realmOption(read,'experience'),0);
 const p=s.players[2],food=p.food,water=p.water;
 advanceRealm(s,1,[2]);close(p.food,food);close(p.water,water-.077*2/10);
 const now=realmCalendarTime(s);set(s,null);close(realmCalendarTime(s),now);assert.equal(realmDayLength(s),900);
 assert.deepEqual(s.options,{});
}
{
 const s=setup(),p=s.players[2];
 set(s,{heroHealth:175,heroNeeds:150,startingSupplies:2,foodRestore:2,waterRestore:.5,fogRadius:36,playerSpeed:2});
 applyRealmCreationOptions(s);
 assert.equal(p.hp,175);assert.equal(p.water,150);assert.equal(p.pack.wood,26);assert.equal(p.pack.quarterstaff,1);
 const g=realmGuest(s,3);assert.equal(g.pack.wood,26);assert.equal(g.hp,175);
 const i=realmGuest(s,4,{hp:250,pack:{wood:7}});assert.equal(i.pack.wood,7);assert.equal(i.hp,175);
 p.food=25;p.water=25;ok(s,{action:'eat',item:'food'});ok(s,{action:'eat',item:'water'});assert.equal(p.food,97);assert.equal(p.water,43);
 const other=setup(),x=p.x;
 predictRealmStep(other,other.players[2],1,0,.02);predictRealmStep(s,p,1,0,.02);
 close(p.x-x,2*(other.players[2].x-x));
 reveal(s,p);assert(explored(p,30,0));assert(!explored(other.players[2],30,0));
}
{
 const s=setup(),p=s.players[2];p.pack={};
 set(s,{seasonalGrowth:0,harvestYield:2,resourceRegrow:2,experience:0,foundationTilt:.45,constructionCost:.5,gearCost:0,ammoYield:17,buyPrice:2,sellPrice:.5,commissionSpeed:2});
 s.nodes['0,0']={kind:'bush',ready:0};
 ok(s,{action:'gather',target:'0,0'});assert.equal(p.pack.food,1);assert.equal(p.pack.fiber??0,0);assert.equal(p.xp,0);assert.equal(s.nodes['0,0'].growEvery,16);
 const costs=realmCost(s,BUILD.flag[1],'constructionCost');
 assert.deepEqual(costs,{wood:4,stone:2});
 s.nodes['0,0']={kind:'clear',ready:0};s.tileEarth={'5,1':-3};p.x=.5;p.y=.5;p.pack={wood:4,stone:2};
 ok(s,{action:'build',type:'flag',x:.5,y:.5});assert.deepEqual(p.pack,{});
 assert(foundationFootprint(s,4.5,.5,BUILD.store[2]).flat);
 set(s,{foundationTilt:.15});assert(!foundationFootprint(s,4.5,.5,BUILD.store[2]).flat);
 ok(s,{action:'ammo',item:'arrows'});assert.equal(p.pack.arrows,17);
 assert.equal(realmTradePrice(s,'wood'),2*itemPrice('wood'));
 assert.equal(realmTradePrice(s,'gold','sell'),Math.max(1,Math.floor(itemPrice('gold')*.4)));
 close(realmCommissionSeconds(s),121.5);
}
{
 const attack=(mult,recovery)=>{
  const s=setup(),p=s.players[2];set(s,{meleeDamage:mult,attackRecovery:recovery});
  Object.assign(p,{x:0,y:0,aimX:1,aimY:0});
  const f={id:'mark',x:1.3,y:0,x0:1.3,y0:0,creature:'Practice rival',hp:150,maxHp:150,tier:1,dead:false,stats:{},stamina:100,mana:100,buffs:{},pack:{},quality:{},nextHit:0,event:'practice-freeze'};
  s.foes.mark=f;ok(s,{action:'attack'});
  const cooldown=p.nextHit-s.time;
  advanceRealm(s,.32,[2]);return{damage:150-f.hp,cooldown};
 };
 const normal=attack(1,1),tough=attack(2,2);
 assert(normal.damage>0);close(tough.damage,normal.damage*2);close(tough.cooldown,normal.cooldown*2);
 const s=setup(),p=s.players[2];p.pack={bow:1};p.weapon='bow';
 assert(!act(s,{action:'attack'}).ok);
 set(s,{ammoUse:0});ok(s,{action:'attack'});
 assert(!Object.hasOwn(p.pack,'arrows'));
}
{
 const a=setup(),b=setup();
 set(a,{hazards:0,raidFrequency:0,worldEvents:0,expeditions:0,diplomacy:0,townGrowth:0,warTension:0,population:.1});
 for(const s of [a,b]){
  enableLivingFrontier(s);s.director.geoAt=0;advanceRealm(s,.5,[2]);
 }
 const aTown=Object.values(a.director.towns).at(0),bTown=Object.values(b.director.towns).at(0);
 assert(aTown&&bTown);assert.equal(aTown.id,bTown.id);assert(aTown.roster.length<bTown.roster.length);assert(a.people[aTown.leader]);
 assert.equal(a.director.geoAt,0);assert(b.director.geoAt>0);
}
console.log('PASS: sandbox settings validation and persistence, date continuity and survival, creator/guest/imported supplies, movement and fog, costs and foundations, yields/regrowth and XP, pricing, forge pace, damage, cooldowns, and ammo use.');
