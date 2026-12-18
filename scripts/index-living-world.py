"""Validate all compiled Living World packs and refresh the offline catalogue."""
import csv, json
from living_review import audit
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
assets = root / 'public/assets'
terrain = assets / 'terrain'
checklist = root / 'docs/living-pen-checklist.csv'
with checklist.open(newline='') as stream:
    rows = list(csv.DictReader(stream))
lookup = {r['planning_id']: r for r in rows}
packs = []
seen = set()
for source in sorted((root / 'art').glob('living*/items.json')):
    folder = terrain / source.parent.name
    records = json.loads((folder / 'manifest.json').read_text())['entries']
    assert len(records) == len(json.loads(source.read_text()))
    for level in range(3):
        for channel in ('albedo', 'normal', 'height', 'orm'):
            with Image.open(folder / f'{channel}-{level}.png') as image:
                image.load()
                alpha = image.getchannel('A').tobytes()
                if channel == 'albedo':
                    mask = alpha
                    size = image.size
                assert image.size == size and alpha == mask, folder
        for record in records:
            x,y,w,h = record['lod'][level]['rect']
            assert x>=2 and y>=2 and x+w+2<=size[0] and y+h+2<=size[1]
    for record in records:
        key = record['planning_id']
        row = lookup[key]
        assert key not in seen and row['name'] == record['name'], key
        seen.add(key)
        if folder.name=='living50':
            row.update(status='Workshop asset',canonical_asset_id=key,reuse_source=folder.name)
            if row['notes'].startswith('Stand-in only:'):
                row['notes']=row['notes'].partition('needs its own art.')[2].strip()
        if row['status'] in ('Missing', 'Stand-in only'):
            row['status'] = 'Workshop asset'
            row['canonical_asset_id'] = row['canonical_asset_id'] or key
        note = f'Living World {folder.name[-2:]} workshop candidate (/Living_World.html). Visual review pending.'
        if note not in row['notes']:
            row['notes'] = (row['notes']+' '+note).strip()
        for field in ('lod0','lod1','lod2','normals','height'):
            if row[field]!='N/A': row[field] = 'Done'
    packs.append(dict(folder=folder.name,entries=records))
ponds = json.loads((assets/'ponds/ponds.json').read_text())
for region in ponds['regions']:
    for layer in ponds['layers']:
        assert (assets/'ponds'/region['id']/(layer+'.png')).is_file()
audit(terrain,packs,rows)
data = json.dumps(dict(packs=packs,ponds=ponds), separators=(',',':'),ensure_ascii=False)
(terrain/'world-index.js').write_text('const world='+data+';\n')
with checklist.open('w',newline='') as stream:
    writer = csv.DictWriter(stream,fieldnames=list(rows[0]))
    writer.writeheader()
    writer.writerows(rows)
print(len(packs),len(seen),sum(r['status']=='Missing' for r in rows))
