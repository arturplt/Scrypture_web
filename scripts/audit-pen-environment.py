"""Build a routing inventory and compare candidate counts for valley row queries."""
from pathlib import Path
from collections import Counter, defaultdict
import argparse, csv, json, math, zipfile

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('archive', nargs='?', type=Path, default=root/'Scrypture_Living_World_Gaits_V2.zip')
parser.add_argument('--output', type=Path, default=root/'docs/pen-environment-inventory.csv')
args = parser.parse_args()
with zipfile.ZipFile(args.archive) as z:
    records = json.loads(z.read('Scrypture/catalogue.js')[14:-1])
    paths = set(z.namelist())
candidates = defaultdict(set)
for page in sorted((root/'public/assets/catalog').glob('*.json')):
    for entry in json.loads(page.read_text()).get('entries', []):
        for key in [entry['id'],*entry.get('planningIds',[])]:
            candidates[key].add(page.stem+'/'+entry['id'])
checklist = {}
with (root/'docs/living-pen-checklist.csv').open() as f:
    for line in csv.DictReader(f):
        checklist[line['planning_id']] = line['status']

def route(s, group):
    if s=='Interface': return None
    if s=='Wildlife':
        return {'Tracks and signs':'4 Signs','Dams and nests':'4 Habitat structures'}.get(group)
    if s=='Fishing':
        if group in ('Beaver angler','Coastal fish','Freshwater and migratory fish'):return None
        return '5 Fishing equipment and FX'
    if s=='Plants':
        return {'Trees':'3 Trees','Roots':'4 Subsurface','Water plants':'4 Wetland',
                'Deadwood':'2 Static dressing','Fungi':'3 Fungi','Crops and gardens':'3 Crops'}.get(group,'3 Flora')
    if s=='Terrain':
        return {'Rocks':'2 Static dressing','Ground surfaces':'2 Ground','Burrows':'4 Subsurface',
                'Soil':'4 Subsurface'}.get(group,'5 Landscape')
    return {'Buildings':'2 Structures','Water':'4 Water','Habitats':'4 Habitat changes',
            'Objects':'2 Objects','Vehicles':'5 Vehicles and track','Sky and effects':'5 Sky and FX'}[s]

rows=[]
for r in records:
    track=route(r['section'],r['subject'])
    if not track: continue
    levels=r['levels']
    notes=[r.get('flag',''),r.get('lodNote','')]
    if len(levels)!=3:notes.append('check LOD count')
    if any(not l.get('pivot') for l in levels):notes.append('verify pivot')
    if any('albedo' not in l['maps'] or any('Scrypture/'+p not in paths for p in l['maps'].values()) for l in levels):
        notes.append('missing reference')
    key=r['id']
    rows.append(dict(route=track,section=r['section'],group=r['subject'],id=key,name=r['name'],
        source=r['source'],poses=len(r['poses']),catalog_candidates=' | '.join(sorted(candidates.get(key,()))),
        checklist_status=checklist.get(key,''),notes=' | '.join(filter(None,notes)),
        **{'L'+str(i)+'_maps':','.join(l['maps']) for i,l in enumerate(levels)}))
rows.sort(key=lambda r:(r['route'],r['group'],r['id']))
assert len(set(r['id'] for r in rows))==len(rows)
with args.output.open('w',newline='') as f:
    writer=csv.DictWriter(f,fieldnames=rows[0].keys(),lineterminator='\n')
    writer.writeheader()
    writer.writerows(rows)
print(len(rows),Counter(r['route'] for r in rows))
for label,rs in [('all',rows),('core',[r for r in rows if r['section'] in ('Plants','Objects','Terrain','Buildings','Water')])]:
    print(label,len(rs),'candidate links',sum(bool(r['catalog_candidates']) for r in rs))
    for tag in ('Integer enlargement','no visible pixels','verify pivot','missing reference','check LOD count'):
        print(tag,sum(tag in r['notes'] for r in rs))

# Reproduce things() point inclusion with a synthetic +/-2 pen-width half-span.
flora=json.loads((root/'public/assets/vale/valley.json').read_text())['flora']
loop=128
bins=defaultdict(list)
for i,(x,depth,*_) in enumerate(flora):
    bins[min(3,max(0,math.floor(depth*4))),math.floor(x)%loop].append(i)
for span in (1,2,4):
    counts=[]
    for k in range(loop*8):
        pos=k/8
        def matches(i):return abs((flora[i][0]-pos+loop/2)%loop-loop/2)<=span
        expected=[set() for _ in range(4)]
        for i,(_,depth,*_) in enumerate(flora):
            if matches(i):expected[min(3,max(0,math.floor(depth*4)))].add(i)
        for row in range(4):
            ids=[i for b in range(math.floor(pos-span),math.floor(pos+span)+1) for i in bins[row,b%loop]]
            assert {i for i in ids if matches(i)}==expected[row]
            counts.append(len(ids))
    print('half-span',span,'queries',len(counts),'full scan',len(flora),'mean',round(sum(counts)/len(counts),2),'max',max(counts))
