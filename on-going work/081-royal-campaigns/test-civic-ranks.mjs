import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const base=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../docs/realms/',import.meta.url);
const {DAY}=await import(new URL('world.mjs',base));
const {
 CIVIC_MAX_LEVEL,CIVIC_RANK_THRESHOLDS,civicRankLevel,civicRankSpecial,isCivicCaptain,
 advanceCivicLife,awardCivicLabor,awardCivicCombat,promoteCivicCaptain
}=await import(new URL('civic-ranks.mjs',base));
const person=(id,values={})=>({id,hp:88,maxHp:100,settled:true,flag:'banner',job:'woods',...values});
const resident=person('resident'),privateer=person('units',{unit:{kind:'ranged',base:'range'}}),
 oldCaptain=person('old-captain',{captainFor:'banner'}),foe=person('hostile',{warKind:'Goblin'}),
 child=person('child',{child:true}),visitor=person('visitor',{settled:false}),hero=person('hero',{role:2});
const s={time:500*DAY+25,options:{experience:1},buildings:{woods:{type:'lumber'}},
 people:Object.fromEntries([resident,privateer,oldCaptain,foe,child,visitor,hero].map(n=>[n.id,n]))};

assert.equal(advanceCivicLife(s,resident),null,'migration does not grant centuries of retroactive XP');
assert.equal(civicRankLevel(resident),1);assert.equal(resident.civicRank.xp,0);
assert.equal(resident.civicRank.sinceDay,500);assert.equal(resident.maxHp,100);
assert.equal(advanceCivicLife(s,oldCaptain),null);
assert.equal(oldCaptain.captainFor,'banner','legacy appointments remain intact');
assert.equal(isCivicCaptain(oldCaptain),false,'an appointment is not an earned rank');
for(const n of [foe,child,visitor,hero,person('fake')]){
 assert.equal(advanceCivicLife(s,n),null);assert.equal(awardCivicLabor(s,n,99),null);
 assert.equal(awardCivicCombat(s,n,{damage:40,defeated:true}),null);assert.equal(n.civicRank,undefined);
}
assert.equal(awardCivicCombat(s,privateer,{damage:0,defeated:true}),null,'blocked and zero-HP attacks earn nothing');
assert.equal(awardCivicLabor(s,resident,2).granted,4);
assert.equal(awardCivicLabor(s,resident,1000).granted,12,'actual completed work has a bounded daily budget');
assert.equal(awardCivicLabor(s,resident,2),null);
assert.equal(awardCivicCombat(s,privateer,{damage:49,defeated:true,stat:'perception'}).granted,23);
assert.equal(awardCivicCombat(s,privateer,{damage:48,defeated:true,stat:'perception'}).granted,17);
assert.equal(awardCivicCombat(s,privateer,{damage:48,defeated:true,stat:'perception'}),null);
assert.equal(promoteCivicCaptain(s,privateer),false,'recruitment alone is not promotion');
const copy=JSON.parse(JSON.stringify(s));
assert.equal(awardCivicLabor(copy,copy.people.resident,2),null,'reloading does not refresh daily labor budget');
assert.equal(awardCivicCombat(copy,copy.people.units,{damage:100,defeated:true}),null,'reloading does not refresh daily combat budget');
assert.equal(advanceCivicLife(copy,copy.people.units),null,'reloading in the same day does not duplicate survival XP');

const snapshot=resident.hp;
for(let i=1;i<=60;i++){
 s.time+=DAY;
 advanceCivicLife(s,resident);advanceCivicLife(s,privateer);
 awardCivicLabor(s,resident,6);awardCivicLabor(s,resident,6);
 awardCivicCombat(s,privateer,{damage:60,defeated:true,stat:'perception'});
 awardCivicCombat(s,privateer,{damage:60,defeated:true,stat:'perception'});
}
assert.equal(civicRankLevel(resident),CIVIC_MAX_LEVEL);
assert.equal(civicRankLevel(privateer),CIVIC_MAX_LEVEL);
assert.equal(resident.civicRank.xp,CIVIC_RANK_THRESHOLDS.at(-1));assert.equal(privateer.civicRank.xp,resident.civicRank.xp);
assert.equal(resident.maxHp,127);assert.equal(resident.hp,snapshot,'advancement is not a free heal');
assert.ok(civicRankSpecial(privateer,'perception')>=1,'combat specialization advances via actual weapon use');
assert.equal(Object.values(privateer.civicRank.special).reduce((a,b)=>a+b,0),3);
assert.equal(isCivicCaptain(resident),false,'a civilian at max level is not a captain');
assert.equal(isCivicCaptain(privateer),true,'a level 10 military resident becomes a captain');
const unit=privateer.unit;delete privateer.unit;assert.equal(isCivicCaptain(privateer),false);
privateer.unit=unit;assert.equal(isCivicCaptain(privateer),true);
resident.watch={issued:'quarterstaff'};
assert.equal(advanceCivicLife(s,resident).promoted,true,'an already experienced resident who enlists can be promoted');
assert.equal(advanceCivicLife(s,resident),null,'promotion does not fire twice');
privateer.hp=0;assert.equal(isCivicCaptain(privateer),false);
const persisted=JSON.parse(JSON.stringify(s));
assert.equal(civicRankLevel(persisted.people.resident),10);assert.equal(isCivicCaptain(persisted.people.resident),true);

const paused={time:0,options:{experience:0},people:{resident:person('resident')}};
const now=paused.people.resident;advanceCivicLife(paused,now);paused.time=DAY;
assert.equal(advanceCivicLife(paused,now),null);assert.equal(now.civicRank.xp,0);
paused.options.experience=2;paused.time=3*DAY;
assert.equal(advanceCivicLife(paused,now).granted,20,'only the current transition is awarded after a long pause');
assert.equal(advanceCivicLife(paused,now),null);
console.log('PASS civic rank migration, experience sources/caps, specialization, live health, persistence, military captain promotion and legacy appointments.');
