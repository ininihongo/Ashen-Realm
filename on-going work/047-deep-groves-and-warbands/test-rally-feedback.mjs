import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const get=p=>import(pathToFileURL(resolve(process.argv[2],p+'.mjs')));
const {impactKind,createImpactAudio,createImpactReader}=await get('impact-audio');
const {drawRallyCall,drawRealm}=await get('render');
const {createRealm,enableDirector,reveal}=await get('sim');
const out={x:0,y:0,tx:0,ty:0,t:3,impactId:1,k:'rally',contact:'orc',inside:null};
const gob={...out,impactId:2,contact:'goblin'};
assert.equal(impactKind(out),'orcRally');assert.equal(impactKind(gob),'goblinRally');
assert.equal(impactKind({...out,sound:false}),null);
const reader=createImpactReader();
const eye={x:1,y:0};
assert.equal(reader.read([out],1,2.8,eye).length,0,'future audio waits for its clock');
assert.deepEqual(reader.read([out],1,3.02,eye).map(v=>v.kind),['orcRally']);
assert.equal(reader.read([out],1,3.10,eye).length,0,'received retransmission cannot repeat a shout');
reader.reset();assert.equal(reader.read([out],1,3.1,eye,()=>false).length,0);
reader.reset();assert.equal(reader.read([out],1,3.1,{...eye,inside:'house',houseHeight:0}).length,0);
const pitches=[],par={setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}};
const node=()=>({gain:{...par},frequency:{...par},Q:{},pan:{},connect(){},disconnect(){},start(){},stop(){}});
class TestAudio {
 state='running';currentTime=.5;sampleRate=8000;destination={};
 createGain(){return node();}
 createBuffer(_channels,n){return {getChannelData:()=>new Float32Array(n)};}
 createBiquadFilter(){return node();}
 createBufferSource(){return node();}
 createStereoPanner(){return node();}
 createOscillator(){return {...node(),frequency:{...par,setValueAtTime(v){pitches.push(v);}}};}
}
const sound=createImpactAudio(TestAudio);sound.unlock();
assert(sound.play('orcRally'));assert(sound.play('goblinRally'));
assert.deepEqual(pitches,[138,324]);
sound.settings({muted:true});assert(!sound.play('orcRally'));

function recording(){
 const rows=[];
 const ctx=new Proxy({}, {get(o,k){return k in o?o[k]:(...a)=>{
  if(k==='fillText'||k==='strokeText')rows.push([k,...a]);
  if(String(k).includes('Gradient'))return {addColorStop(){}};
 };}});
 return {ctx,rows};
}
const label=recording();drawRallyCall(label.ctx,100,100,20,.18,'orc');drawRallyCall(label.ctx,105,105,20,.19,'goblin');
assert.deepEqual(label.rows.filter(v=>v[0]==='fillText').map(v=>v[1]),['To arms!','Over here!']);

const w=createRealm(1234,2);enableDirector(w,{combat:true});const p=w.players[2];
p.x=p.y=0;reveal(w,p);w.fx=[out];
function heard(clock){
 const a=recording(),layer=recording();
 const canvas={width:570,height:350,ownerDocument:{createElement:()=>({getContext:()=>layer.ctx})}};
 drawRealm(canvas,a.ctx,w,p,{x:0,y:0,w:570,h:350,scale:24},null,new Map(),1,clock);
 return a.rows.some(v=>v[0]==='fillText'&&v[1]==='To arms!');
}
assert(heard(3.14));assert(!heard(2.8));assert(!heard(3.8));
w.fx=[{...out,inside:'other-building'}];assert(!heard(3.15));
console.log('PASS: visible rally cues follow the game clock; distinct sounds play once, stay muted when requested, and do not play through undiscovered areas or other interiors.');
