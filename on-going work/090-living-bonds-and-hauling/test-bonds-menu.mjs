import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
for(const dir of process.argv.slice(2)){
 const {socialPane}=await import(pathToFileURL(resolve(dir,'realms/social-ui.mjs')));
 const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
 const button=(label,payload)=>'<button '+Object.entries(payload).map(([k,v])=>'data-'+k+'="'+esc(v)+'"').join(' ')+'>'+esc(label)+'</button>';
 const args={role:2,view:{friends:[],spouse:null,incoming:[],outgoing:[]},peers:{3:{name:'Alder <guest>',online:true}},button,esc};
 const first=socialPane({...args,target:3,near:true});
 for(const phrase of ['Invite to party','Invite to faction','Offer friendship','Offer marriage'])assert(first.includes(phrase));
 assert(!first.includes('Alder <guest>'));assert(first.includes('Alder &lt;guest>'));
 assert(!socialPane({...args,target:3,near:false}).includes('Invite to party'));
 const status=socialPane({...args,view:{...args.view,friends:[3],incoming:[{id:'x',from:3,kind:'marriage'}]},peers:{3:{name:'Alder',online:true,ping:90,region:[1,-3],gender:'male',level:9}}});
 for(const phrase of ['Marriage from Alder','Accept','Decline','90 ms','Region 1 / -3','Lvl 9'])assert(status.includes(phrase));
 const ui=readFileSync(resolve(dir,'realms/ui.mjs'),'utf8');assert.match(ui,/open\('social',a.role\)/);
}
console.log('PASS initial player interaction menu, trust choices, range state, invitation replies and safe friend metadata rendering.');
