import assert from 'node:assert/strict';
import {cleanRealmSpeech,createRealmSpeechStore,realmSpeechDuration,createRealmSpeechOverlay,SPEECH_FADE_MS} from './public/realms/speech.mjs';
assert.equal(realmSpeechDuration('Hi there'),3500);
assert.equal(realmSpeechDuration('👩‍👩‍👧‍👦'),500);
assert.equal(realmSpeechDuration('abcdefghijklmnopqrst-extra'),10000);
assert.equal(cleanRealmSpeech('   hi\nworld  '),'hi world');
assert.equal(cleanRealmSpeech('a'.repeat(181)),null);
assert.equal(cleanRealmSpeech(' '),null);
const bank=createRealmSpeechStore(),time=100;
assert(bank.say('A','p2','Hi',time,'receipt-1').ok);
assert(bank.say('A','p2','Hi',time+5,'receipt-1').ok);
assert(bank.say('A','p2','<b>Scout</b>',time+50,'receipt-2').ok);
const visible=bank.view('A',time+100,id=>id==='p2');
assert.equal(visible.length,2);assert.equal(visible[0].hold,900);
assert.deepEqual(bank.view('B',time+100),[]);
assert.deepEqual(bank.view('A',time+100,()=>false),[]);
assert(!bank.view('A',time+1000+SPEECH_FADE_MS).some(q=>q.text==='Hi'));
for(let i=0;i<3;i++)assert(bank.say('A','p2','A test',200+i).ok);
assert(!bank.say('A','p2','Throttle',204).ok);

class FakeElement{
 constructor(){this.ownerDocument={createElement:()=>new FakeElement()};this.children=[];this.style={};this.hidden=false;this.classList={toggle(){}}; }
 append(n){this.children.push(n);n.parent=this;}
 remove(){this.parent.children=this.parent.children.filter(n=>n!==this);}
 replaceChildren(){this.children=[];}
}
const layer=new FakeElement(),overlay=createRealmSpeechOverlay(layer);
const project=id=>id==='p2'?{x:200,y:120}:null;
overlay.receive(visible,0);overlay.frame(0,project,400,300);
assert.deepEqual(layer.children[0].children.map(n=>n.textContent),['Hi','<b>Scout</b>']);
overlay.receive(visible,700); // an already-seen ID must not restart its clock
overlay.frame(950,project,400,300);
assert(Number(layer.children[0].children[0].style.opacity)<1);
overlay.frame(1500,project,400,300);
assert.deepEqual(layer.children[0].children.map(n=>n.textContent),['<b>Scout</b>']);
overlay.receive([],1600);overlay.frame(1600,project,400,300);
assert.equal(layer.children.length,0);
console.log('PASS: Unicode lifetime, fade, literal text, ordered stacking, deduplication, expiry, rate limiting, and privacy filters.');
