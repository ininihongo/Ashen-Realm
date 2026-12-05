# Regenerate alongside the two lobby histories when releasing a new preview.
from html import unescape
from pathlib import Path
import json
import re

def rows(path):
    html = Path(path).read_text()
    parts = re.findall(r'<details class="lobby-patch"(?: open)?><summary><span class="lobby-patch-version" aria-label="Preview (\d+)">\1</span><span>([^<]+)</span></summary>\s*<ul>(.*?)</ul></details>', html, re.S)
    return [{'version': int(num), 'title': unescape(title), 'bullets': [unescape(x) for x in re.findall(r'<li>([^<]*)</li>', body)]} for num,title,body in parts]

patches = rows('docs/index.html')
assert len(patches)>=18 and patches==rows('host/public/realms/index.html')
assert [p['version'] for p in patches]==list(range(patches[0]['version'],patches[-1]['version']-1,-1))
assert all(p['bullets'] for p in patches)
Path('docs/patch-history.json').write_text(json.dumps({'version':patches[0]['version'],'patches':patches},separators=(',',':'),ensure_ascii=False)+'\n')
