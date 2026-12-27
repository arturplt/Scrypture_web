/**
 * The object catalog for Bóbr's valley (/build) and the wild flora along it, from the Scrypture Environment Studio 2.4 pack:
 *
 *  - the Vale shelf: every sprite the Long Vale generator draws (scripts/vendor/long-vale-world.js): its buildings and sites, trees in their
 *    seasons' colours, plants, rocks and props, by day, packed into public/assets/catalog/vale-N.png with vale.json;
 *  - the studio shelf: the studio's illustrated props (catalogue.json, layer "props"), whose albedo atlases are copied as they are
 *    (public/assets/catalog/studio-NN.png), with their normal maps (studio-NN-n.png: the pen lights them by the sun and moon), and studio.json;
 *  - the Tales shelf: the Scrypture Eight Tales pack's sprites (its manifest.json; not Bóbr's own poses), its outer ink cleaned from the colour atlas
 *    (tales-0.png) and its normal atlas copied unchanged (tales-0-n.png) with tales.json;
 *  - public/assets/vale/valley.json: the Vale's natural layout (its flora, with no buildings) and its 64 named stops, in pen widths.
 *
 *   node scripts/build-catalog.mjs <path to environment_studio> <path to Scrypture_Eight_Tales_Normals> [seed]    (default seed: Bracken)
 */
import { existsSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import sharp from 'sharp';
import { cleanTalesEdges } from './tales-edges.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const studio = process.argv[2], tales = process.argv[3];
if (!studio || !tales) { console.error('usage: node scripts/build-catalog.mjs <path to environment_studio> <path to Scrypture_Eight_Tales_Normals> [seed]'); process.exit(1); }
const seed = process.argv[4] || 'Bracken';
const ctx = vm.createContext({ Math, Uint32Array, Uint8ClampedArray, Uint8Array, Map, Set, Array, Object, String, Number, Boolean, JSON, Symbol, Error });
ctx.globalThis = ctx;
vm.runInContext(readFileSync(join(ROOT, 'scripts/vendor/long-vale-world.js'), 'utf8'), ctx);
const V = ctx.ScryptureWorld;
const out = join(ROOT, 'public/assets/catalog');
mkdirSync(out, { recursive: true });

// ---- the Vale shelf
/** the names of the Vale's sprites that are not one of its named forms */
const NAMES = {
  cottage: 'Cottage', inn: 'Inn', mill: 'Windmill', beacon: 'Watchtower', arch: 'Old gate', rune: 'Rune stone',
  lighthouse: 'Lighthouse', tent: 'Camp tent', obelisk: 'Spire', outcrop: 'Sandstone bluff', igloo: 'Igloo', icegate: 'Ice arch',
  snowhut: 'Snow lodge', pavilion: 'Market pavilion', fishrack: 'Fish rack',
  lamp: 'Lamp post', sign: 'Signpost', fence: 'Fence', logs: 'Log pile', cart: 'Cart', mooring: 'Mooring post', buoy: 'Buoy', beachsign: 'Landing sign',
  skerry: 'Skerry', breaker: 'Breaking wave',
  oak: 'Oak', birch: 'Birch', willow: 'Willow', apple: 'Apple tree', fir: 'Fir', palm: 'Palm', acacia: 'Acacia', snowfir: 'Snowy fir',
  fern: 'Fern', bramble: 'Bramble', flowers: 'Wildflowers', reeds: 'Reeds', foxglove: 'Foxgloves', mushrooms: 'Mushrooms', grass: 'Grass tuft', rock: 'Rock', cairn: 'Cairn',
  cactus: 'Cactus', agave: 'Agave', heather: 'Heather', cotton: 'Cotton grass', shell: 'Shells', snowrock: 'Snowy rock', ice: 'Ice crystals',
  sandrock: 'Sandstone rock', rush: 'Rushes', drygrass: 'Dry grass', driftwood: 'Driftwood', snowdrift: 'Snowdrift', reedbloom: 'Marsh flowers',
};
/** the trees' leaf colours (the generator's `leaves`) */
const LEAVES = ['summer', 'red', 'gold', 'evergreen', 'dry', 'spring'];
const STRUCTURES = [...V.houses, ...V.newSites, ...V.extras, ...V.newProps, 'skerry', 'breaker'];
/** what an entry is, for its shelf category and its cost: [category, material] */
function kindOf(type, base) {
  const b = base ?? type;
  if (['lamp', 'beacon', 'lighthouse', 'rune', 'obelisk'].includes(type)) return ['lights', 'magic'];
  if ([...V.houses, ...V.newSites].includes(type)) return type === 'outcrop' ? ['rocks', 'stone'] : ['buildings', 'building'];
  if ([...V.extras, ...V.newProps].includes(type)) return ['props', 'wood'];
  if (type === 'skerry' || type === 'breaker') return ['rocks', 'stone'];
  if (['oak', 'birch', 'willow', 'apple', 'fir', 'palm', 'acacia', 'snowfir'].includes(b)) return ['trees', 'wood'];
  if (['rock', 'cairn', 'sandrock', 'snowrock', 'outcrop', 'ice', 'snowdrift'].includes(b)) return ['rocks', 'stone'];
  if (b === 'driftwood') return ['props', 'wood'];
  if (['flowers', 'foxglove', 'reedbloom', 'heather', 'bramble', 'apple'].includes(b)) return ['plants', 'flower'];
  return ['plants', 'plant'];
}
/** a stable number from a string (a sprite's seed) */
const hashStr = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

const entries = new Map();   // id -> { id, type, form, color, seed, name, cat, mat }
const idOf = (form, color) => `v-${form}${color >= 0 ? `-${color}` : ''}`;
function addEntry(form, color, variant = 0) {
  const spec = V.natureSpec[form];
  const type = spec ? spec.base : form;
  const id = idOf(form, color) + (variant ? `-${variant + 1}` : '');
  if (entries.has(id)) return id;
  const [cat, mat] = kindOf(form, spec?.base);
  let name = spec ? spec.name : NAMES[form] ?? form;
  if (color >= 0 && ['oak', 'birch', 'willow', 'apple', 'fir', 'bramble'].includes(type)) name += ` · ${LEAVES[color]}`;
  if (variant) name += ` · ${variant + 1}`;
  entries.set(id, { id, type, form, color, variant, seed: hashStr(id) % 100000 + 1, name, cat, mat });
  return id;
}
// the natural layout's flora, each kind in the colours it grows in
const natural = V.plan(seed, false);
const flora = natural.objects.map(o => ({ o, e: addEntry(o.form || o.type, o.color) }));
// every named form (not the distant ones, which are drawn small, far off), the trees in each of their colours
for (const [form, spec] of Object.entries(V.natureSpec)) if (spec.group !== 'distance') addEntry(form, ['oak', 'birch', 'fir'].includes(spec.base) ? 0 : -1);
for (const t of ['willow', 'apple']) for (const c of [0, 1, 2, 5]) addEntry(t, c);
for (const t of ['oakCrown', 'birchCrown', 'firCrown']) for (const c of [0, 1, 2, 3, 4, 5]) addEntry(t, c);
for (const t of [...V.newTrees, ...V.newPlants, ...V.plants]) if (!V.natureSpec[t]) addEntry(t, t === 'bramble' ? 0 : -1);
for (const t of STRUCTURES) { addEntry(t, -1, 0); if ([...V.houses, ...V.newSites].includes(t)) addEntry(t, -1, 1); }

/** a sprite trimmed to what it shows; its foot is the sprite's bottom middle (where the generator stands it) */
function render(e) {
  const img = V.sprite(e.form, e.seed, 'full', e.color);
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.buf[x + y * img.w]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = img.buf[x0 + x + (y0 + y) * img.w], o = (x + y * w) * 4;
    if (!c) continue;
    rgba[o] = c >> 16 & 255; rgba[o + 1] = c >> 8 & 255; rgba[o + 2] = c & 255; rgba[o + 3] = 255;
  }
  return { w, h, rgba, pivot: [(img.w >> 1) - x0, img.h - 1 - y0] };
}
/** packs pictures into pages `size` wide, tallest first, in shelves */
function pack(items, size) {
  const pages = [];
  let page = null, x = 0, y = 0, shelf = 0;
  for (const it of [...items].sort((a, b) => b.h - a.h || b.w - a.w)) {
    if (!page || x + it.w > size) { x = 0; y += shelf; shelf = 0; }
    if (!page || y + it.h > size) { page = { items: [], h: 0 }; pages.push(page); x = 0; y = 0; shelf = 0; }
    it.page = pages.length - 1; it.x = x; it.y = y;
    page.items.push(it); page.h = Math.max(page.h, y + it.h);
    x += it.w + 1; shelf = Math.max(shelf, it.h + 1);
  }
  return pages;
}
// V3 ships the illustrated Vale alongside the studio catalogue. The sprite IDs
// are stable even when the seed changes the distribution of plants.
const illustrated = join(studio, 'web', 'vale.json');
if (existsSync(illustrated)) {
  const data = JSON.parse(readFileSync(illustrated, 'utf8'));
  const available = new Set(data.entries.map(e => e.id));
  const missing = [...entries.keys()].filter(id => !available.has(id));
  if (missing.length) throw Error('Missing Vale illustrations: ' + missing.join(', '));
  for (let i = 0; i < data.pages; i++) {
    for (const suffix of data.normals ? ['', '-n'] : ['']) {
      const file = 'vale-' + i + suffix + '.png';
      copyFileSync(join(studio, 'web', file), join(out, file));
    }
  }
  writeFileSync(join(out, 'vale.json'), JSON.stringify({ ...data, seed }) + '\n');
  console.log('illustrated Vale', data.entries.length);
} else {
const pics = [...entries.values()].map(e => ({ e, ...render(e) }));
const pages = pack(pics, 1024);
for (const [k, p] of pages.entries()) {
  const buf = new Uint8ClampedArray(1024 * p.h * 4);
  for (const it of p.items) for (let y = 0; y < it.h; y++) buf.set(it.rgba.subarray(y * it.w * 4, (y + 1) * it.w * 4), ((it.y + y) * 1024 + it.x) * 4);
  await sharp(Buffer.from(buf), { raw: { width: 1024, height: p.h, channels: 4 } }).png({ palette: true, colours: 256, dither: 0 }).toFile(join(out, `vale-${k}.png`));
}
const valeJson = pics.map(({ e, page, x, y, w, h, pivot }) => ({ id: e.id, name: e.name, cat: e.cat, mat: e.mat, type: e.type, form: e.form, ...(e.color >= 0 ? { leaf: LEAVES[e.color] } : {}), ...(e.variant ? { variant: e.variant + 1 } : {}), page, rect: [x, y, w, h], pivot }));
writeFileSync(join(out, 'vale.json'), JSON.stringify({ seed, pages: pages.length, entries: valeJson }) + '\n');
console.log('vale shelf', valeJson.length, 'entries,', pages.length, 'pages');

}

