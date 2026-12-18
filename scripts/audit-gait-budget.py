"""Estimate RGBA8 costs from the V2 gait archive. No runtime assets are written."""
from pathlib import Path
from argparse import ArgumentParser
from collections import defaultdict
import csv, json, zipfile, hashlib
from PIL import Image

root = Path(__file__).resolve().parents[1]
parser = ArgumentParser(description=__doc__)
parser.add_argument('archive', nargs='?', type=Path, default=root / 'Scrypture_Animal_Gaits_V2.zip')
parser.add_argument('--output', type=Path, default=root / 'docs' / 'pen-gait-budget.csv')
args = parser.parse_args()
groups = defaultdict(list)
with zipfile.ZipFile(args.archive) as z:
    rows = json.loads(z.read('Scrypture/gaits/manifest.json'))
    for row in rows:
        groups[row['parent']].append(row)
    report = []
    shared = {}
    for parent, pair in sorted(groups.items(), key=lambda kv: (not kv[0].startswith('file/birds/'), kv[0])):
        assert sorted(r['mode'] for r in pair) == ['run', 'walk'], parent
        item = dict(parent=parent, group=pair[0]['subject'], name=pair[0]['name'].rsplit(' · ', 1)[0])
        item['frames'] = sum(len(r['poses']) for r in pair)
        for j in range(3):
            raw = trimmed = 0
            for r in pair:
                level = r['levels'][j]
                w, h, n = level['w'], level['h'], len(r['poses'])
                raw += w*h*n*4
                with z.open('Scrypture/'+level['maps']['albedo']) as src, Image.open(src) as strip:
                    assert strip.size == (w*n, h), r['id']
                    alpha = strip.getchannel('A')
                    for k in range(n):
                        x,y,u,v = alpha.crop((k*w,0,(k+1)*w,h)).getbbox()
                        trimmed += (u-x+4)*(v-y+4)*4
            item[f'L{j}_rgba_bytes'] = raw
            item[f'L{j}_trim_gutter_bytes'] = trimmed
        signature = tuple(
            (r['mode'],r['fps'],len(r['poses']),level['w'],level['h'],tuple(level['pivot']),
             tuple((channel,hashlib.sha256(z.read('Scrypture/'+path)).digest())
                   for channel,path in sorted(level['maps'].items())))
            for r in sorted(pair,key=lambda row: row['mode']) for level in r['levels'])
        item['shared_art_key'] = shared.setdefault(signature, parent)
        report.append(item)
with args.output.open('w', newline='') as f:
    writer = csv.DictWriter(f, fieldnames=list(report[0]))
    writer.writeheader()
    writer.writerows(report)
print(len(report), 'pairs,', sum(r['frames'] for r in report), 'frames')
print(len(shared), 'unique art pairs')
for key in list(report[0])[4:-1]:
    print(key, round(sum(r[key] for r in report)/2**20, 3), 'MiB, unique',round(sum(r[key] for r in report if r['parent']==r['shared_art_key'])/2**20,3))
