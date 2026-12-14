#!/usr/bin/env python3
"""Cuts the Polish Cars II pack into Maluchrite's side sprites.
usage: build-maluch-cars.py <Polish_Cars_II folder>   (writes public/assets/maluch/cars and src/maluch/cars.art.json)
Per car: body_right/body_left (rig body, plus wing or hardtop depth-merged), wheel (near-side tyre around its hub), front/rear (assembled sprite)."""
import json, sys, os
import numpy as np
from PIL import Image

SRC = sys.argv[1]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'public/assets/maluch/cars')
CARS = ['04_Zuk_A06B', '05_Warszawa_M20', '06_Arrinera_Hussarya_GT', '07_Syrena_Sport', '08_Polonez_1500']

def cell(path, i, mode='RGBA'):
    im = Image.open(path)
    x, y = (i % 8) * 256, (i // 8) * 256
    return im.crop((x, y, x + 256, y + 256)).convert(mode) if mode else im.crop((x, y, x + 256, y + 256))

def depth(path, i):
    im = np.array(Image.open(path).crop(((i % 8) * 256, (i // 8) * 256, (i % 8) * 256 + 256, (i // 8) * 256 + 256))).astype(np.float64)
    return (im - 32768) * 128 / 32767

def part(d, name, i, layer='lit'):
    base = f'{SRC}/{d}/rig/{name}'
    return np.array(cell(f'{base}/{layer}.png', i)), depth(f'{base}/depth.png', i)

def body(d, i, layer='lit'):
    """The rig body with every other rig piece (not wheels) merged on depth."""
    rgba, dep = part(d, 'body', i, layer)
    for extra in ('wing', 'hardtop'):
        if os.path.isdir(f'{SRC}/{d}/rig/{extra}'):
            e, ed = part(d, extra, i, layer)
            win = (e[..., 3] > 0) & ((rgba[..., 3] == 0) | (ed > dep))
            rgba[win] = e[win]; dep[win] = ed[win]
    return Image.fromarray(rgba)

def bbox(im):
    return im.getchannel('A').getbbox()

PPM = 44   # game pixels per metre

def geometry(im, bb):
    """Nose, tail, belly, roof line and head of the right-view body, in metres from the hub midpoint (x forward, y down)."""
    a = np.array(im.getchannel('A')) > 0
    def top(x):
        col = np.nonzero(a[:, int(round(x))])[0]
        return (col[0] - 128) / PPM if len(col) else 0
    def bottom(x):
        col = np.nonzero(a[:, int(round(x))])[0]
        return (col[-1] + 1 - 128) / PPM if len(col) else 0
    front, rear = (bb[2] - 128) / PPM, (bb[0] - 128) / PPM
    L = bb[2] - bb[0]
    fx = lambda f: bb[0] + f * L
    ex = lambda f: round((fx(f) - 128) / PPM, 3)
    roof = [[ex(f), round(top(fx(f)) + 0.08, 3)] for f in (0.7, 0.5, 0.28)]
    belly = round(min(bottom(128), bottom(fx(0.5))) - 0.1, 3)
    return {'front': round(front, 3), 'rear': round(rear, 3), 'belly': belly, 'roof': roof, 'head': [0.1, round(top(128 + 0.1 * PPM) + 0.34, 3)]}

os.makedirs(OUT, exist_ok=True)
meta = []
for n, d in enumerate(CARS):
    m = json.load(open(f'{SRC}/{d}/manifest.json'))
    folder = os.path.join(OUT, str(n + 1)); os.makedirs(folder, exist_ok=True)
    wb, r = m['wheelbasePx'], m['tyreRadiusPx']
    info = {'id': d, 'name': m['name'], 'wheelbase': wb, 'tyre': r}
    for side, i in (('right', 14), ('left', 10)):
        im = body(d, i); bb = bbox(im)
        if side == 'right': info['geo'] = geometry(im, bb)
        im.crop(bb).save(f'{folder}/body_{side}.png')
        # for night lighting: the flat colour and the surface normals (the assembled sprite's; flat where nothing shows)
        crop = (bb[0], bb[1], bb[2], bb[3])
        Image.fromarray(np.array(body(d, i, 'albedo'))).crop(crop).save(f'{folder}/albedo_{side}.png')
        nm = np.array(cell(f'{SRC}/{d}/atlas/normal.png', i, 'RGB'))
        nm[(nm.sum(2) == 0)] = (128, 128, 255)
        Image.fromarray(nm).crop(crop).save(f'{folder}/normal_{side}.png')
        # lights: three frames side by side (headlamps, brake lamps, indicators), the pack's emission channels coloured
        em = np.array(cell(f'{SRC}/{d}/atlas/emission.png', i))[bb[1]:bb[3], bb[0]:bb[2]]
        w = bb[2] - bb[0]; strip = np.zeros((bb[3] - bb[1], w * 3, 4), np.uint8)
        for k, (chan, col) in enumerate(((em[..., 0], (255, 244, 176)), (em[..., 1], (255, 42, 26)), (np.maximum(em[..., 2], em[..., 3]), (255, 176, 0)))):
            on = chan > 0
            strip[:, k * w:(k + 1) * w][on] = (*col, 255)
        Image.fromarray(strip).save(f'{folder}/lights_{side}.png')
        info[side] = [bb[0] - 128, bb[1] - 128]            # sprite's top-left from the pivot (the hub midpoint)
        info[side + 'Size'] = [bb[2] - bb[0], bb[3] - bb[1]]
    s = int(r + 2)
    wh = cell(f'{SRC}/{d}/rig/wheel_FR/lit.png', 14)
    hubx = 128 + wb / 2                                      # front axle in the right view
    wh.crop((round(hubx) - s, 128 - s, round(hubx) + s, 128 + s)).save(f'{folder}/wheel.png')
    info['wheelSize'] = 2 * s
    for name, i in (('front', 8), ('rear', 12)):
        im = cell(f'{SRC}/{d}/atlas/lit.png', i); bb = bbox(im)
        im.crop(bb).save(f'{folder}/{name}.png')
        info[name] = [bb[0] - 128, bb[1] - 128]
    meta.append(info)
json.dump(meta, open(os.path.join(ROOT, 'src/maluch/cars.art.json'), 'w'), indent=1)
print(json.dumps(meta, indent=1))
