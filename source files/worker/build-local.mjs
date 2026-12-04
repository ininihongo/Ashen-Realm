import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const out=process.argv[2]??'dist/local';
const directory=new URL('../public/realms/',import.meta.url);
const read=name=>readFileSync(new URL(name,directory),'utf8');
const names=['weather','wildlife','hydrology','ocean-swell','detail-water','waves','world','rules','campaign','radio','voxels','march','advisor','civic-economy','sim','render','terrain3d','assets3d','render3d','display','motion','party-ui','gear','gear-ui','industry','industry-ui','architecture','shop','shop-ui','impact-audio','ui'];
// Native ESM still resolves dependencies and checks exports. Embed rewritten
// modules via an import map so opening the result from file: needs no CORS server.
const imports=Object.fromEntries(names.map(name=>{
 const code=read(name+'.mjs').replace(/^import (.+) from '\.\/([\w-]+)\.mjs';$/gm,
  (_,bindings,dep)=>`import ${bindings} from 'ashen-${dep}';`);
 if(/^import .*from ['"]\./m.test(code)||/\bimport\s*\(/.test(code))throw Error('Unexpected relative or dynamic import in '+name);
 return ['ashen-'+name,'data:text/javascript;base64,'+Buffer.from(code).toString('base64')];
}));
const guard='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' data:; style-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">';
const title='<span class="brand"><span class="sigil">✶</span> NEW AGE <em>NIGHTS</em></span>';
const page=read('index.html')
 .replace('<html lang="en">','<html lang="en" data-edition="local" data-release="living-frontier">')
 .replace('<meta charset="utf-8">','<meta charset="utf-8">'+guard)
 .replace('lead your company in live co-op.','lead your company offline.')
 .replace('<link rel="stylesheet" href="/realms/view.css">','<style>'+read('view.css')+'</style>')
 .replace('<a href="/"><span class="sigil">✶</span> NEW AGE <em>NIGHTS</em></a>',title)
 .replace('FRONTIER CAMPAIGN','OFFLINE CAMPAIGN')
 .replace('id="live" class="prim"','id="live" hidden')
 .replace('<output id="lobbyStatus"', '<p class="dim">For multiplayer and optional GitHub features, open <b>Options → Connections &amp; saves</b>.</p><output id="lobbyStatus"')
 .replace('id="solo">Start solo realm','id="solo" class="prim">Start local realm')
 .replace('Daedalus runs the campaign as Dungeon Master, without an avatar. The radio keeps messages without blocking play.',
  'No account or connection needed. Talk to residents using preset replies. Your world is saved in this browser.')
 .replace('id="radio">Radio','id="radio">Guide')
 .replace('<a href="/expedition">Original island campaign</a>','<span>LOCAL EDITION</span>')
 .replace('<script type="module" src="/realms/ui.mjs"></script>',
  '<script type="importmap">'+JSON.stringify({imports})+'</script><script type="module">import "ashen-ui";</script>');
if(/<script[^>]+src=|<link[^>]+href=|href="\//.test(page)||!page.includes('import "ashen-ui"'))throw Error('Local page still needs external resources');
mkdirSync(out,{recursive:true});
writeFileSync(join(out,'Ashen Realms.html'),page);
