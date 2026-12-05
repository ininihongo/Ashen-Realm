import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
const [pages,host]=process.argv.slice(2);
const read=file=>readFileSync(file,'utf8');
const browserCSS=read(join(pages,'touch.css')),hostCSS=read(join(host,'realms','touch.css'));
assert.equal(browserCSS,hostCSS,'both editions use the same control dock');
assert.match(browserCSS,/\.play-bottom\{display:contents\}\s*@media \(pointer:coarse\) and \(hover:none\)/,'ordinary windows keep their original corner layout');
assert.match(browserCSS,/html:is\(\[data-display=fullscreen\],\[data-viewport-fit=true\]\) \.minimal-shell \.play-bottom\{/,'apply the dock only to mobile native fullscreen or its fitted fallback');
assert.match(browserCSS,/bottom:calc\(var\(--safe-bottom\) \+ clamp\(18px,3\.5dvh,28px\)\)/,'additional clearance respects mobile safe area and short windows');
assert.match(browserCSS,/grid-template-columns:auto minmax\(0,1fr\)/,'protect the zoom group from wrapping combat buttons');
assert.match(browserCSS,/pointer-events:auto;touch-action:manipulation;min-width:44px;min-height:44px/,'use 44 CSS pixel targets without putting a hit layer over the map');
for(const path of [join(pages,'index.html'),join(host,'realms','index.html')]){
 const s=read(path),dock=s.slice(s.indexOf('<div class="play-bottom"'),s.indexOf('<div id="speechLayer"'));
 for(const id of ['touchSprint','block','interact','zoomOut','zoomIn'])assert(dock.includes('id="'+id+'"'),'dock contains '+id);
 assert(dock.includes('class="action-wrap"'),'context actions move above the mobile dock');
}
console.log('PASS: mobile-only clearance, separated zoom/combat, full tap targets and both editions.');
