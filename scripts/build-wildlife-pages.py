"""Compile approved wildlife art into small, versioned texture pages (albedo only).

Birds: walk and hop come from the V2 gait archive (three LODs, 96/48/24 px cells); idle, peck and flight come from the
game's own 5-frame strip (one native level). Frame size and ground row per species are read from src/domain/birds.ts.

Output (content-hashed, deterministic):
  public/assets/wildlife/<hash>/manifest.json
  public/assets/wildlife/<hash>/page-N.png
  public/assets/wildlife/current.json        {"dir": "<hash>"}  (the runtime's pointer)

Run from the repository root:
  python3 scripts/build-wildlife-pages.py [Scrypture_Animal_Gaits_V2.zip] [--approved art/wildlife-approved.json]
Verify with scripts/verify-wildlife-pages.py.
"""
from pathlib import Path
from argparse import ArgumentParser
import hashlib, io, json, re, shutil, zipfile
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
GUTTER = 2
PAGE = 1024
# Estimated (not measured): the game's hop speed (14 px/s in its own pixels) x one 0.8 s walk cycle, in canvas pixels; the hop clip a little longer.
STRIDE_CANVAS = {'walk': 11.2, 'run': 16.0}

ap = ArgumentParser(description=__doc__)
ap.add_argument('archive', nargs='?', type=Path, default=ROOT / 'Scrypture_Animal_Gaits_V2.zip')
ap.add_argument('--approved', type=Path, default=ROOT / 'art' / 'wildlife-approved.json')
ap.add_argument('--out', type=Path, default=ROOT / 'public' / 'assets' / 'wildlife')
args = ap.parse_args()

cfg = json.loads(args.approved.read_text())
approved = cfg['approved']            # bird art ids (game species files), e.g. "b02"
animals = cfg.get('animals', [])      # ambient wildlife with gait clips only: [{"id": "ACT-M03-10", "name": "Brown hare"}]
CANVAS_UNIT = 3                       # level-0 art pixels to one canvas pixel (the same as a bird: 96 px cells over 32 px frames)

# species: id -> (frame, ground), from the game's own table
species = {}
for m in re.finditer(r"mk\('(b\d+)',\s*'[^']*',\s*'[^']*',\s*'[^']*'(?:,\s*(\d+))?(?:,\s*(\d+))?\)", (ROOT / 'src' / 'domain' / 'birds.ts').read_text()):
    species[m.group(1)] = (int(m.group(2) or 32), int(m.group(3) or 27))


def trim(img):
    """-> (cropped RGBA image, (ox, oy)) or None for a blank frame"""
    box = img.getchannel('A').getbbox()
    if not box:
        return None
    return img.crop(box), (box[0], box[1])


def extrude(img):
    """RGBA image grown by GUTTER pixels on every side, edge colours repeated"""
    a = np.asarray(img)
    return Image.fromarray(np.pad(a, ((GUTTER, GUTTER), (GUTTER, GUTTER), (0, 0)), mode='edge'), 'RGBA')


