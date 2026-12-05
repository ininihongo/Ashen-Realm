import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
for(const [root,html] of [[process.argv[2],'index.html'],[process.argv[3],'realms/index.html']]){
 const {LAYOUT_KEY,readLayoutPositions,layoutArea}=await import(pathToFileURL(resolve(root,'realms/layout-editor.mjs')));
 assert.equal(LAYOUT_KEY,'nan-interface-layout-v1');
 const rows=readLayoutPositions(JSON.parse('{"hero":[0.25,0.5],"sheet-pack":[-3,7],"sheet-spellbook":[0.23,0.72],"broken":[0,null],"__proto__":[0,0]}'));
 assert.deepEqual({...rows},{hero:[.25,.5],'sheet-pack':[0,1],'sheet-spellbook':[.23,.72]});
 assert.equal(Object.getPrototypeOf(rows),null);
 const view={left:5,top:5,right:715,bottom:390};
 assert.deepEqual(layoutArea(view,{width:170,height:110},[12,8,24,9]),{x:17,y:20,w:517,h:233});
 assert.equal(layoutArea(view,{width:1000,height:900},[12,8,24,9]).h,0);
 assert.equal(layoutArea(view,{width:1000,height:900},[12,8,24,9]).w,0);
 const page=readFileSync(resolve(root,html),'utf8');
 for(const id of ['layoutToggle','layoutMenu','layoutSheet','layoutReset'])assert.equal(page.split('id="'+id+'"').length,2,id+' exists only once');
 const ui=readFileSync(resolve(root,'realms/ui.mjs'),'utf8');
 assert.match(ui,/if\(layoutEditor\.key\(e\)\)return;/);
 assert.match(ui,/layoutEditor\.pad\(state,dt,PAD\)/);
 assert.match(ui,/canPlay:\(\)=>!!mode&&!layoutEditor\.active\(\)/);
}
console.log('PASS movable interface settings, local preference validation, safe bounds, and both game editions wired.');
