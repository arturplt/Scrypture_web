// The builder's "World" shelf: every sprite of the Living World packs (living08 ... living50) that is an object, from the atlases scripts/build-living-world.py
// already wrote (public/assets/terrain/<pack>/{albedo,normal}-{0,1,2}.png and manifest.json). Writes public/assets/catalog/world.json, compact (a row to an entry):
//   [id, name, category, material, pack, x, y, w, h, pivotX, pivotY, emits(0|1), lod1 x y w h, lod2 x y w h]
// Run: node scripts/build-world-shelf.mjs   (no pictures are copied: the pages are the terrain atlases themselves)
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const SKIP = new Set(['UI asset', 'Kit requirement']);   // buttons and requirement notes, not objects
/** category title -> [the builder's category, what it is made of] */
const CAT = [
  [/^Tree canopy/, 'trees', 'plant'], [/^Tree roots/, 'plants', 'plant'], [/^Wildflowers/, 'plants', 'flower'], [/^(Shrubs|Grasses|Aquatic|Agricultural)/, 'plants', 'plant'], [/^Fungi/, 'plants', 'plant'],
  [/^(Rocks|Mountains|Underground)/, 'rocks', 'stone'], [/^Fire/, 'lights', 'fire'], [/^Weather/, 'props', 'magic'], [/^Skybox/, 'props', 'magic'],
  [/^B[oó]br's home/, 'buildings', 'wood'], [/^(Human-built|Animal-built)/, 'structure', 'wood'], [/^Deadwood/, 'props', 'wood'], [/^(Coastal|Water)/, 'props', 'stone'],
];
const rows = [], packs = [];
for (const dir of readdirSync(`${root}public/assets/terrain`).filter(d => /^living\d\d$/.test(d)).sort()) {
  const f = `${root}public/assets/terrain/${dir}/manifest.json`;
  if (!existsSync(f)) continue;
  const man = JSON.parse(readFileSync(f, 'utf8')), pack = packs.push(dir) - 1;
  for (const r of man.entries) {
    if (SKIP.has(r.type)) continue;
    const [cat, mat] = (CAT.find(c => c[0].test(r.category_title)) ?? [null, 'props', 'hay']).slice(1);
    const [a, b, c] = r.lod;
    rows.push(['w-' + r.planning_id, r.name, cat, mat, pack, ...a.rect, ...a.pivot, /^Fire|^Runtime/.test(r.category_title + r.type) ? 1 : 0, ...b.rect, ...c.rect]);
  }
}
writeFileSync(`${root}public/assets/catalog/world.json`, JSON.stringify({ packs, entries: rows }));
console.log('world shelf:', rows.length, 'sprites from', packs.length, 'packs');
