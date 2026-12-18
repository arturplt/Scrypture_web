"""The builder's "Animals" shelf (shelf `fauna`): a still figure of every animal we have, as sprite pages like the other shelves.
  * the 99 reviewed birds, butterflies and moths (public/assets/terrain/fauna-review): the idle pose of each, with its normal map, at three sizes;
  * the 142 animals of the Faunarite wildlife book (public/assets/wildlife-book): the resting pose of its four-pose study, at two sizes (no normal map: drawn unlit).
Writes public/assets/catalog/fauna-<page>.png (+ -n.png for the pages that hold reviewed sprites), fauna-lod1-<page>.png, fauna-lod2-<page>.png and fauna.json.
Each sprite is cropped to its pixels; its foot (pivot) follows the crop. Python 3.10+, Pillow.   Usage: python3 scripts/build-fauna-shelf.py
"""
import json, re
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
out = root / 'public/assets/catalog'
PAD, SIDE = 2, 1024

class Packer:
    """shelf packing onto SIDE x SIDE pages; `fresh()` starts a new page (so pages with normal maps and pages without are kept apart)"""
    def __init__(self, normals=False):
        self.pages = []; self.normals = normals; self.x = self.y = self.row = 0
    def fresh(self):
        self.pages.append([Image.new('RGBA', (SIDE, SIDE)), Image.new('RGBA', (SIDE, SIDE), (128, 128, 255, 0)) if self.normals else None]); self.x = self.y = self.row = 0
    def add(self, im, normal=None):
        w, h = im.size
        if not self.pages: self.fresh()
        if self.x + w + PAD > SIDE: self.x, self.y, self.row = 0, self.y + self.row + PAD, 0
        if self.y + h + PAD > SIDE: self.fresh()
        page = len(self.pages) - 1
        self.pages[page][0].paste(im, (self.x, self.y))
        if normal is not None and self.pages[page][1] is not None: self.pages[page][1].paste(normal, (self.x, self.y))
        at = (page, self.x, self.y)
        self.x += w + PAD; self.row = max(self.row, h)
        return at

def crop(im, normal=None, pivot=None):
    """crops to the pixels that are drawn; the pivot (default: the middle of the bottom) follows"""
    box = im.getchannel('A').point(lambda v: 255 if v else 0).getbbox()
    if not box: return None
    px, py = pivot if pivot else ((box[0] + box[2]) // 2, box[3] - 1)
    c = im.crop(box); n = normal.crop(box) if normal is not None else None
    return c, n, [min(max(px - box[0], 0), c.width - 1), min(max(py - box[1], 0), c.height - 1)]

main, lod1, lod2 = Packer(normals=True), Packer(), Packer()
entries = []

def put(id_, name, cat, group, levels):
    """levels: [(albedo, normal|None, pivot|None)] for lod0, lod1, lod2 (the later ones may be missing)"""
    e = {'id': 'f-' + id_, 'name': name, 'cat': cat, 'group': group}
    for k, lv in enumerate(levels):
        if lv is None: continue
        r = crop(*lv)
        if not r: return False
        im, nm, pv = r
        pk = (main, lod1, lod2)[k]
        page, x, y = pk.add(im, nm)
        if k == 0: e.update(page=page, rect=[x, y, im.width, im.height], pivot=pv)
        else: e['lod%d' % k] = [page, x, y, im.width, im.height]
    entries.append(e); return True

# 1. the reviewed birds, butterflies and moths: the first (idle) pose of a strip of poses, with normal maps
rev = root / 'public/assets/terrain/fauna-review'
man = json.loads((rev / 'manifest.json').read_text())['entries']
for r in man:
    lv = []
    for k, lod in enumerate(r['lods']):
        side = lod['side']
        a = Image.open(rev / f'LOD{k}/albedo/{r["planning_id"]}.png').convert('RGBA').crop((0, 0, side, side))
        n = Image.open(rev / f'LOD{k}/normal/{r["planning_id"]}.png').convert('RGBA').crop((0, 0, side, side)) if k == 0 else None
        lv.append((a, n, lod['pivot']))
    put(r['planning_id'], r['name'], 'friends', r['group'], lv)
main.fresh()   # (the wildlife book's figures have no normal maps: their pages are their own)
main_normals_pages = len(main.pages) - 1

# 2. the Faunarite wildlife book: the resting pose (the first of four) of its study strip, level 0 and level 1
src = (root / 'src/domain/wildlifeBook.ts').read_text()
book = [json.loads(m.rstrip(',')) for m in re.findall(r'^ (\{"id".*\}),?$', src, re.M)]
for a in book:
    lv = []
    for k in (0, 1):
        f = root / f'public/assets/wildlife-book/{a["id"]}-poses-L{k}.png'
        if not f.exists(): break
        im = Image.open(f).convert('RGBA'); cw = im.width // len(a['poses']['labels'])
        lv.append((im.crop((0, 0, cw, im.height)), None, None))
    if lv: put(a['id'], a['name'], 'friends', a['category'], lv)

for pk, name in ((main, 'fauna'), (lod1, 'fauna-lod1'), (lod2, 'fauna-lod2')):
    for i, (a, n) in enumerate(pk.pages):
        a.save(out / f'{name}-{i}.png', optimize=True)
        if n is not None and i < main_normals_pages: n.save(out / f'{name}-{i}-n.png', optimize=True)
(out / 'fauna.json').write_text(json.dumps({'pages': len(main.pages), 'normalPages': main_normals_pages, 'entries': entries}, ensure_ascii=False, separators=(',', ':')))
print(len(entries), 'figures;', len(main.pages), 'pages,', main_normals_pages, 'with normal maps;', len(lod1.pages), 'lod1,', len(lod2.pages), 'lod2 pages')
