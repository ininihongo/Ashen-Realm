import assert from 'node:assert/strict';
import {createRealm,enableDirector,applyRealm,advanceRealm,realmGuest,realmCommissionSeconds} from './public/realms/sim.mjs';
import {GEAR,WEAPONS} from './public/realms/rules.mjs';
import {GEAR_BLUEPRINTS,GEAR_PARTS,GEAR_RUNES,generateGearPart,gearCraftRank,gearStats,gearBuild} from './public/realms/gear.mjs';

const start=(seed=552)=>{
 const s=createRealm(seed,3),d=enableDirector(s,{combat:true}),p=s.players[2];
 s.localDialogue=true;d.nextEvent=1e8;
 p.pack={wood:500,stone:500,ore:500,crystal:500,fiber:500,food:50,water:50,gold:500,quarterstaff:1,bolts:5};
 s.buildings.forge={id:'forge',type:'smith',x:0,y:0,radius:1.2,hp:100,stock:{},qualities:{},queue:[],flag:'town'};
 return {s,p,b:s.buildings.forge,inside(){Object.assign(p,{inside:'forge',x:0,y:0,houseHeight:0});}};
};
const cmd=(s,a,ok=true)=>{const res=applyRealm(s,2,a);assert.equal(res.ok,ok,res.message);return res;};
const fixture=(kind,rarity,id)=>gearBuild(kind,GEAR_BLUEPRINTS[kind].slots.map((slot,i)=>generateGearPart(slot,rarity,.6,'gear-800-'+(20+i+(kind.length*20)))),id);
const names=Object.keys(GEAR);
assert.deepEqual(Object.keys(GEAR_BLUEPRINTS).sort(),names.sort());
for(const kind of names){
 const common=fixture(kind,0,'gear-800-5'),master=fixture(kind,4,'gear-800-6');
 assert(common&&master);
 assert(master.maxDurability>common.maxDurability);
 assert.equal(common.sockets.length,1);assert.equal(master.sockets.length,3);
 const stat=GEAR[kind].slot==='weapon'?'damage':GEAR[kind].slot==='armor'?'defense':'yield';
 assert(gearStats(master)[stat]>gearStats(common)[stat],kind+' feels better with better components');
}
{
 const f=start(),{s,p}=f;
 cmd(s,{action:'gearPart',id:'forge',part:'blade'},false);
 f.inside();
 cmd(s,{action:'forge',id:'forge',item:'sword',self:true},false);
 cmd(s,{action:'gearPart',id:'forge',part:'__proto__'},false);
 assert(!p.gearParts);
 const parts=[];
 for(const part of GEAR_BLUEPRINTS.sword.slots){
  const materials={...p.pack};
  cmd(s,{action:'gearPart',id:'forge',part,rarity:4});
  const a=Object.values(p.gearParts).at(-1);assert(a.rarity<=1,'an unpracticed apprentice cannot request Master rolls');
  parts.push(a.id);assert.equal(p.gearSkills[part],1);
  for(const [k,n] of Object.entries(GEAR_PARTS[part].cost))assert.equal(p.pack[k],materials[k]-n);
 }
 cmd(s,{action:'gearAssemble',id:'forge',kind:'sword',parts:parts.slice().reverse()},false);
 cmd(s,{action:'gearAssemble',id:'forge',kind:'sword',parts:[parts[0],parts[0],parts[2]]},false);
 assert.equal(Object.keys(p.gearParts).length,3);
 cmd(s,{action:'gearAssemble',id:'forge',kind:'sword',parts});
 const item=Object.values(p.gearItems)[0];assert.deepEqual(Object.keys(p.gearParts),[]);
 assert.equal(p.pack.sword,undefined,'instances and legacy commodity stacks stay separate');
 assert.deepEqual(item.parts.map(x=>x.id),parts);
 const before=gearStats(item).damage;
 cmd(s,{action:'gearRune',id:'forge',rune:'ember'});
 cmd(s,{action:'gearSocket',id:'forge',gear:item.id,rune:'ward',socket:0},false);
 cmd(s,{action:'gearSocket',id:'forge',gear:item.id,rune:'ember',socket:0});
 assert.equal(p.gearRunes.ember,undefined);
 assert.equal(gearStats(item).damage,before+3);
 cmd(s,{action:'gearEquip',gear:item.id});
 assert.equal(p.weapon,'sword');
 Object.assign(p,{x:8,y:0,inside:null,aimX:1,aimY:0});s.nodes['8,0']={kind:'clear'};s.nodes['9,0']={kind:'clear'};
 const enemy=s.foes.foe={id:'foe',x:9,y:0,x0:9,y0:0,hp:60,maxHp:60,event:'still',tier:1,creature:'Dummy',pack:{},buffs:{}};
 const beforeWear=item.durability;cmd(s,{action:'attack'});
 assert.equal(p.combat.w.damage,before+3);assert.equal(item.durability,beforeWear-1);
 assert.equal(enemy.hp,60);
 advanceRealm(s,.3,[]);assert(enemy.hp<60);
 p.combat=null;p.nextHit=0;item.durability=0;
 cmd(s,{action:'attack'},false);
 f.inside();cmd(s,{action:'gearRepair',id:'forge',gear:item.id});assert.equal(item.durability,item.maxDurability);
 const saved=JSON.parse(JSON.stringify(s)),q=realmGuest(saved,3,saved.players[2]);
 assert.deepEqual(q.gearItems,p.gearItems);assert.deepEqual(q.gearEquipped,p.gearEquipped);assert.equal(q.weapon,'sword');
 const spoof=structuredClone(p);spoof.gearItems[item.id].parts[0].potency=9999;
 assert.equal(realmGuest(saved,4,spoof).gearItems,undefined);
 cmd(s,{action:'gearSalvage',id:'forge',gear:item.id},false);
 cmd(s,{action:'equip',item:'quarterstaff'});assert.notEqual(p.gearEquipped.weapon,item.id);
 cmd(s,{action:'gearSalvage',id:'forge',gear:item.id});
 assert.equal(p.gearItems[item.id],undefined);
}
{
 const f=start(394),{s,p}=f;f.inside();p.stats.strength=7;p.gearSkills={blade:30};
 assert(gearCraftRank(p,'blade')>=9);assert(gearCraftRank(p,'guard')<3);
 for(let i=0;i<20;i++)cmd(s,{action:'gearPart',id:'forge',part:'blade'});
 const trials=Object.values(p.gearParts);
 assert(trials.some(x=>x.rarity===4));assert(new Set(trials.map(x=>x.potency)).size>3);
 assert(trials.filter(x=>x.rarity===4).every(m=>trials.filter(x=>x.rarity<4).every(n=>m.durability>n.durability&&m.potency>n.potency)));
}
{
 const f=start(),{s,p}=f;
 const pick=fixture('pick',4,'gear-800-41'),shovel=fixture('shovel',4,'gear-800-42'),armor=fixture('armor',4,'gear-800-43');
 p.gearItems=Object.fromEntries([pick,shovel,armor].map(i=>[i.id,i]));
 f.inside();
 for(const [entry,rune,stat,bonus] of [[pick,'harvest','yield',1],[armor,'ward','defense',2],[shovel,'temper','maxDurability',18]]){
  const value=gearStats(entry)[stat];
  assert(GEAR_RUNES[rune]);
  cmd(s,{action:'gearRune',id:'forge',rune});
  cmd(s,{action:'gearSocket',id:'forge',gear:entry.id,rune,socket:0});
  assert.equal(gearStats(entry)[stat],value+bonus);
 }
 for(const item of [pick,shovel,armor])cmd(s,{action:'gearEquip',gear:item.id});
 Object.assign(p,{x:6.5,y:.5,inside:null});
 s.nodes['6,0']={kind:'stone'};
 const stone=p.pack.stone;cmd(s,{action:'gather',target:'6,0'});
 assert.equal(p.pack.stone,stone+1,'stone nodes yield exactly one per click even with a runed pick');
 assert.equal(pick.durability,pick.maxDurability-1);
 const stamina=p.stamina,dirt=p.pack.dirt??0;
 cmd(s,{action:'earth',mode:'dig',x:6,y:0});
 assert.equal(p.pack.dirt,dirt+1);assert(p.stamina>=stamina-2);
 assert.equal(shovel.durability,shovel.maxDurability-1);
 s.nodes['7,0']={kind:'clear'};
 const attacker=s.foes.foe={id:'foe',x:7.48,y:.5,x0:7.48,y0:.5,hp:90,maxHp:90,tier:1,creature:'Test foe',pack:{},buffs:{},nextHit:0,stamina:100,mana:100};
 advanceRealm(s,.65,[]);
 assert.equal(armor.durability,armor.maxDurability-1);
 assert(p.hp<100&&attacker.hp===90);
}
{
 const f=start(),{s,p,b}=f;f.inside();
 cmd(s,{action:'gearCommission',id:b.id,kind:'wand'},false);
 const smith=s.people.smith={id:'smith',name:'Smith',x:b.x-.5,y:b.y-.3,inside:b.id,hp:100,job:b.id,settled:true,mealUntil:1e8,mode:'resident',pack:{},quality:{},flag:'town'};
 s.buildings.town={id:'town',type:'flag',flag:'town',x:4,y:0,radius:.72,hp:100,stock:{}};
 cmd(s,{action:'gearCommission',id:b.id,kind:'wand'});
 const [order]=b.queue;assert(order.parts.length===0);
 cmd(s,{action:'gearClaim',id:b.id,order:order.id},false);
 // Worker uses its normal work step and creates staged Master components.
 order.progress=realmCommissionSeconds(s)*.52;
 advanceRealm(s,.25,[]);
 assert(order.parts.length>0&&b.queue.length===1);
 order.progress=realmCommissionSeconds(s)-.06;
 advanceRealm(s,.25,[]);
 assert.equal(b.queue.length,0,'forge worker assembles after making every component');
 const finished=b.gearOrders[order.id].item;
 assert.equal(finished.rarity,4);assert(finished.parts.every(q=>q.rarity===4));
 f.inside();const other=realmGuest(s,3);Object.assign(other,{x:0,y:0,inside:b.id});s.players[3]=other;
 assert(!applyRealm(s,3,{action:'gearClaim',id:b.id,order:order.id}).ok);
 cmd(s,{action:'gearClaim',id:b.id,order:order.id});
 cmd(s,{action:'gearClaim',id:b.id,order:order.id},false);
 assert.equal(p.gearItems[finished.id],finished);
}
console.log('PASS: modular blueprints, randomized skill-rarity parts, no resource-only shortcuts, real combat/defense/gathering, rune sockets, wear and repair, NPC commissions, profile transfers.');
{
 const f=start(),{s,p}=f;
 const weapon=fixture('sword',3,'gear-800-65'),deployed=fixture('ballista',4,'gear-800-66');
 p.gearItems={[weapon.id]:weapon,[deployed.id]:deployed};
 cmd(s,{action:'gearEquip',gear:weapon.id});
 Object.assign(p,{x:7.5,y:.5,aimX:1,aimY:0});
 for(let i=6;i<=10;i++)s.nodes[i+',0']={kind:'clear'};
 s.foes.hostile={id:'hostile',x:8.49,y:.5,x0:8.49,y0:.5,hp:90,maxHp:90,tier:1,creature:'Test foe',pack:{},buffs:{},nextHit:0,stamina:100,mana:100};
 const prev=weapon.durability;
 cmd(s,{action:'guard',held:true});assert.equal(weapon.durability,prev,'raising a guard does not cause wear');
 advanceRealm(s,.65,[]);assert.equal(p.hp,100);assert.equal(weapon.durability,prev-1,'a guard that stops a hit wears the weapon');
 cmd(s,{action:'guard',held:false});delete s.foes.hostile;
 cmd(s,{action:'deploy',gear:deployed.id});
 const gun=Object.values(s.ballistae)[0];assert(gun.gearItem===deployed);assert.equal(p.gearItems[deployed.id],undefined);
 const previous=deployed.durability;
 cmd(s,{action:'attack'});
 assert.equal(p.combat.w.damage,gearStats(deployed).damage);
 assert.equal(deployed.durability,previous-1);
 advanceRealm(s,.5,[]);assert.equal(s.shots[0].k,'ballista');
 cmd(s,{action:'ballista',id:gun.id,mode:'pack'});assert.equal(p.gearItems[deployed.id].durability,previous-1);
 const source=JSON.stringify(p),guest=realmGuest(s,3,JSON.parse(source));
 assert.deepEqual(guest.gearItems,p.gearItems);guest.gearItems[weapon.id].durability=0;
 assert.equal(JSON.stringify(p),source,'transfer never changes the source hero');
}
console.log('PASS: actual guard and deployed ballista wear, value-preserving pack-up, immutable transfer.');
