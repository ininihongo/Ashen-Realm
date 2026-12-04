import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const base=resolve(process.argv[2]);
const {attackAnimationClock}=await import(pathToFileURL(resolve(base,'assets3d.mjs')));
const {REALM_PLAY_RATE}=await import(pathToFileURL(resolve(base,'sim.mjs')));
assert.equal(REALM_PLAY_RATE,.3);
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
for(const [kind,wind] of [['melee',.25],['ranged',.32],['magic',.42]]){
 const cue=Object.freeze({kind,start:10,impact:10+wind,end:10.95,x:1,y:0,range:2});
 const before=JSON.stringify(cue);
 const a=cue.impact-(cue.impact-cue.start)*.5,b=cue.impact+(cue.end-cue.impact)*.5;
 near(attackAnimationClock(cue,a),cue.start);near(attackAnimationClock(cue,b),cue.end);
 near(attackAnimationClock(cue,cue.impact),cue.impact);
 near(attackAnimationClock(cue,a+(b-a)*.25),cue.start+(cue.end-cue.start)*.25);
 near((b-a)/REALM_PLAY_RATE,(cue.end-cue.start)/(.6));
 assert(attackAnimationClock(cue,a-.01)<cue.start);
 assert(attackAnimationClock(cue,b+.01)>cue.end);
 assert.equal(JSON.stringify(cue),before);
}
for(const cue of [null,{kind:'heal',impact:3},{kind:'shield',impact:3}])assert.equal(attackAnimationClock(cue,2),2);
console.log('PASS: melee, ranged and offensive cast poses play at 2x speed, preserve the contact timestamp, and leave the movement pace and support cues unchanged.');
