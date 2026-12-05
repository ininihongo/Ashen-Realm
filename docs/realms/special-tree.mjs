// Ranks count toward a letter's own budget. Allocations are immutable arrays so
// clients can replay the same movement rules and cached bonuses cannot go stale.
export const SPECIAL_MAX=90;
export const SPECIAL_TIER_SIZES=Object.freeze([3,5,7,3]);
const sundry={
 strength:[
 ['Iron Grip','melee',.04,'Deal 4% more melee damage.'],
 ['Balanced Swing','meleeEffort',.06,'Melee attacks use 6% less stamina.'],
 ['Hammer Hand','doorForce',.08,'Melee strikes deal 8% more damage to doors.'],
 ['Hold Fast','impactEffort',.08,'Blocking a hit uses 8% less stamina.'],
 ['Heavy Follow-through','meleeLow',.08,'Deal 8% more melee damage to foes below half health.'],
 ['Steady Posture','meleeArmor',.07,'Take 7% less melee damage.'],
 ['War-tempered','meleeHurt',.1,'Deal 10% more melee damage while below half health.'],
 ['Measured Force','meleeTempo',.1,'Recover 10% faster after melee attacks.'],
 ['Full Draw','rangedFull',.1,'Deal 10% more ranged damage with at least 80 stamina.'],
 ['Earthshaker','quake',2.5,24,'Strike nearby foes in every direction and delay their next attacks.'],
 ['Berserker','fury',10,40,'For 10 seconds, deal 30% more melee damage and recover 20% faster after melee attacks.'],
 ['Shieldbreaker','break',2,30,'Sunder the nearest foe in front of you and drain up to 35 of its guard stamina.']
 ],
 perception:[
 ['Keen Eyes','sight',1,'Reveal one extra tile of fog around you.'],
 ['Still Aim','rangedStill',.05,'Deal 5% more ranged damage when standing still.'],
 ['True Distance','range',.04,'Extend the reach of ranged attacks by 4%.'],
 ['Gap Finder','opening',.08,'Deal 8% more damage against foes at 80% health or higher.'],
 ['Spell Recognition','magicArmor',.08,'Take 8% less magic damage.'],
 ['Patient Archer','rangedTempo',.08,'Recover 8% faster after ranged attacks.'],
 ['Arrow Sense','rangedArmor',.1,'Take 10% less ranged damage.'],
 ['Long Sight','eyeTime',4,'The classic Perception move lasts 4 seconds longer.'],
 ['Far Shot','rangedFar',.12,'Deal 12% more ranged damage at 5 tiles or farther.'],
 ['Eagle Survey','survey',12,36,'Immediately survey 12 extra tiles, then retain the wider sight for 12 seconds.'],
 ['Marked Prey','mark',7,28,'Mark the nearest foe in front of you. All attackers deal 20% more damage to it for 9 seconds.'],
 ['Pinning Volley','pin',7,32,'Hit up to three foes in a forward cone and slow their movement for 5 seconds.']
 ],
 endurance:[
 ['Deep Lungs','sprintEffort',.06,'Sprinting drains 6% less stamina.'],
 ['Field Rations','hunger',.06,'Hunger builds 6% more slowly.'],
 ['Water Discipline','thirst',.06,'Thirst builds 6% more slowly.'],
 ['Slow Breathing','stillRegen',.08,'Recover 8% more stamina while standing still.'],
 ['Tough Constitution','starvation',.08,'Take 8% less damage from starvation and dehydration.'],
 ['Mend Naturally','mend',.2,'Regain 0.2 health per second when well fed and not recently hurt.'],
 ['Hardy Digestion','foodValue',.1,'Food restores 10% more hunger.'],
 ['Efficient Hydration','waterValue',.1,'Drinks restore 10% more thirst.'],
 ['Safe Recovery','bedHeal',.5,'Recover 0.5 health per second while resting in a safe bed.'],
 ['Unbroken Resolve','renew',30,37,'Immediately restore 30 health and 55 stamina.'],
 ['Stone Skin','stone',10,44,'Take 45% less damage from attacks for 10 seconds.'],
 ['Long March','march',16,45,'For 16 seconds, sprinting costs 45% less stamina and hunger and thirst build at half speed.']
 ],
 charisma:[
 ['Gift of Rapport','gift',1,'Personal gifts grant 1 additional favor.'],
 ['Trusted Confidant','questFavor',1,'Completing a resident’s quest grants 1 additional favor.'],
 ['Warm Presence','companyRegen',.06,'Recover 6% more mana near a party member.'],
 ['Shared Resolve','companyArmor',.07,'Take 7% less attack damage near a party member.'],
 ['Field Encourager','rallyTime',4,'The classic Charisma move rallies allies for 4 extra seconds.'],
 ['Trusted Healer','healOther',.08,'Healing spells restore 8% more health to someone other than yourself.'],
 ['Banner Courage','homeArmor',.1,'Take 10% less attack damage on land you own.'],
 ['Words of Comfort','companyMend',.2,'Regain 0.2 health per second near a party member when well fed and not recently hurt.'],
 ['Generous Host','favoriteGift',2,'A gift the resident particularly likes grants 2 extra favor.'],
 ['Battle Standard','banner',14,44,'Boost attack damage by 20% for yourself and nearby allies for 14 seconds.'],
 ['Mercy Circle','mercy',6,42,'Restore 25 health to yourself and nearby injured allies.'],
 ['Rallying Cry','rally',10,35,'Restore 35 stamina and speed up yourself and nearby allies for 10 seconds.']
 ],
 intelligence:[
 ['Clear Mind','manaRegen',.05,'Regenerate 5% more mana.'],
 ['Economical Casting','manaEffort',.06,'Spells consume 6% less mana.'],
 ['Spellcraft','magic',.04,'Deal 4% more spell damage.'],
 ['Measured Casting','magicTempo',.08,'Recover 8% faster after casting attacks.'],
 ['Ward Stitching','ward',.08,'Shield spells absorb 8% more projectile damage.'],
 ['Tempered Flame','fire',.08,'Deal 8% more fire damage.'],
 ['Deep Focus','manaLow',.1,'Regenerate 10% more mana while below 30 mana.'],
 ['Mending Formula','healSelf',.1,'Healing spells restore 10% more health when cast on yourself.'],
 ['Full Reservoir','magicFull',.1,'Deal 10% more spell damage with at least 80 mana.'],
 ['Arcane Burst','burst',3.5,34,'Spend 20 mana to blast nearby foes with fire.'],
 ['Mana Spring','spring',12,45,'Restore 25 mana now and triple mana regeneration for 12 seconds.'],
 ['Aegis','aegis',5,46,'Protect yourself and nearby allies with projectile wards worth at least 45 damage.']
 ],
 agility:[
 ['Light Foot','walk',.04,'Walk 4% faster.'],
 ['Paced Stride','walkRegen',.06,'Recover 6% more stamina while walking.'],
 ['Guarded Steps','guardWalk',.05,'Move 5% faster while blocking.'],
 ['Trail Runner','roadMove',.08,'Move 8% faster on roads.'],
 ['Wilderness Step','wildMove',.08,'Move 8% faster off roads.'],
 ['Short Burst','runFull',.04,'Move 4% faster while sprinting with at least 80 stamina.'],
 ['Relaxed Guard','guardEffort',.1,'Holding your guard drains 10% less stamina.'],
 ['Fleet-footed','fleetTime',4,'The classic Agility move lasts 4 seconds longer.'],
 ['Quick Recovery','emptyRegen',.1,'Recover 10% more stamina while below 20 stamina.'],
 ['Windrunner','wind',8,35,'Move 30% faster for 8 seconds without going through obstacles.'],
 ['Evasive Rhythm','evade',8,43,'Take 55% less damage from ranged hits for 8 seconds.'],
 ['Blade Dance','dance',8,38,'Recover 35% faster after melee attacks and spend 30% less stamina on swings for 8 seconds.']
 ],
 luck:[
 ['Lucky Lessons','xp',.04,'Gain 4% more experience.'],
 ['Fortune Favors','critical',.05,'Fortune critical hits deal 5% more damage.'],
 ['Silver Lining','dangerArmor',.04,'Take 4% less attack damage below 30% health.'],
 ['Fortune Held','fortuneTime',5,'Your classic Luck move stays ready for 5 extra seconds.'],
 ['Scrappy Finish','finish',.08,'Deal 8% more attack damage to foes below 25% health.'],
 ['Lucky Escape','nearDeathMove',.08,'Move 8% faster below 30 health.'],
 ['Lucky Find','lootGold',.1,'A 10% seeded chance that a hostile drops one extra gold when you defeat it.'],
 ['Turn of Chance','luckRegen',.1,'Recover 10% more stamina while a Fortune critical is ready.'],
 ['Daring Strike','emptyPower',.1,'Deal 10% more attack damage below 25 stamina.'],
 ['Loaded Dice','dice',10,37,'Your next three weapon attacks within 10 seconds are Fortune criticals.'],
 ['Borrowed Time','borrow',10,52,'Survive one otherwise fatal attack at 1 health within 10 seconds.'],
 ['Fortunate Reversal','reversal',22,42,'Restore 22 health and reset all seven original SPECIAL move cooldowns.']
 ]
};
// New nodes append IDs 13–18 to preserve all learned nodes and move slots.
const tierExtras={
 strength:[
 ['Fresh Steel','meleeFresh',.08,'Deal 8% more melee damage while above 85% health.'],
 ['Blacksmith’s Grip','axeForce',.08,'Deal 8% more damage with axes.'],
 ['Battering Ram','fortForce',.12,'Deal 12% more damage to defensive towers with melee strikes.'],
 ['Hammer Rhythm','fullTempo',.10,'Recover 10% faster from melee attacks while above 75 stamina.'],
 ['Fierce Reprisal','meleeReprisal',.12,'Deal 12% more melee damage for 4 seconds after taking a hit.'],
 ['Unyielding Grip','lowMeleeEffort',.12,'Melee swings cost 12% less stamina when below 30 stamina.']
 ],
 perception:[
 ['Close Aim','rangedClose',.08,'Deal 8% more ranged damage within 3 tiles.'],
 ['Bolt Reader','boltForce',.08,'Deal 8% more damage with crossbows.'],
 ['Track the Mark','markedForce',.12,'Deal 12% more ranged damage against foes marked by Marked Prey.'],
 ['Dusk Eyes','nightSight',2,'Reveal two extra tiles of fog at night.'],
 ['Warden’s Optics','eyeRange',.12,'Extend ranged weapon reach by an additional 12% while Eagle Eye is active.'],
 ['High Ground','highShot',.12,'Deal 12% more ranged damage from higher ground or an upper floor.']
 ],
 endurance:[
 ['Trail Hydration','runThirst',.08,'Thirst builds 8% more slowly while sprinting.'],
 ['Cold Water','drinkTired',.08,'Drinks restore 8% more thirst when tired, below 40 stamina.'],
 ['Rested Metabolism','bedNeed',.12,'Hunger and thirst build 12% more slowly while resting in a bed.'],
 ['Steel Stomach','lowFood',.12,'Hunger builds 12% more slowly when below 30 food.'],
 ['Desert Conditioning','lowWater',.12,'Thirst builds 12% more slowly when below 30 water.'],
 ['Survival Instinct','starveStamina',.12,'Regenerate 12% more stamina while starving or dehydrated.']
 ],
 charisma:[
 ['Common Cause','supplyGift',1,'Gifting wood or fiber to a resident earns one additional favor.'],
 ['Field Fellowship','companyStamina',.08,'Recover 8% more stamina near a party member.'],
 ['Earned Esteem','lowFavorQuest',3,'Finish a resident’s quest while below 35 favor with them to earn 3 extra favor.'],
 ['Hard-Won Trust','lowFavorGift',3,'Give a gift while below 25 favor with a resident to earn 3 extra favor.'],
 ['Hold the Banner','bannerResist',.12,'Take 12% less attack damage while under your Battle Standard buff.'],
 ['Stand Together','rallyDamage',.12,'Deal 12% more attack damage while rallied.']
 ],
 intelligence:[
 ['Quiet Study','indoorMana',.08,'Regenerate 8% more mana indoors.'],
 ['Warding Lore','wardMeleeArmor',.08,'While a projectile ward is active, take 8% less melee damage.'],
 ['Last Incantation','lowManaCost',.12,'Cast for 12% less mana while below 35 mana.'],
 ['Lance Focus','lanceForce',.12,'Deal 12% more damage with Aether Lance.'],
 ['Long Channel','magicRange',.10,'Extend the range of offensive spell projectiles by 10%.'],
 ['Solitary Focus','arcaneMana',.12,'Regenerate 12% more mana while Arcane Surge is waiting to empower a spell.']
 ],
 agility:[
 ['Woodland Feet','forestFeet',.08,'Move 8% faster over forest terrain.'],
 ['Spring Step','lightSprint',.08,'Sprint 8% faster while not wearing armor.'],
 ['Surefooted','snowFeet',.12,'Move 12% faster over snow-covered land.'],
 ['Ford Runner','riverFeet',.12,'Move 12% faster while crossing a river off its bridge.'],
 ['Retreat Tempo','walkingWounded',.12,'Move 12% faster for 4 seconds after taking a hit.'],
 ['Guard Recovery','guardRegen',.12,'Regain 12% more stamina for 4 seconds after successfully blocking a hit.']
 ],
 luck:[
 ['Narrow Escape','fortuneArmor',.08,'Take 8% less attack damage while a Fortune critical is ready.'],
 ['Lucky Break','staminaOnKill',2,'Recover 2 stamina after defeating a hostile.'],
 ['Lucky Draught','luckyDrink',.12,'Drinks restore 12% more thirst while a Fortune critical is ready.'],
 ['Hard Lesson','killXP',.12,'Earn 12% more experience for personally defeating hostiles.'],
 ['Streak of Fortune','diceForce',.12,'Deal 12% more damage while Loaded Dice is active.'],
 ['Glint of Gold','goldEcho',.12,'A separate 12% chance that a hostile drops one extra gold when you defeat it.']
 ]
};

const specialTierOrder=[[1,2,3],[4,5,6,13,14],[7,8,9,15,16,17,18],[10,11,12]];
export const SPECIAL_TREES=Object.freeze(Object.fromEntries(Object.entries(sundry).map(([stat,original])=>{
 const rows=[...original,...tierExtras[stat]];
 return [stat,Object.freeze(specialTierOrder.flatMap((ids,tier)=>ids.map(index=>{
  const r=rows[index-1];
  return Object.freeze({id:stat+'-'+index,stat,tier,name:r[0],effect:r[1],amount:r[2],cooldown:tier===3?r[3]:0,description:r.at(-1)});
 })))];
})));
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
  for(const id of ids.slice(0,126)){const n=specialNode(id);if(n&&!nodes.has(id)){nodes.add(id);if(!n.cooldown)effects[n.effect]=n.amount;}}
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