// ---- the studio shelf: its props, from its own albedo atlases (copied whole)
const cat = JSON.parse(readFileSync(join(studio, 'assets/catalogue.json'), 'utf8'));
const props = cat.assets.filter(a => a.layer === 'props');
const used = [...new Set(props.map(a => a.frames[0][0]))].sort((a, b) => a - b);
for (const p of used) {
  copyFileSync(join(studio, cat.atlases[p].albedo), join(out, `studio-${String(p).padStart(2, '0')}.png`));
  copyFileSync(join(studio, cat.atlases[p].normal), join(out, `studio-${String(p).padStart(2, '0')}-n.png`));
}
const studioJson = props.map(a => { const [page, x, y, w, h] = a.frames[0]; return { id: `s-${a.id}`, name: a.name, cat: a.category, set: a.setId, mat: a.material, emits: a.emits || undefined, page, rect: [x, y, w, h], pivot: a.pivot }; });
writeFileSync(join(out, 'studio.json'), JSON.stringify({ revision: cat.artworkRevision, pages: used, normals: true, entries: studioJson }) + '\n');
console.log('studio shelf', studioJson.length, 'entries,', used.length, 'pages');

// ---- the Tales shelf: the Eight Tales sprites (Bóbr's own poses and the bell's reflection left out), each with what it is and what it is made of
const TALES = {
  pip: ['Pip the otter', 'friends', 'friend'], squirrel: ['Squirrel', 'friends', 'friend'], hare: ['Hare', 'friends', 'friend'], owl: ['Owl', 'friends', 'friend'], fox: ['Fox', 'friends', 'friend'], hedgehog: ['Hedgehog baker', 'friends', 'friend'],
  lodge: ['Hollow lodge', 'buildings', 'building'], belfry: ['Belfry', 'buildings', 'building'], greenhouse: ['Clock glasshouse', 'buildings', 'building'], tower: ['Lookout tower', 'buildings', 'building'], shelf: ['Book arch', 'buildings', 'building'],
  oak: ['Old hollow oak', 'trees', 'bark'], stairs: ['Spiral stair', 'structure', 'wood'], boat: ['Rowing boat', 'props', 'wood'], jetty: ['Little jetty', 'structure', 'wood'], post: ['Mooring post', 'structure', 'wood'], arch: ['Mossy arch', 'structure', 'stone'],
  wheel: ['Water wheel', 'structure', 'wood'], postbox: ['Postbox', 'props', 'iron'], table: ['Table', 'props', 'furniture'], chair: ['Chair', 'props', 'furniture'], rug: ['Rug', 'props', 'fabric'],
  stone: ['Rune stone', 'rocks', 'magic'], rocks: ['Mossy rocks', 'rocks', 'stone'], blue: ['Blue crystal', 'rocks', 'crystal'], purple: ['Violet crystal', 'rocks', 'crystal'], yellow: ['Amber crystal', 'rocks', 'crystal'],
  crown: ['Oak sprig', 'plants', 'plant'], reeds: ['Bulrushes', 'plants', 'plant'], lily: ['Water lily', 'plants', 'flower'], mushrooms: ['Fly agarics', 'plants', 'plant'], rose: ['Rose', 'plants', 'flower'], bud: ['Rosebud', 'plants', 'flower'], wheat: ['Wheat sheaf', 'plants', 'plant'],
  leaf: ['Oak leaf', 'plants', 'plant'], acorn: ['Acorn', 'plants', 'plant'], seed: ['Seed', 'plants', 'plant'],
  lantern: ['Lantern', 'lights', 'fire'], firefly: ['Firefly', 'lights', 'magic'], moon: ['Crescent moon', 'lights', 'magic'], star: ['Compass star', 'lights', 'magic'], prism: ['Prism', 'lights', 'glass'], memory: ['Memory jar', 'lights', 'magic'],
  bell: ['Bell', 'props', 'brass'], paper: ['Paper boat', 'props', 'paper'], bird: ['Paper crane', 'props', 'paper'], journal: ['Open journal', 'props', 'paper'], book: ['Book', 'props', 'paper'], scroll: ['Scroll', 'props', 'paper'], letter: ['Letter', 'props', 'paper'],
  seal: ['Wax seal', 'props', 'wax'], ink: ['Ink and quill', 'props', 'glass'], feather: ['Golden feather', 'props', 'magic'], mug: ['Mug', 'props', 'earth'], key: ['Brass key', 'props', 'brass'], gear: ['Gear', 'props', 'brass'], lever: ['Lever', 'props', 'brass'],
  mirror: ['Hand mirror', 'props', 'glass'], scope: ['Telescope', 'props', 'brass'], rings: ['Tree rings', 'props', 'wood'], flour: ['Flour sack', 'props', 'fabric'], loaf: ['Loaf', 'props', 'plant'],
};
const tm = JSON.parse(readFileSync(join(tales, 'manifest.json'), 'utf8'));
await cleanTalesEdges(join(tales, tm.atlas), join(out, 'tales-0.png'));
copyFileSync(join(tales, tm.normalAtlas), join(out, 'tales-0-n.png'));
const talesJson = Object.entries(TALES).map(([id, [name, c, mat]]) => { const sp = tm.sprites[id]; if (!sp) throw new Error(`tales: no sprite ${id}`); return { id: `t-${id}`, key: id, name, cat: c, mat, emits: mat === 'fire' || id === 'firefly' || id === 'memory' || undefined, page: 0, rect: sp.atlas, pivot: sp.pivot }; });
writeFileSync(join(out, 'tales.json'), JSON.stringify({ pages: 1, normals: true, entries: talesJson }) + '\n');
console.log('tales shelf', talesJson.length, 'entries');

// ---- the valley: the natural flora (in pen widths along the loop: 8 a region) and the named stops
const PW = 2048 / 8, Y0 = 172, Y1 = 283;
const round2 = v => Math.round(v * 100) / 100;
const floraOut = flora.map(({ o, e }) => [round2(o.x / PW), round2(Math.min(1, Math.max(0, (o.y - Y0) / (Y1 - Y0)))), e, o.seed & 1]).sort((a, b) => a[0] - b[0]);
const stops = natural.stops.map(s => ({ x: round2(s.x / PW), type: s.type, name: s.name, region: V.biomes.findIndex(b => b.name === s.region) }));
writeFileSync(join(ROOT, 'public/assets/vale/valley.json'), JSON.stringify({ seed, flora: floraOut, stops }) + '\n');
console.log('valley', floraOut.length, 'flora,', stops.length, 'stops');

// Only version-matched legacy pages can be sampled with this layout.
if (existsSync(illustrated) && existsSync(join(studio, 'web/legacy'))) {
  const { packCatalogLods } = await import('./catalog-lods.mjs');
  await packCatalogLods(out, join(studio, 'web/legacy'));
}
