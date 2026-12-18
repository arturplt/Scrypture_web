"""Check compiled wildlife pages against their sources (run after build-wildlife-pages.py).

For every frame: rebuild it from the page and compare the visible RGBA pixels and the pivot with the source;
reject overlaps, out-of-bounds rectangles, missing clips, blank frames, wrong gutters and unknown ids.
  python3 scripts/verify-wildlife-pages.py [Scrypture_Animal_Gaits_V2.zip]
"""
from pathlib import Path
from argparse import ArgumentParser
import json, re, zipfile, sys
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ap = ArgumentParser(description=__doc__)
ap.add_argument('archive', nargs='?', type=Path, default=ROOT / 'Scrypture_Animal_Gaits_V2.zip')
ap.add_argument('--dir', type=Path, default=ROOT / 'public' / 'assets' / 'wildlife')
args = ap.parse_args()

cur = json.loads((args.dir / 'current.json').read_text())['dir']
base = args.dir / cur
man = json.loads((base / 'manifest.json').read_text())
G = man['gutter']
ground = {m.group(1): int(m.group(3) or 27) for m in re.finditer(r"mk\('(b\d+)',\s*'[^']*',\s*'[^']*',\s*'[^']*'(?:,\s*(\d+))?(?:,\s*(\d+))?\)", (ROOT / 'src' / 'domain' / 'birds.ts').read_text())}
errors = []
bad = errors.append

pages = {}
for p in man['pages']:
    im = Image.open(base / p['file']).convert('RGBA')
    if im.size != (p['w'], p['h']):
        bad(f"page {p['id']} is {im.size}, manifest says {(p['w'], p['h'])}")
    pages[p['id']] = np.asarray(im)

claimed = {i: np.zeros(a.shape[:2], bool) for i, a in pages.items()}




with zipfile.ZipFile(args.archive) as z:
    rows = {r['id']: r for r in json.loads(z.read('Scrypture/gaits/manifest.json'))}
    strips = {}
    n = 0
    for art, entry in man['art'].items():
        bird = re.fullmatch(r'b\d+', art) is not None
        for need in ('walk', 'run', 'idle') + (('peck', 'flight') if bird else ()):
            if need not in entry:
                bad(f'{art}: missing clip {need}')
        for mode, clip in entry.items():
            if not clip['levels']:
                bad(f'{art}/{mode}: no levels')
            if clip.get('alias'):   # an animal's idle: the same rectangles as its first walk frame, at every level
                src, k0 = clip['alias'].split(':')
                for j, cl in enumerate(clip['levels']):
                    if cl['frames'] != [entry[src]['levels'][j]['frames'][int(k0)]]:
                        bad(f'{art}/{mode} L{j}: not the first walk frame')
                continue
            for j, cl in enumerate(clip['levels']):
                if clip['source'] == 'gait':
                    row = next(r for r in rows.values() if r['parent'] == (f'file/birds/{art}.png' if bird else art) and r['mode'] == mode)
                    lv = row['levels'][j]
                    w, h = lv['w'], lv['h']
                    if cl['cell'] != [w, h] or cl['pivot'] != lv['pivot']:
                        bad(f'{art}/{mode} L{j}: cell or pivot differs from the source')
                    with z.open('Scrypture/' + lv['maps']['albedo']) as f:
                        strip = np.asarray(Image.open(f).convert('RGBA'))
                    if len(cl['frames']) != len(row['poses']):
                        bad(f'{art}/{mode} L{j}: {len(cl["frames"])} frames, source has {len(row["poses"])}')
                    cells = [strip[:, k * w:(k + 1) * w] for k in range(len(row['poses']))]
                else:
                    sprite = np.asarray(Image.open(ROOT / 'public' / 'assets' / 'birds' / f'{art}.png').convert('RGBA'))
                    c = cl['cell'][0]
                    idx = {'idle': [0], 'peck': [1], 'flight': [2, 3, 4]}[mode]
                    cells = [sprite[:, k * c:(k + 1) * c] for k in idx]
                    if cl['pivot'] != [c // 2, ground[art]]:
                        bad(f'{art}/{mode}: unexpected pivot {cl["pivot"]}')
                    if len(cl['frames']) != len(cells):
                        bad(f'{art}/{mode}: {len(cl["frames"])} frames, expected {len(cells)}')
                for k, (fr, cell) in enumerate(zip(cl['frames'], cells)):
                    n += 1
                    tag = f'{art}/{mode} L{j} #{k}'
                    pg = pages.get(fr['page'])
                    if pg is None:
                        bad(f'{tag}: unknown page {fr["page"]}')
                        continue
                    x, y, w_, h_ = fr['x'], fr['y'], fr['w'], fr['h']
                    if w_ <= 0 or h_ <= 0:
                        bad(f'{tag}: empty rectangle')
                        continue
                    if x - G < 0 or y - G < 0 or x + w_ + G > pg.shape[1] or y + h_ + G > pg.shape[0]:
                        bad(f'{tag}: rectangle with gutter leaves the page')
                        continue
                    # the whole padded area must be free, then it is taken
                    pad = claimed[fr['page']][y - G:y + h_ + G, x - G:x + w_ + G]
                    if pad.any():
                        bad(f'{tag}: overlaps another frame')
                    pad[:] = True
                    if cell[:, :, 3].max() == 0:
                        bad(f'{tag}: blank source frame')
                    ys, xs = np.nonzero(cell[:, :, 3])
                    box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
                    if (fr['ox'], fr['oy'], fr['ox'] + w_, fr['oy'] + h_) != box:
                        bad(f'{tag}: trim origin or size differs from the source bounds')
                    want = cell[box[1]:box[3], box[0]:box[2]]
                    got = pg[y:y + h_, x:x + w_]
                    if not np.array_equal(want, got):
                        bad(f'{tag}: pixels differ from the source')
                    # extruded gutter repeats the edge colour
                    ext = np.pad(want, ((G, G), (G, G), (0, 0)), mode='edge')
                    if not np.array_equal(ext, pg[y - G:y + h_ + G, x - G:x + w_ + G]):
                        bad(f'{tag}: gutter is not the extruded edge')
    for gid, art in man['ids'].items():
        if art not in man['art']:
            bad(f'id {gid} maps to unknown art {art}')

if errors:
    print('\n'.join(errors[:40]), file=sys.stderr)
    sys.exit(f'{len(errors)} problems')
print(f'wildlife pages {cur}: {n} frames match their sources; ids {sorted(man["ids"])}')
