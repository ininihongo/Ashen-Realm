from pathlib import Path
import re,json,hashlib
f=Path('docs/sw.js');s=f.read_text();files=re.search(r'const FILES=(.*);',s)
lst=[item for item in json.loads(files[1]) if item[0]!='realms/feedback.mjs']
if not any(f[0]=='realms/precipitation.mjs' for f in lst):lst.append(['realms/precipitation.mjs',''])
if not any(f[0]=='realms/factions.mjs' for f in lst):lst.append(['realms/factions.mjs',''])
for mod in ['social-ui.mjs','layout-editor.mjs','special-tree.mjs','special-panel.mjs','civic-ranks.mjs','royal-regiments.mjs','royal-campaigns.mjs','royal-succession.mjs','appearance.mjs','character-create.mjs','dynasty-saves.mjs','hover-card.mjs','field-guide.mjs','field-items.mjs','field-buildings.mjs','screenshot.mjs','gameplay-guide.mjs','gamepad.mjs','road-surfaces.mjs','release-notices.mjs']:
 name='realms/'+mod
 if not any(item[0]==name for item in lst):lst.append([name,''])
if not any(item[0]=='patch-history.json' for item in lst):lst.append(['patch-history.json',''])
for item in lst:item[1]=hashlib.sha256((Path('docs')/item[0]).read_bytes()).hexdigest()
raw=json.dumps(lst,separators=(',',':'));s=s[:files.start(1)]+raw+s[files.end(1):];s=re.sub(r'const CACHE="[^"]+"','const CACHE="'+hashlib.sha256(raw.encode()).hexdigest()[:20]+'"',s);f.write_text(s)
