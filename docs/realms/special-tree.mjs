// Ranks count toward a letter's own budget. Allocations are immutable arrays so
// clients can replay the same movement rules and cached bonuses cannot go stale.
export const SPECIAL_MAX=60;
const sundry={
 strength:[
 ['Iron Grip','melee',.04,'Deal 4% more melee damage.'],
 ['Balanced Swing','meleeEffort',.06,'Melee attacks use 6% less stamina.'],
 ['Hammer Hand','doorForce',.08,'Melee strikes deal 8% more damage to doors.'],
 ['Hold Fast','impactEffort',.07,'Blocking a hit uses 7% less stamina.'],
 ['Heavy Follow-through','meleeLow',.05,'Deal 5% more melee damage to foes below half health.'],
 ['Steady Posture','meleeArmor',.04,'Take 4% less melee damage.'],
 ['War-tempered','meleeHurt',.06,'Deal 6% more melee damage while below half health.'],
 ['Measured Force','meleeTempo',.05,'Recover 5% faster after melee attacks.'],
 ['Full Draw','rangedFull',.05,'Deal 5% more ranged damage with at least 80 stamina.'],
 ['Earthshaker','quake',2.5,24,'Strike nearby foes in every direction and delay their next attacks.'],
 ['Berserker','fury',10,40,'For 10 seconds, deal 30% more melee damage and recover 20% faster after melee attacks.'],
 ['Shieldbreaker','break',2,30,'Sunder the nearest foe in front of you and drain up to 35 of its guard stamina.']
 ],
 perception:[
 ['Keen Eyes','sight',1,'Reveal one extra tile of fog around you.'],
 ['Still Aim','rangedStill',.05,'Deal 5% more ranged damage when standing still.'],
 ['True Distance','range',.04,'Extend the reach of ranged attacks by 4%.'],
 ['Gap Finder','opening',.05,'Deal 5% more damage against foes at 80% health or higher.'],
 ['Spell Recognition','magicArmor',.04,'Take 4% less magic damage.'],
 ['Patient Archer','rangedTempo',.05,'Recover 5% faster after ranged attacks.'],
 ['Arrow Sense','rangedArmor',.04,'Take 4% less ranged damage.'],
 ['Long Sight','eyeTime',2,'The classic Perception move lasts 2 seconds longer.'],
 ['Far Shot','rangedFar',.06,'Deal 6% more ranged damage at 5 tiles or farther.'],
 ['Eagle Survey','survey',12,36,'Immediately survey 12 extra tiles, then retain the wider sight for 12 seconds.'],
 ['Marked Prey','mark',7,28,'Mark the nearest foe in front of you. All attackers deal 20% more damage to it for 9 seconds.'],
 ['Pinning Volley','pin',7,32,'Hit up to three foes in a forward cone and slow their movement for 5 seconds.']
 ],
 endurance:[
 ['Deep Lungs','sprintEffort',.06,'Sprinting drains 6% less stamina.'],
 ['Field Rations','hunger',.06,'Hunger builds 6% more slowly.'],
 ['Water Discipline','thirst',.06,'Thirst builds 6% more slowly.'],
 ['Slow Breathing','stillRegen',.06,'Recover 6% more stamina while standing still.'],
 ['Tough Constitution','starvation',.08,'Take 8% less damage from starvation and dehydration.'],
 ['Mend Naturally','mend',.12,'Regain 0.12 health per second when well fed and not recently hurt.'],
 ['Hardy Digestion','foodValue',.05,'Food restores 5% more hunger.'],
 ['Efficient Hydration','waterValue',.05,'Drinks restore 5% more thirst.'],
 ['Safe Recovery','bedHeal',.35,'Recover 0.35 health per second while resting in a safe bed.'],
 ['Unbroken Resolve','renew',30,37,'Immediately restore 30 health and 55 stamina.'],
 ['Stone Skin','stone',10,44,'Take 45% less damage from attacks for 10 seconds.'],
 ['Long March','march',16,45,'For 16 seconds, sprinting costs 45% less stamina and hunger and thirst build at half speed.']
 ],
 charisma:[
 ['Gift of Rapport','gift',1,'Personal gifts grant 1 additional favor.'],
 ['Trusted Confidant','questFavor',1,'Completing a resident’s quest grants 1 additional favor.'],
 ['Warm Presence','companyRegen',.06,'Recover 6% more mana near a party member.'],
 ['Shared Resolve','companyArmor',.03,'Take 3% less attack damage near a party member.'],
 ['Field Encourager','rallyTime',2,'The classic Charisma move rallies allies for 2 extra seconds.'],
 ['Trusted Healer','healOther',.06,'Healing spells restore 6% more health to someone other than yourself.'],
 ['Banner Courage','homeArmor',.03,'Take 3% less attack damage on land you own.'],
 ['Words of Comfort','companyMend',.10,'Regain 0.10 health per second near a party member when well fed and not recently hurt.'],
 ['Generous Host','favoriteGift',1,'A gift the resident particularly likes grants 1 extra favor.'],
 ['Battle Standard','banner',14,44,'Boost attack damage by 20% for yourself and nearby allies for 14 seconds.'],
 ['Mercy Circle','mercy',6,42,'Restore 25 health to yourself and nearby injured allies.'],
 ['Rallying Cry','rally',10,35,'Restore 35 stamina and speed up yourself and nearby allies for 10 seconds.']
 ],
 intelligence:[
 ['Clear Mind','manaRegen',.05,'Regenerate 5% more mana.'],
 ['Economical Casting','manaEffort',.06,'Spells consume 6% less mana.'],
 ['Spellcraft','magic',.04,'Deal 4% more spell damage.'],
 ['Measured Casting','magicTempo',.05,'Recover 5% faster after casting attacks.'],
 ['Ward Stitching','ward',.06,'Shield spells absorb 6% more projectile damage.'],
 ['Tempered Flame','fire',.05,'Deal 5% more fire damage.'],
 ['Deep Focus','manaLow',.07,'Regenerate 7% more mana while below 30 mana.'],
 ['Mending Formula','healSelf',.06,'Healing spells restore 6% more health when cast on yourself.'],
 ['Full Reservoir','magicFull',.05,'Deal 5% more spell damage with at least 80 mana.'],
 ['Arcane Burst','burst',3.5,34,'Spend 20 mana to blast nearby foes with fire.'],
 ['Mana Spring','spring',12,45,'Restore 25 mana now and triple mana regeneration for 12 seconds.'],
 ['Aegis','aegis',5,46,'Protect yourself and nearby allies with projectile wards worth at least 45 damage.']
 ],
 agility:[
 ['Light Foot','walk',.04,'Walk 4% faster.'],
 ['Paced Stride','walkRegen',.06,'Recover 6% more stamina while walking.'],
 ['Guarded Steps','guardWalk',.04,'Move 4% faster while blocking.'],
 ['Trail Runner','roadMove',.04,'Move 4% faster on roads.'],
 ['Wilderness Step','wildMove',.04,'Move 4% faster off roads.'],
 ['Short Burst','runFull',.04,'Move 4% faster while sprinting with at least 80 stamina.'],
 ['Relaxed Guard','guardEffort',.06,'Holding your guard drains 6% less stamina.'],
 ['Fleet-footed','fleetTime',2,'The classic Agility move lasts 2 seconds longer.'],
 ['Quick Recovery','emptyRegen',.06,'Recover 6% more stamina while below 20 stamina.'],
 ['Windrunner','wind',8,35,'Move 30% faster for 8 seconds without going through obstacles.'],
 ['Evasive Rhythm','evade',8,43,'Take 55% less damage from ranged hits for 8 seconds.'],
 ['Blade Dance','dance',8,38,'Recover 35% faster after melee attacks and spend 30% less stamina on swings for 8 seconds.']
 ],
 luck:[
 ['Lucky Lessons','xp',.04,'Gain 4% more experience.'],
 ['Fortune Favors','critical',.05,'Fortune critical hits deal 5% more damage.'],
 ['Silver Lining','dangerArmor',.04,'Take 4% less attack damage below 30% health.'],
 ['Fortune Held','fortuneTime',3,'Your classic Luck move stays ready for 3 extra seconds.'],
 ['Scrappy Finish','finish',.04,'Deal 4% more attack damage to foes below 25% health.'],
 ['Lucky Escape','nearDeathMove',.05,'Move 5% faster below 30 health.'],
 ['Lucky Find','lootGold',.06,'A 6% seeded chance that a hostile drops one extra gold when you defeat it.'],
 ['Turn of Chance','luckRegen',.06,'Recover 6% more stamina while a Fortune critical is ready.'],
 ['Daring Strike','emptyPower',.04,'Deal 4% more attack damage below 25 stamina.'],
 ['Loaded Dice','dice',10,37,'Your next three weapon attacks within 10 seconds are Fortune criticals.'],
 ['Borrowed Time','borrow',10,52,'Survive one otherwise fatal attack at 1 health within 10 seconds.'],
 ['Fortunate Reversal','reversal',22,42,'Restore 22 health and reset all seven original SPECIAL move cooldowns.']
 ]
};
export const SPECIAL_TREES=Object.freeze(Object.fromEntries(Object.entries(sundry).map(([stat,rows])=>[stat,Object.freeze(rows.map((r,i)=>
 Object.freeze({id:stat+'-'+(i+1),stat,tier:Math.floor(i/3),name:r[0],effect:r[1],amount:r[2],cooldown:i>=9?r[3]:0,description:r.at(-1)}))) ])));
