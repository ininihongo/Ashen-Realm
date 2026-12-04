import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]);
const {createRealm,enableDirector,advanceRealm,applyRealm,successionAdvisors}=await import(pathToFileURL(resolve(root,'sim.mjs')));
const fallen=()=>{
 const s=createRealm(17396,5);
 enableDirector(s);
 Object.assign(s.players[2],{hp:0,xp:150,points:41,pack:{food:80,water:80},quests:{old:{state:'active'}}});
 return s;
};
const advisor=(s,flag,name,owner=2,generated=false)=>{
 const id='resident-'+flag;
 s.buildings[flag]={id:flag,type:'flag',owner,generated,hp:95,x:22,y:23,radius:.35,stock:{},advisor:id};
 s.people[id]={id,name,hp:72,x:22.4,y:23.5,role:null,flag,settled:true,advisor:{next:0},stats:{charisma:6},pack:{food:7,gold:9,ironSword:1},quality:{ironSword:1},weapon:'ironSword',mana:60,stamina:55,food:74,water:82,buffs:{}};
 s.director.towns[flag]={id:flag,flag,leader:'p'+owner,faction:'hero:'+owner,roster:[id]};
 return s.people[id];
};
{
 const s=fallen(),old=s.players[2],kingdom=advisor(s,'ours','Ronan'),other=s.players[3]={id:"p3",role:3,hp:80,pack:{wood:8}};
 const rival=advisor(s,'their','Other court',1),foreign=advisor(s,'foreign','Foreign',2,true),deceased=advisor(s,'dead','Gone');
 deceased.hp=0;
 assert.deepEqual(successionAdvisors(s,old).map(n=>n.id),[kingdom.id]);
 for(const id of [rival.id,foreign.id,deceased.id,'__proto__'])assert.equal(applyRealm(s,2,{action:'succession',choice:'advisor',id}).ok,false);
 assert.equal(applyRealm(s,2,{action:'revive'}).ok,false);
 const save=JSON.parse(JSON.stringify(s));const before=save.seed;
 assert(applyRealm(save,2,{action:'succession',choice:'advisor',id:kingdom.id}).ok);
 const now=save.players[2];assert.equal(now.id,'p2');assert.equal(now.life,1);assert.equal(now.role,2);assert.equal(now.hp,72);
 assert.equal(now.mana,60);assert.equal(now.stamina,55);assert.equal(now.name,'Ronan');assert.equal(now.x,kingdom.x);assert.equal(now.y,kingdom.y);
 assert.equal(now.stats.charisma,6);assert.deepEqual(now.pack,kingdom.pack);assert.equal(now.weapon,'ironSword');
 assert.equal(now.xp,0);assert.deepEqual(now.quests,{});assert(!save.people[kingdom.id]);assert.equal(save.buildings.ours.advisor,undefined);
 assert.equal(save.buildings.ours.owner,2);assert.equal(save.seed,before);assert.deepEqual(save.players[3],JSON.parse(JSON.stringify(other)));
 assert.deepEqual(save.director.towns.ours.roster,[]);assert.equal(save.director.towns.ours.leader,'p2');
 assert.equal(applyRealm(save,2,{action:'succession',choice:'new'}).ok,false);
}
{
 const s=fallen(),before=s.seed;const old=s.players[2];
 assert(applyRealm(s,2,{action:'succession',choice:'new'}).ok);
 const p=s.players[2];assert.notEqual(p,old);assert.equal(s.seed,before);assert.equal(p.life,1);assert(p.hp>0);assert.equal(p.xp,0);
 assert.equal(p.pack.quarterstaff,1);assert.equal(p.pack.gold,undefined);assert(p.pack.food<old.pack.food);
 p.hp=0;assert(applyRealm(s,2,{action:'succession',choice:'new'}).ok);assert.equal(s.players[2].life,2);
}
{
 const s=createRealm(1,5),p=s.players[2];p.hp=.01;p.food=0;p.water=10;
 advanceRealm(s,.24,[2]);
 assert.equal(p.hp,0,'starvation can now end a life');
}
console.log('PASS: death persists across reload; only a living advisor from a founded settlement is eligible, their body and pack transfer once, new character preserves the realm, and starvation can be fatal.');
