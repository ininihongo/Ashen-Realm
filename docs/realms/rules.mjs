import {INDUSTRY_ITEMS} from './industry.mjs';
export const STATS={
 strength:['Strength','Mighty Blow','A melee strike that hits nearby foes.'],
 perception:['Perception','Eagle Eye','Expose terrain farther away and extend your next ranged shot.'],
 endurance:['Endurance','Second Wind','Recover health and stamina.'],
 charisma:['Charisma','Rally','Heal and hasten nearby party members.'],
 intelligence:['Intelligence','Arcane Surge','Restore mana and empower your next spell.'],
 agility:['Agility','Fleet Step','Move faster for a short time.'],
 luck:['Luck','Fortune','Your next strike is a critical hit.']
};
export const WEAPONS={
 quarterstaff:{name:'Quarterstaff',line:'melee',range:1.6,damage:12,time:.65,stat:'agility',cost:{wood:3}},
 axe:{name:'Iron axe',line:'melee',range:1.2,damage:19,time:.88,stat:'strength',cost:{wood:2,ore:2}},
 sword:{name:'Longsword',line:'melee',range:1.45,damage:17,time:.69,stat:'strength',cost:{wood:1,ore:3}},
 gauntlet:{name:'Iron knuckles',line:'melee',range:.95,damage:10,time:.33,stat:'endurance',cost:{ore:2}},
 bow:{name:'Longbow',line:'ranged',range:10,damage:14,time:.75,stat:'agility',cost:{wood:4,fiber:2},ammo:'arrows'},
 crossbow:{name:'Crossbow',line:'ranged',range:13,damage:23,time:1.45,stat:'perception',cost:{wood:4,ore:2,fiber:1},ammo:'bolts'},
 ballista:{name:'Mini-ballista',line:'ranged',range:19,damage:47,time:2.8,stat:'perception',cost:{wood:10,ore:5,fiber:3},ammo:'bolts'},
 wand:{name:'Willow wand',line:'magic',range:8,damage:16,time:.63,stat:'intelligence',cost:{wood:2,crystal:1},mana:6},
 spellstaff:{name:'Runed staff',line:'magic',range:12,damage:26,time:1.3,stat:'intelligence',cost:{wood:5,crystal:3},mana:14},
 book:{name:'Grimoire',line:'magic',range:9,damage:19,time:1.12,stat:'intelligence',cost:{fiber:6,crystal:2,ore:1},mana:10}
};
export const GEAR={
 ...Object.fromEntries(Object.entries(WEAPONS).map(([k,v])=>[k,{...v,slot:'weapon'}])),
 armor:{name:'Mail armor',slot:'armor',stat:'endurance',cost:{ore:5,fiber:2},defense:6},
 leathers:{name:'Ranger leathers',slot:'armor',stat:'agility',cost:{fiber:6,wood:2},defense:3},
 robes:{name:'Runespun robes',slot:'armor',stat:'intelligence',cost:{fiber:6,crystal:2},defense:4},
 hatchet:{name:'Forester’s hatchet',slot:'tool',stat:'strength',cost:{wood:2,ore:1}},
 pick:{name:'Miner’s pick',slot:'tool',stat:'strength',cost:{wood:2,ore:2}},
 shovel:{name:'Iron shovel',slot:'tool',stat:'endurance',cost:{wood:2,ore:1}}
};
export const REALM_SPELLS={
 ember:{element:'fire',name:'Ember Orb',scroll:'scrollEmber',price:9,mana:13,range:8,damage:20,time:1.05,blast:1.10,speed:7.5,description:'A slow fire orb that bursts on impact. Keep allies clear.'},
 lance:{name:'Aether Lance',scroll:'scrollLance',price:16,mana:16,range:12,damage:23,time:1.10,blast:0,speed:12,description:'A precise bolt with no splash damage.'}
};
export const MATERIALS=['wood','stone','dirt','ore','crystal','fiber','food','water','seed','gold','arrows','bolts',...Object.keys(INDUSTRY_ITEMS),...Object.values(REALM_SPELLS).map(v=>v.scroll)];
export const COMMODITIES=[...MATERIALS,...Object.keys(GEAR)];
export const BUILD={
 flag:['Claim flag',{wood:8,stone:4},.72],
 tent:['Tent',{wood:4,fiber:3},.95,1],
 hovel:['Hovel',{wood:9,stone:4},1.05,2],
 house:['House',{wood:15,stone:9},1.2,4],
 home:['Home',{wood:19,stone:15},1.3,6],
 gatherer:['Gatherer',{wood:6,stone:3},1.30],
 well:['Well',{wood:6,stone:10},.78],
 lumber:['Lumberyard',{wood:8,stone:3},1.25],
 mine:['Mineshaft',{wood:8,stone:5},1.15],
 store:['Storehouse',{wood:7,stone:4},1.2],
 builder:['Construction Hut',{wood:6,stone:3,fiber:2},1.18],
 market:['Market',{wood:10,stone:6},1.2],
 bank:['Bank',{wood:7,stone:12},1.12],
 tavern:['Tavern',{wood:14,stone:8,fiber:4},1.8],
 school:['School',{wood:12,stone:7,fiber:2},1.55],
 smith:['Blacksmith',{wood:8,stone:12},1.2],
 barracks:['Barracks',{wood:13,stone:11},1.2],
 range:['Archery range',{wood:13,stone:7},1.2],
 university:['University',{wood:12,stone:13},1.15],
 tower:['Watchtower',{wood:9,stone:16},.85],
 bloomery:['Bloomery',{wood:9,stone:16},1.28],
 joinery:['Joinery',{wood:12,stone:5},1.32],
 tannery:['Tannery',{wood:12,stone:8},1.38],
 loomhouse:['Loomhouse',{wood:12,stone:6},1.27],
 dyehouse:['Dyehouse',{wood:10,stone:12},1.30],
 pottery:['Potter’s kiln',{wood:7,stone:13},1.22],
 glassworks:['Glassworks',{wood:11,stone:18},1.38],
 gristmill:['Gristmill',{wood:14,stone:12},1.34],
 bakehouse:['Bakehouse',{wood:9,stone:13},1.25],
 farmstead:['Farmstead',{wood:10,stone:6},1.40]
};
// Worker-seconds, with larger housing tiers and specialized masonry taking longer.
const BUILD_LABOR={flag:6,tent:8,hovel:14,house:23,home:36,gatherer:12,well:18,lumber:15,mine:18,store:16,market:22,bank:25,builder:13,tavern:26,school:24,smith:24,barracks:29,range:24,university:34,tower:33,bloomery:29,joinery:19,tannery:25,loomhouse:21,dyehouse:25,pottery:21,glassworks:32,gristmill:29,bakehouse:23,farmstead:21};
export const structureLabor=type=>BUILD_LABOR[type]??16;
export const HOUSING=['tent','hovel','house','home'];
export const JOBS={gatherer:'Gatherer',lumber:'Forester',mine:'Miner',store:'Porter',builder:'Builder',market:'Merchant',bank:'Banker',tavern:'Innkeeper',school:'Teacher',smith:'Smith',bloomery:'Smelter',joinery:'Joiner',tannery:'Tanner',loomhouse:'Weaver',dyehouse:'Dyer',pottery:'Potter',glassworks:'Glassworker',gristmill:'Miller',bakehouse:'Baker',farmstead:'Farmer'};
export const MILITARY={barracks:{line:'melee',arms:['quarterstaff','axe','sword','gauntlet'],armor:['armor','leathers']},
 range:{line:'ranged',arms:['bow','crossbow'],armor:['leathers','armor']},
 university:{line:'magic',arms:['wand','spellstaff','book'],armor:['robes','leathers']}};
export const display=k=>BUILD[k]?.[0]??GEAR[k]?.name??(Object.hasOwn(INDUSTRY_ITEMS,k)?INDUSTRY_ITEMS[k][0]:undefined)??Object.values(REALM_SPELLS).find(v=>v.scroll===k)?.name?.concat(' scroll')??({arrows:'Arrows',bolts:'Bolts',seed:'Tree seed'})[k]??String(k).replace(/^./,x=>x.toUpperCase());
export const PRICE={wood:2,stone:2,dirt:1,ore:6,crystal:10,fiber:2,food:3,water:2,seed:1,gold:1,arrows:1,bolts:2,...Object.fromEntries(Object.values(REALM_SPELLS).map(v=>[v.scroll,v.price])),...Object.fromEntries(Object.entries(INDUSTRY_ITEMS).map(([k,[,p]])=>[k,p]))};
export function itemPrice(k){return PRICE[k]??Object.entries(GEAR[k].cost).reduce((n,[t,c])=>n+PRICE[t]*c,6);}
