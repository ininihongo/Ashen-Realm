import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=f=>import(pathToFileURL(resolve(process.argv[2],f)));
const {createRealm,enableDirector,enableRoyalRealms,advanceRealm}=await load('sim.mjs');
const {requestRoyalCampaign}=await load('royal-campaigns.mjs');
const {groundHeight,cellKey,setRealmOptions}=await load('world.mjs');
const n=(id,flag,town,x,y,e={})=>({id,name:id,flag,town,x,y,hp:100,settled:true,pack:{},mana:100,mealUntil:1e6,...e});
const b=(id,flag,type,x,y)=>({id,flag,type,x,y,radius:type==='flag'?.28:.65,hp:100,generated:true,owner:0,stock:{food:70,water:60,wood:40,fiber:25},nextVisitor:1e7});
const s=createRealm(123,3);enableDirector(s,{combat:true});enableRoyalRealms(s);s.localDialogue=true;s.director.lastSurvey=s.director.nextEvent=s.director.nextWildSurvey=s.director.nextPioneers=1e7;
setRealmOptions(s,{worldEvents:0,visitorRate:0,raidFrequency:0,warTension:0,diplomacy:0,weatherIntensity:0,hazards:0});
s.sedimentBed={};s.tileEarth={};
for(let y=-12;y<=23;y++)for(let x=-15;x<=40;x++){
 const z=groundHeight(s,x+.5,y+.5),fill=Math.round((.63-z)*10);s.tileEarth[cellKey(x,y)]=fill;s.sedimentBed[cellKey(x,y)]=Math.round((.63-z-fill/10)*100);s.nodes[cellKey(x,y)]={kind:'clear'};
}
for(const [id,faction,x,y] of [['capital','Kingdom',.5,6.5],['north','Kingdom',-9.5,6.5],['target','Rival',24.5,6.5]]){
 s.buildings[id]=b(id,id,'flag',x,y);s.buildings['S'+id]=b('S'+id,id,'store',x-1.25,y+3.0);
 s.people['L'+id]=n('L'+id,id,id,x,y+1,{leader:true});
 const town={id,flag:id,name:id,faction,generated:true,kind:'town',stage:'established',streetPlan:2,leader:'L'+id,x,y,structures:[id,'S'+id],roster:[]};
 s.director.towns[id]=town;
 if(id!=='target')for(let i=0;i<(id==='capital'?4:3);i++){
  const key=id+i;s.people[key]=n(key,id,id,x-i*.7,y+3.8,{unit:{kind:'melee',stage:'ready'},weapon:'quarterstaff',civicRank:i===0?{version:1,xp:765,baseHp:100}:undefined});town.roster.push(key);
 }
 s.director.towns[id].roster.push('L'+id);
}
advanceRealm(s,2,[]);const c=s.crowns.Kingdom,rows=Object.values(s.director.royalRegiments??{});
assert(c?.king==='Lcapital',JSON.stringify(s.crowns));assert.equal(rows.length,2);
assert(requestRoyalCampaign(s,'capital','target'));
const stages=[];
for(let i=0;i<250;i++){
 advanceRealm(s,.5,[]);
 const phase=c.campaign.phase;
 if(phase!==stages.at(-1))stages.push(phase);
 if(phase==='resolved')break;
}
assert.deepEqual(stages,['muster','march','deploy','charge','return','resolved']);
assert.equal(s.people.Ltarget.hp,0,'the defending monarch falls from actual campaign attacks');
assert.equal(s.crowns.Rival.absorbedBy,'Kingdom');
assert.equal(s.director.towns.target.faction,'Kingdom');
assert.match(c.campaign.outcome,/answers to the Crown/);
console.log('PASS native movement/combat: both actual regiments march, form a wall and charge; the defending king falls and the realm is absorbed.');