def build():
    clips = {}      # art id -> {clip name: {...}}
    aliases = {}    # gameplay id -> art id
    frames_by_group = {}   # group -> list of (clip key, [(key, (img, origin))])
    with zipfile.ZipFile(args.archive) as z:
        rows = json.loads(z.read('Scrypture/gaits/manifest.json'))
        by_parent = {}
        for r in rows:
            by_parent.setdefault(r['parent'], []).append(r)
        sigs = {}

        def signature(parent):   # same definition as audit-gait-budget.py: art shared across parents
            if parent not in sigs:
                sigs[parent] = tuple((r['mode'], r['fps'], len(r['poses']), lv['w'], lv['h'], tuple(lv['pivot']),
                                      tuple((c, hashlib.sha256(z.read('Scrypture/' + p)).digest()) for c, p in sorted(lv['maps'].items())))
                                     for r in sorted(by_parent[parent], key=lambda r: r['mode']) for lv in r['levels'])
            return sigs[parent]

        for art in approved:
            frame, ground = species[art]
            parent = f'file/birds/{art}.png'
            pair = by_parent[parent]
            assert sorted(r['mode'] for r in pair) == ['run', 'walk'], parent
            l0cell = pair[0]['levels'][0]['w']
            assert l0cell % frame == 0 or (l0cell * 2) % frame == 0, (art, l0cell, frame)
            unit = l0cell / frame   # level-0 gait pixels to one canvas pixel (blue tit: 96 / 32 = 3)
            aliases[art] = art
            entry = {}
            for r in sorted(pair, key=lambda r: r['mode']):
                clip = {'source': 'gait', 'fps': r['fps'], 'loop': True, 'facing': 'right', 'style': r['style'],
                        'strideL0': round(STRIDE_CANVAS[r['mode']] * unit, 3), 'strideSource': 'estimated', 'levels': []}
                for j, lv in enumerate(r['levels']):
                    n, w, h = len(r['poses']), lv['w'], lv['h']
                    with z.open('Scrypture/' + lv['maps']['albedo']) as f:
                        strip = Image.open(f).convert('RGBA')
                    assert strip.size == (w * n, h), r['id']
                    cl = {'group': f'L{j}', 'unit': 2 ** j, 'cell': [w, h], 'pivot': lv['pivot'], 'frames': []}
                    items = []
                    for k in range(n):
                        t = trim(strip.crop((k * w, 0, (k + 1) * w, h)))
                        assert t, f'blank frame {r["id"]} L{j} #{k}'
                        items.append(((art, r['mode'], j, k), t))
                        cl['frames'].append({'ox': t[1][0], 'oy': t[1][1], 'w': t[0].width, 'h': t[0].height})
                    frames_by_group.setdefault(cl['group'], []).append(items)
                    clip['levels'].append(cl)
                entry[r['mode']] = clip
            # the game's own strip: idle, peck, flight. One native level (a canvas pixel is `unit` level-0 pixels)
            sprite = Image.open(ROOT / 'public' / 'assets' / 'birds' / f'{art}.png').convert('RGBA')
            assert sprite.size == (frame * 5, frame), (art, sprite.size, frame)
            for name, idx in (('idle', [0]), ('peck', [1]), ('flight', [2, 3, 4])):
                clip = {'source': 'strip', 'fps': 12 if name == 'flight' else 3, 'loop': name != 'idle', 'facing': 'right', 'canvasUnit': unit, 'levels': []}
                cl = {'group': 'N', 'unit': unit, 'cell': [frame, frame], 'pivot': [frame // 2, ground], 'frames': []}
                items = []
                for n, k in enumerate(idx):
                    t = trim(sprite.crop((k * frame, 0, (k + 1) * frame, frame)))
                    assert t, f'blank strip frame {art} #{k}'
                    items.append(((art, name, 0, n), t))
                    cl['frames'].append({'ox': t[1][0], 'oy': t[1][1], 'w': t[0].width, 'h': t[0].height})
                frames_by_group.setdefault('N', []).append(items)
                clip['levels'].append(cl)
                entry[name] = clip
            # The gait art is drawn smaller (or larger) in its cell than the game's strip is in its own (blue tit: 28 vs 42 level-0 px tall), so idle -> walk
            # would resize the bird. `fit` scales the gait clips to the strip's body, rounded to a quarter.
            body = entry['idle']['levels'][0]['frames'][0]['h'] * unit
            gait = [f['h'] for f in entry['walk']['levels'][0]['frames']]
            fit = round(body / (sum(gait) / len(gait)) * 4) / 4
            assert 0.5 <= fit <= 4, (art, fit)
            for name in ('walk', 'run'):
                entry[name]['fit'] = fit
                for cl in entry[name]['levels']:
                    cl['unit'] = cl['unit'] * fit
            clips[art] = entry
        # other gameplay ids that share a species' art (B01-05 = blue tit)
        by_sig = {signature(f'file/birds/{art}.png'): art for art in approved}
        for p in sorted(by_parent):
            if not p.startswith('file/') and signature(p) in by_sig:   # (a gameplay id whose art is byte-identical)
                aliases[p] = by_sig[signature(p)]
        for a in animals:
            art = a['id']
            pair = by_parent[art]
            assert sorted(r['mode'] for r in pair) == ['run', 'walk'], art
            aliases[art] = art
            entry = {}
            for r in sorted(pair, key=lambda r: r['mode']):
                clip = {'source': 'gait', 'fps': r['fps'], 'loop': True, 'facing': 'right', 'style': r['style'],
                        'strideL0': round(STRIDE_CANVAS[r['mode']] * CANVAS_UNIT, 3), 'strideSource': 'estimated', 'fit': 1, 'levels': []}
                for j, lv in enumerate(r['levels']):
                    n, w, h = len(r['poses']), lv['w'], lv['h']
                    with z.open('Scrypture/' + lv['maps']['albedo']) as f:
                        strip = Image.open(f).convert('RGBA')
                    assert strip.size == (w * n, h), r['id']
                    cl = {'group': f'L{j}', 'unit': 2 ** j, 'cell': [w, h], 'pivot': lv['pivot'], 'frames': []}
                    items = []
                    for k in range(n):
                        t = trim(strip.crop((k * w, 0, (k + 1) * w, h)))
                        assert t, f'blank frame {r["id"]} L{j} #{k}'
                        items.append(((art, r['mode'], j, k), t))
                        cl['frames'].append({'ox': t[1][0], 'oy': t[1][1], 'w': t[0].width, 'h': t[0].height})
                    frames_by_group.setdefault(cl['group'], []).append(items)
                    clip['levels'].append(cl)
                entry[r['mode']] = clip
            entry['_animal'] = True   # (idle is made from the first walk frame once the pages are placed)
            clips[art] = entry
    return clips, aliases, frames_by_group


def pack(frames_by_group):
    """Deterministic shelf packing. A clip (all its frames) stays on one page: when it does not fit what is left, the next page starts."""
    pages, place = [], {}
    for group in sorted(frames_by_group):
        cur = None
        x = y = shelf = 0

        def new_page():
            nonlocal cur, x, y, shelf
            cur = {'group': group, 'items': []}
            pages.append(cur)
            x = y = shelf = 0

        def fits(items, x, y, shelf):
            for _, (img, _) in items:
                gw, gh = img.width + 2 * GUTTER, img.height + 2 * GUTTER
                if x + gw > PAGE:
                    x, y, shelf = 0, y + shelf, 0
                if y + gh > PAGE:
                    return False
                x += gw
                shelf = max(shelf, gh)
            return True
        new_page()
        for items in frames_by_group[group]:
            if cur['items'] and not fits(items, x, y, shelf):
                cur['h'] = y + shelf
                new_page()
            for key, (img, _) in items:
                gw, gh = img.width + 2 * GUTTER, img.height + 2 * GUTTER
                if x + gw > PAGE:
                    x, y, shelf = 0, y + shelf, 0
                assert y + gh <= PAGE, 'a clip is larger than a page'
                cur['items'].append((key, x, y))
                place[key] = (len(pages) - 1, x + GUTTER, y + GUTTER)
                x += gw
                shelf = max(shelf, gh)
        cur['h'] = y + shelf
    return pages, place


def main():
    clips, aliases, frames_by_group = build()
    pages, place = pack(frames_by_group)
    images = {k: t[0] for g in frames_by_group.values() for items in g for k, t in items}
    blobs = []
    for pi, pg in enumerate(pages):
        h = 4
        while h < pg['h']:
            h *= 2
        canvas = Image.new('RGBA', (PAGE, min(h, PAGE)), (0, 0, 0, 0))
        for key, x, y in pg['items']:
            canvas.paste(extrude(images[key]), (x, y))
        pg['w'], pg['hpx'] = canvas.size
        blobs.append(canvas)
    # write placements back into the clips
    for art, entry in clips.items():
        for mode, clip in entry.items():
            if mode == '_animal':
                continue
            for j, cl in enumerate(clip['levels']):
                for k, fr in enumerate(cl['frames']):
                    pi, px, py = place[(art, mode, 0 if clip['source'] == 'strip' else j, k)]
                    fr.update({'page': pi, 'x': px, 'y': py})
    for art, entry in clips.items():   # an animal has no idle art of its own: its idle is the first frame of its walk (the same rectangles, no new pixels)
        if entry.pop('_animal', False):
            walk = entry['walk']
            entry['idle'] = {'source': 'gait', 'alias': 'walk:0', 'fps': 1, 'loop': False, 'facing': 'right', 'fit': 1, 'canvasUnit': CANVAS_UNIT,
                             'levels': [{**{k: v for k, v in cl.items() if k != 'frames'}, 'frames': [dict(cl['frames'][0])]} for cl in walk['levels']]}
    manifest = {
        'version': 1, 'gutter': GUTTER,
        'pages': [{'id': i, 'group': pg['group'], 'file': f'page-{i}.png', 'w': pg['w'], 'h': pg['hpx']} for i, pg in enumerate(pages)],
        'ids': dict(sorted(aliases.items())),
        'art': clips,
    }
    digest = hashlib.sha256()
    for im in blobs:
        digest.update(im.tobytes())
    digest.update(json.dumps(manifest, sort_keys=True, separators=(',', ':')).encode())
    h = digest.hexdigest()[:12]
    manifest['hash'] = h
    out = args.out / h
    if args.out.exists():
        for d in args.out.iterdir():
            if d.is_dir() and d.name != h:
                shutil.rmtree(d)
    out.mkdir(parents=True, exist_ok=True)
    for i, im in enumerate(blobs):
        buf = io.BytesIO()
        im.save(buf, 'PNG', optimize=False)
        (out / f'page-{i}.png').write_bytes(buf.getvalue())
    (out / 'manifest.json').write_text(json.dumps(manifest, sort_keys=True, indent=1) + '\n')
    (args.out / 'current.json').write_text(json.dumps({'dir': h}) + '\n')
    total = sum(im.width * im.height * 4 for im in blobs)
    print(f'wildlife pages {h}: {len(pages)} pages, {total / 2**20:.3f} MiB RGBA8, {len(clips)} species, {len(aliases)} ids')
    for p in manifest['pages']:
        used = sum(f['w'] * f['h'] for a in clips.values() for c in a.values() for l in c['levels'] if l['group'] == p['group'] for f in l['frames'] if f['page'] == p['id'])
        print(f"  page {p['id']} {p['group']} {p['w']}x{p['h']}  fill {used / (p['w'] * p['h']):.0%}")


main()
