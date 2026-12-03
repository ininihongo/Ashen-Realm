import assert from 'node:assert/strict';
import {advectWaveFoam} from './public/realms/waves.mjs';
import {cellKey} from './public/realms/world.mjs';
const wet=new Set(['0,0','1,0','1,-1','2,-1','1,1','2,1']); // solid rock at 2,0
const bed=(x,y)=>({id:cellKey(x,y),x,y,head:wet.has(cellKey(x,y))?1:null,boundary:0});
const linked=(a,b)=>a.head!==null&&b.head!==null;
const w={cells:{'0,0':{x:0,y:0,h:.2,v:.1,dx:1,dy:0,foam:.85}},momentum:{}};
const sum=()=>Object.values(w.cells).reduce((n,v)=>n+v.foam,0);
let before=sum(),saw=false;
for(let i=0;i<6;i++){
 advectWaveFoam(w,bed,linked);
 const after=sum();assert(after<=before+1e-10);before=after;
 if((w.cells['2,-1']?.foam??0)>.002&&(w.cells['2,1']?.foam??0)>.002)saw=true;
 assert(!w.cells['2,0'],'foam cannot cross a dry obstacle');
}
assert(saw,'a connected wake divides around the obstacle and reaches both wet flanks');
const blank={cells:{'0,0':{x:0,y:0,h:0,v:0,dx:0,dy:0,foam:0}}};
for(let i=0;i<8;i++)advectWaveFoam(blank,bed,linked);
assert.deepEqual(Object.keys(blank.cells),['0,0']);assert.equal(blank.cells['0,0'].foam,0);
console.log('PASS: foam moves with the connected wave, splits around dry rock, and fades without appearing on calm water.');
