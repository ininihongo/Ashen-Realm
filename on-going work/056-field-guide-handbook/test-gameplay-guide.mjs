import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]),document=resolve(process.argv[3]);
const {realmGameplayGuide}=await import(pathToFileURL(resolve(root,'gameplay-guide.mjs')));
const playing=realmGameplayGuide(true),lobby=realmGameplayGuide(false);
const hasCrowns=Number(process.argv[4]??56)>=81;
assert.equal((playing.match(/<details(?: open)?>/g)??[]).length,hasCrowns?8:7);
assert.deepEqual([...playing.matchAll(/<summary>(.*?)<\/summary>/g)].map(m=>m[1]),[
 'Start here','Explore and survive','Fight and develop your character','Talk, quest, and recruit',
 'Build and run a settlement','Defend, negotiate, or go to war',...(hasCrowns?['Captains and royal campaigns']:[]),'Controls, saves, and co-op'
]);
assert.match(playing,/<details open><summary>Start here/);
for(const text of ['Pack as provisions','Ember Orb','Release from party','Construction Hut','player + world invite','Download PNG','Quick controls by device'])assert(playing.includes(text),text);
assert.equal((playing.match(/<th scope="row">/g)??[]).length,5);
assert.match(lobby,/guideControls/);assert.doesNotMatch(lobby,/data-act="guide(?:Quests|Ledger)"/);
assert.match(playing,/data-act="guideQuests"/);assert.match(playing,/data-act="guideLedger"/);
const html=read(document,'utf8'),ui=read(resolve(root,'ui.mjs'),'utf8');
assert.match(html,/id="help">Field Guide</);
assert.match(ui,/\$\('help'\).onclick=\(\)=>open\('radio'\)/);
assert.match(ui,/if\(act==='guideControls'\)return open\('help'\)/);
assert.match(ui,/if\(mode&&act==='guideQuests'\)return open\('quests'\)/);
assert.match(ui,/if\(mode&&act==='guideLedger'\)return open\('ledger'\)/);
console.log('PASS Field Guide: ordered gameplay sections, PC/touch controls, lobby-safe shortcuts and actual menu routes.');
