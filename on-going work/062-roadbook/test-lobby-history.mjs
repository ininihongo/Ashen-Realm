import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const [pages,host]=process.argv.slice(2);
const text=file=>readFileSync(file,'utf8');
const inputs=[
 [join(pages,'index.html'),join(pages,'realms','view.css')],
 [join(host,'realms','index.html'),join(host,'realms','view.css')],
];
const fragments=inputs.map(([page,sheet])=>{
 const html=text(page),css=text(sheet);
 const history=html.match(/<aside class="lobby-history" aria-labelledby="lobbyHistoryTitle">([\s\S]+?)<\/aside>/)?.[0];
 assert(history,'the lobby includes a labeled patch history');
 assert(history.includes('role="region" aria-label="Scrollable patch notes" tabindex="0"'),'the scroll area is keyboard reachable');
 const rows=Array.from(history.matchAll(/<details class="lobby-patch"( open)?><summary><span class="lobby-patch-version" aria-label="Preview (\d+)">\2<\/span><span>([^<]+)<\/span><\/summary>\s*<ul>([\s\S]*?)<\/ul><\/details>/g));
 assert(rows.length>=16&&Number(rows[0][2])>=62,'show at least the recent preview history');
 assert.deepEqual(rows.map(r=>Number(r[2])),Array.from({length:rows.length},(_,i)=>Number(rows[0][2])-i),'recent consecutive previews, latest first, without duplicates');
 assert.deepEqual(rows.filter(r=>r[1]).map(r=>r[2]),[rows[0][2]],'newest opens by default');
 assert(rows.every(r=>(r[4].match(/<li>/g)?.length??0)>=2),'all patches show point-by-point notes');
 assert.match(rows.find(r=>r[2]==='062')[4],/faces the direction of travel/);
 assert.match(rows.find(r=>r[2]==='061')[4],/without fighting/);
 assert.match(history,/<h2 id="lobbyHistoryTitle">Recent changes<\/h2>/);
 assert(html.indexOf('id="lobbyStatus"')<html.indexOf(history) && html.indexOf(history)<html.indexOf('class="shell-actions"'),'patch history is a sibling of realm options inside the lobby');
 assert.match(css,/\.lobby-layout\{display:grid;grid-template-columns:minmax\(0,390px\) minmax\(0,414px\)/);
 assert.match(css,/\.lobby-history-list\{[^}]*overflow-y:auto/);
 assert.match(css,/@media\(max-width:680px\)\{[\s\S]*?\.lobby-layout\{grid-template-columns:minmax\(0,1fr\)/);
 return history;
});
assert.equal(fragments[0],fragments[1],'both editions list identical patch notes');
console.log('PASS native expandable recent patch notes in both lobbies: order, bullets, latest open, keyboard scroll and desktop/mobile layout.');
