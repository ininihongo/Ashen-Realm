import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const fallback=new URL('./docs/realms/sim.mjs',import.meta.url).href;
const [baselinePath,newPath]=process.argv.slice(2);
if(!baselinePath)throw Error('Pass an absolute path to the untouched sim.mjs, then optionally the generated sim.mjs');
const slow=await import(pathToFileURL(baselinePath).href);
const indexed=await import(newPath?pathToFileURL(newPath).href:fallback);
for(const seed of [123,6234]){
 const s=slow.createRealm(seed,3);slow.enableDirector(s,{combat:true});s.localDialogue=true;slow.enableLivingFrontier(s);slow.enableHostileFrontier(s);slow.enableRetribution(s);
 const a=structuredClone(s),b=structuredClone(s);
 for(let i=0;i<80;i++){
  slow.advanceRealm(a,.2,[2]);
  indexed.advanceRealm(b,.2,[2]);
  if(i%20===0)assert.equal(JSON.stringify(a),JSON.stringify(b));
 }
 assert.equal(JSON.stringify(a),JSON.stringify(b),'indexed work scheduling preserves the original outcome');
}
console.log('PASS indexed and original simulation produce identical complete realm state across two seeds');
