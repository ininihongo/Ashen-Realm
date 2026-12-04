import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]),load=f=>import(pathToFileURL(resolve(root,f)));
const {createRealm,enableDirector,applyRealm,advanceRealm,previewCombatCue,REALM_PLAY_RATE}=await load('sim.mjs');
const {attackAnimationClock}=await load('assets3d.mjs');
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
function arena(){
 const s=createRealm(1234,2);enableDirector(s,{combat:true});const p=s.players[2];
 Object.assign(p,{x:0,y:0,aimX:1,aimY:0});
 return {s,p};
}
{
 const {s,p}=arena(),attack={action:'attack'};
 const next=previewCombatCue(s,p,attack);
 assert(applyRealm(s,2,attack).ok);
 const c=p.combatCue,before={...c,impact:c.start+.25,contactEnd:c.start+.375,hitAt:c.start+.3125,end:c.start+.95};
 for(const key of ['impact','contactEnd','hitAt','end'])near((c[key]-c.start)*2,before[key]-before.start);
 for(let i=-5;i<=55;i++){
  const t=i/100;
  near((attackAnimationClock(c,c.start+t/2)-c.start)*2,attackAnimationClock(before,before.start+t)-before.start);
 }
 assert(attackAnimationClock(c,c.start+REALM_PLAY_RATE/60)>c.start,'first animation frame moves');
 assert.equal(next.hitAt,c.hitAt);
 const oldCooldown=1.218;near(p.nextHit-c.start,oldCooldown/2);
 advanceRealm(s,p.nextHit-s.time-.012,[]);
 assert.equal(applyRealm(s,2,attack).ok,false);
 advanceRealm(s,.015,[]);
 assert(applyRealm(s,2,attack).ok,'attack is available at new cooldown');
 assert(p.combatCue.start<c.start+oldCooldown);
}
for(const [weapon,kind,wind] of [['bow','ranged',.32],['wand','magic',.42]]){
 const {s,p}=arena();p.weapon=weapon;p.pack.arrows=10;p.mana=200;
 const prev={...p};
 const c=previewCombatCue(s,p,{action:'attack'});
 assert.equal(c.kind,kind);
 near(c.impact-c.start,wind);
 assert.equal(c.hitAt,undefined);
 assert(applyRealm(s,2,{action:'attack'}).ok);
 assert(p.nextHit-p.combatCue.start>=1.218);
 near(attackAnimationClock(c,c.impact+.01),c.impact+.02);
 assert.equal(prev.stamina,p.stamina,'ranged and magic do not use melee stamina');
}
console.log('PASS: each melee phase is exactly half as long, contact remains centred, cooldown is halved, wind-up starts immediately, ranged and magic cadence is unchanged.');
