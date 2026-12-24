"""The pen birds' walk, from the gait archive: every species' eight walking frames.

  public/assets/birds/walk/<id>-L<0|1|2>.png   the archive's three sizes, untouched (Faunarite shows them)
  public/assets/birds/walk/<id>.png            the pen's: cut to the size of the bird's standing picture, on the same
                                               frame and ground line, so it does not grow or shrink when it sets off
Run from the repository root:  python3 scripts/build-pen-bird-gaits.py [Scrypture_Animal_Gaits_V2.zip]
"""
from collections import Counter
from pathlib import Path
import io, json, re, sys, zipfile
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'Scrypture_Animal_Gaits_V2.zip'
BIRDS = ROOT / 'public' / 'assets' / 'birds'
OUT = BIRDS / 'walk'
FRAMES = 8


def shrink(src, w, h):
    """To w x h with no new colours: a pixel is solid if 40% of what it covers is, in the colour that covers most of it."""
    if (w, h) == src.size:
        return src
    sw, sh = src.size
    px, out = src.load(), Image.new('RGBA', (w, h))
    for y in range(h):
        y0, y1 = y * sh / h, (y + 1) * sh / h
        for x in range(w):
            x0, x1 = x * sw / w, (x + 1) * sw / w
            seen = Counter()
            solid = 0.0
            for j in range(int(y0), min(sh, int(y1 - 1e-9) + 1)):
                for i in range(int(x0), min(sw, int(x1 - 1e-9) + 1)):
                    c = px[i, j]
                    if c[3] >= 128:
                        a = (min(x1, i + 1) - max(x0, i)) * (min(y1, j + 1) - max(y0, j))
                        seen[c] += a
                        solid += a
            if solid >= 0.4 * (x1 - x0) * (y1 - y0):
                out.putpixel((x, y), seen.most_common(1)[0][0])
    return out


def box(im):
    return im.getchannel('A').point(lambda a: 255 * (a >= 128)).getbbox()


OUT.mkdir(parents=True, exist_ok=True)
frames = {i: int(f or 32) for i, f in re.findall(r"mk\('(b\d+)', (?:'[^']*'|\"[^\"]*\"), '[^']*', '\w+'(?:, (\d+), \d+)?", (ROOT / 'src/domain/birds.ts').read_text())}
assert len(frames) == 120
with zipfile.ZipFile(ARCHIVE) as z:
    rows = {r['parent']: r for r in json.loads(z.read('Scrypture/gaits/manifest.json')) if r['mode'] == 'walk'}
    for bird, f in frames.items():
        r = rows[f'file/birds/{bird}.png']
        assert len(r['poses']) == FRAMES
        levels = []
        for level, lv in enumerate(r['levels']):
            im = Image.open(io.BytesIO(z.read('Scrypture/' + lv['maps']['albedo']))).convert('RGBA')
            assert im.size == (lv['w'] * FRAMES, lv['h']), bird
            im.save(OUT / f'{bird}-L{level}.png', optimize=True)
            levels.append([im.crop((k * lv['w'], 0, (k + 1) * lv['w'], lv['h'])) for k in range(FRAMES)])
        stand = box(Image.open(BIRDS / f'{bird}.png').convert('RGBA').crop((0, 0, f, f)))
        # one cut for all eight frames, so the body and the ground line hold still
        boxes = [box(p) for p in levels[0]]
        union = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
        uw, uh = union[2] - union[0], union[3] - union[1]
        scale = ((stand[2] - stand[0]) / uw + (stand[3] - stand[1]) / uh) / 2
        scale = min(scale, f / uw, stand[3] / uh)
        if abs(scale - 0.5) < 0.07:   # the archive's own middle size fits: use its pixels
            cuts, union = levels[1], None
            boxes = [box(p) for p in cuts]
            u = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
            cuts = [p.crop(u) for p in cuts]
        else:
            w, h = max(1, round(uw * scale)), max(1, round(uh * scale))
            cuts = [shrink(p.crop(union), w, h) for p in levels[0]]
        w, h = cuts[0].size
        x = max(0, min(f - w, round((stand[0] + stand[2] - w) / 2)))
        y = stand[3] - h
        strip = Image.new('RGBA', (f * FRAMES, f))
        for k, cut in enumerate(cuts):
            strip.paste(cut, (k * f + x, y))
        strip.save(OUT / f'{bird}.png', optimize=True)
print(len(frames), 'birds,', len(list(OUT.glob('*.png'))), 'strips,', round(sum(p.stat().st_size for p in OUT.glob('*.png')) / 1024), 'KiB')
