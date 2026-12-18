"""
The Studio V2 pack's sprites that the studio shelf does not have (its sky, distant scenery, ground, water and effects: 171 of its 694; the other 523
are already the studio shelf's). Their albedo and normal atlases are copied as they are (public/assets/catalog/studiov2-N.png, -n.png) with
studiov2.json: the sprites' first frame (a looped one shows its first), their pivots, and what they are made of. The shelf is 'studiov2' in
domain/catalog.ts.

  python3 scripts/build-studio-v2.py <path to Scrypture_Studio_V2_Catalogued>
"""
import json, shutil, sys, os
src = sys.argv[1]
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
out = os.path.join(root, 'public/assets/catalog')
cat = json.load(open(os.path.join(src, 'catalogue.json')))
have = {e['id'][2:] for e in json.load(open(os.path.join(out, 'studio.json')))['entries']}
new = [a for a in cat['assets'] if a['id'] not in have and a['layer'] != 'props']
pages = sorted({a['frames'][0][0] for a in new})
for p in pages:
    shutil.copyfile(os.path.join(src, cat['atlases'][p]['albedo'].replace('assets/', '', 1)), os.path.join(out, f'studiov2-{p}.png'))
    shutil.copyfile(os.path.join(src, cat['atlases'][p]['normal'].replace('assets/', '', 1)), os.path.join(out, f'studiov2-{p}-n.png'))
entries = []
for a in new:
    page, x, y, w, h = a['frames'][0]
    e = dict(id='sv2-' + a['id'], name=a['name'], cat=a['category'], layer=a['layer'], mat=a['material'], page=page, rect=[x, y, w, h], pivot=a['pivot'])
    if a.get('emits'): e['emits'] = True
    entries.append(e)
json.dump(dict(revision='studio-v2', pages=pages, normals=True, entries=entries), open(os.path.join(out, 'studiov2.json'), 'w'), separators=(',', ':'))
print(len(entries), 'entries,', len(pages), 'pages')