const specialIndex=Object.fromEntries(Object.values(SPECIAL_TREES).flat().map(n=>[n.id,n]));
export function specialNode(id){return typeof id==='string'&&Object.hasOwn(specialIndex,id)?specialIndex[id]:null;}
export function specialRank(p,stat){const n=p?.stats?.[stat];return Number.isFinite(n)?Math.min(SPECIAL_MAX,Math.max(1,Math.floor(n))):1;}
// Keep older combat/gear balance: further investment chiefly funds perks.
export const legacySpecialRank=(p,stat)=>Math.min(10,specialRank(p,stat));
const specialCache=new WeakMap(),noSpecial=Object.freeze({});
function chosenSpecial(p){
 const ids=p?.specialPicks;if(!Array.isArray(ids))return noSpecial;
 let picks=specialCache.get(ids);
 if(!picks){
  const nodes=new Set(),effects={};
  for(const id of ids.slice(0,84)){const n=specialNode(id);if(n&&!nodes.has(id)){nodes.add(id);if(!n.cooldown)effects[n.effect]=n.amount;}}
  picks={nodes,effects};specialCache.set(ids,picks);
 }
 return picks;
}
export function ownsSpecial(p,id){return chosenSpecial(p).nodes?.has(id)??false;}
export function specialBuff(p,key){return chosenSpecial(p).effects?.[key]??0;}
export function specialBranch(p,stat){
 const nodes=Object.hasOwn(SPECIAL_TREES,stat)?SPECIAL_TREES[stat]:[],counts=[0,0,0,0];
 for(const n of nodes)if(ownsSpecial(p,n.id))counts[n.tier]++;
 const bank=Math.max(0,Math.floor(specialRank(p,stat)/5)-counts.reduce((a,b)=>a+b,0));
 return {nodes,counts,bank};
}
export function chooseSpecial(p,id){
 const n=specialNode(id);if(!n)return 'Choose an upgrade from your SPECIAL tree.';
 const {counts,bank}=specialBranch(p,n.stat);
 if(ownsSpecial(p,id))return 'You already know that upgrade.';
 if(n.tier>0&&!counts[n.tier-1])return 'Learn an upgrade in the previous row first.';
 if(bank<1)return 'Earn another 5 ranks in that letter for a sub-point.';
 p.specialPicks=[...(Array.isArray(p.specialPicks)?p.specialPicks:[]),id];
 return null;
}
export function equippedSpecial(p){
 return Array.from({length:3},(_,i)=>{const id=p?.specialSlots?.[i],n=specialNode(id);return n?.cooldown&&ownsSpecial(p,id)?id:null;});
}
export function assignSpecialSlot(p,id,slot){
 if(!Number.isInteger(slot)||slot<0||slot>2)return 'Choose a move slot from 1 to 3.';
 if(id!==null&&(!specialNode(id)?.cooldown||!ownsSpecial(p,id)))return 'Learn that final-tier move before equipping it.';
 const slots=equippedSpecial(p).map(i=>i===id?null:i);slots[slot]=id;p.specialSlots=slots;return null;
}
