/**
 * Imports the sprites of the Scrypture Studio V2 pack that the studio shelf (build-catalog.mjs) does not carry: its sky, distance, ground,
 * water, effects and background layers (the studio shelf takes only the "props" layer). They keep the pack's own atlas pages, so they get
 * a shelf of their own: public/assets/catalog/pack2-N.png (albedo), pack2-N-n.png (normal), pack2-N-e.png (emissive) and pack2.json.
 * Animated sprites list every frame. Nothing in the app reads this shelf yet.
 *
 *   node scripts/build-pack-v2.mjs <path to Scrypture_Studio_V2_Catalogued>
 */
import { copyFileSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const pack = process.argv[2];
if (!pack) { console.error('usage: node scripts/build-pack-v2.mjs <path to Scrypture_Studio_V2_Catalogued>'); process.exit(1); }
const out = join(ROOT, 'public/assets/catalog');
mkdirSync(out, { recursive: true });
const cat = JSON.parse(readFileSync(join(pack, 'catalogue.json'), 'utf8'));
const have = new Set(JSON.parse(readFileSync(join(out, 'studio.json'), 'utf8')).entries.map(e => e.id.slice(2)));
const extra = cat.assets.filter(a => !have.has(a.id));
const pages = [...new Set(extra.flatMap(a => a.frames.map(f => f[0])))].sort((a, b) => a - b);
const file = (p, k) => join(pack, 'atlases', `${String(p).padStart(2, '0')}_${k}.png`);
for (const p of pages) {
  for (const [k, suffix] of [['albedo', ''], ['normal', '-n'], ['emissive', '-e']]) {
    if (existsSync(file(p, k))) copyFileSync(file(p, k), join(out, `pack2-${p}${suffix}.png`));
  }
}
const entries = extra.map(a => ({
  id: `p2-${a.id}`, name: a.name, cat: a.category, set: a.setId, layer: a.layer, mat: a.material,
  emits: a.emits || undefined, lit: a.lit || undefined, tileable: a.tileable || undefined, size: a.size, pivot: a.pivot,
  frames: a.frames, fps: a.fps || undefined,
}));
writeFileSync(join(out, 'pack2.json'), JSON.stringify({ revision: cat.artworkRevision, pages, normals: true, emissive: true, entries }) + '\n');
console.log('pack2 shelf', entries.length, 'sprites,', entries.reduce((n, e) => n + e.frames.length, 0), 'frames,', pages.length, 'pages');
