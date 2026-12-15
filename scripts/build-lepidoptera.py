#!/usr/bin/env python3
"""
Packs the Lepidoptera pack's colour sprites (24 species, 3 sizes, 2 wing poses) into one small atlas for the pen's insects (ui/penLife.ts).

  python3 scripts/build-lepidoptera.py ~/Downloads/Scrypture_Lepidoptera_PBR_24species_3LOD_2poses

The atlas is a grid of 18-pixel cells, 14 to a row: cell (lod * 24 + species) * 2 + pose, the sprite centred in its cell (one clear pixel round
the 16-pixel ones). Species in the catalog's order: the 12 butterflies, then the 12 moths. Pose 0 spread, 1 raised. Only the albedo is used;
the pack's normal, height and ORM maps are not (yet).
"""
import json, sys
from pathlib import Path
from PIL import Image

CELL, COLS, LODS = 18, 14, 3
src = Path(sys.argv[1]).expanduser()
cat = json.loads((src / 'catalog.json').read_text())
species = cat['species']
assert len(species) == 24, len(species)
n = LODS * len(species) * 2
atlas = Image.new('RGBA', (COLS * CELL, -(-n // COLS) * CELL), (0, 0, 0, 0))
for k, sp in enumerate(species):
    for lod in sp['lods']:
        for p, fr in enumerate(lod['frames']):
            assert fr['pose'] == ('spread', 'raised')[p]
            im = Image.open(src / fr['file']).convert('RGBA')
            assert im.size == tuple(lod['size']), (fr['file'], im.size)
            c = (lod['lod'] * len(species) + k) * 2 + p
            off = (CELL - im.size[0]) // 2
            atlas.paste(im, ((c % COLS) * CELL + off, (c // COLS) * CELL + off))
out = Path(__file__).resolve().parent.parent / 'public' / 'assets' / 'lepidoptera'
out.mkdir(parents=True, exist_ok=True)
atlas.save(out / 'lepidoptera.png', optimize=True)
(out / 'species.json').write_text(json.dumps([{'id': s['id'], 'slug': s['slug'], 'name': s['name'], 'scientificName': s['scientificName'], 'group': s['group']} for s in species], indent=1) + '\n')
print(out / 'lepidoptera.png', atlas.size)
