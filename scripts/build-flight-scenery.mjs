// Repack Vale scenery into the width of the flight atlas.
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const { entries } = JSON.parse(readFileSync('public/assets/catalog/vale.json', 'utf8'));
const ids = ['firCrown-0', 'firOld-0', 'firYoung-0', 'firLean-0',
  'oakCrown-0', 'oakYoung-0', 'birchOld-0', 'birchCrown-0', 'oakOld-0',
  'bramble-0', 'rock', 'skerry'];
const sprites = {}, cuts = [], pages = new Map();
for (const id of ids) {
  const e = entries.find(e => e.id === 'v-' + id);
  const frames = [[e.page, ...e.rect], e.lod1, e.lod1];
  sprites[id] = { pivot: e.pivot, frames: [] };
  for (const [tier, [page, left, top, width, height]] of frames.entries()) {
    const file = 'public/assets/catalog/vale' + (tier ? '-lod1' : '') + '-' + page + '.png';
    if (!pages.has(file)) pages.set(file, sharp(file));
    // Vale LOD2 comes from legacy paintings. Keep the current silhouette and palette.
    const cut = pages.get(file).clone().extract({ left, top, width, height });
    if (tier === 2) cut.resize(Math.ceil(width / 2), Math.ceil(height / 2), { fit: 'fill', kernel: 'nearest' });
    const { data: input, info } = await cut.png().toBuffer({ resolveWithObject: true });
    const rect = [0, 0, info.width, info.height];
    sprites[id].frames.push(rect);
    cuts.push({ input, rect });
  }
}
const width = 320, rows = [], layers = [];
let height = 0;
for (const { input, rect } of cuts.sort((a,b) => b.rect[3] - a.rect[3])) {
  const [, , w, h] = rect;
  let row = rows.find(r => r.x + w <= width);
  if (!row) {
    row = { x: 0, y: height };
    rows.push(row);
    height += h + 1;
  }
  layers.push({ input, left: row.x, top: row.y });
  rect[0] = row.x;
  rect[1] = row.y;
  row.x += w + 1;
}
await sharp({ create: { width, height, channels: 4, background: '#0000' } })
  .composite(layers).png().toFile('src/assets/flight-scenery.png');
writeFileSync('src/assets/flight-scenery.json', JSON.stringify({ width, height, sprites }, null, 2) + '\n');

// Small, independently streamed ground-cover pages. The first three slots in each
// biome are rock variants. The last three add locally appropriate ground cover.
const world = JSON.parse(readFileSync('public/assets/catalog/world.json', 'utf8'));
const kits = {
  meadow: 'GEO017 GEO021 GEO030 GCV110 FLW001 FLW004',
  forest: 'GEO022 GEO026 GEO028 DWD014 DWD026 FUN008',
  wetland: 'GEO019 GEO020 GEO031 GCV025 GCV028 GCV037',
  desert: 'GEO021 GEO018 GEO026 GCV114 SHR131 GCV115',
  shore: 'GEO017 GEO090 GEO019 GCV020 GCV021 DWD025',
  highland: 'GEO023 GEO029 GEO027 GCV012 GCV009 SHR018',
  snow: 'GEO024 GEO026 GEO029 GCV116 GCV117 GEO030',
};
const manifest = [];
for (const [name, kit] of Object.entries(kits)) {
  const width = 128, layers = [], sprites = [];
  let x = 0, y = 0, line = 0;
  for (const code of kit.split(' ')) {
    const r = world.entries.find(row => row[0] === 'w-' + code.slice(0,3) + '-' + code.slice(3));
    const frames = [];
    for (let tier = 0; tier < 3; tier++) {
      const i = tier ? 8 + 4 * tier : 5;
      const [left, top, w, h] = r.slice(i, i + 4);
      const path = 'public/assets/terrain/' + world.packs[r[4]] + '/albedo-' + tier + '.png';
      if (!pages.has(path)) pages.set(path, sharp(path));
      const input = await pages.get(path).clone().extract({ left, top, width:w, height:h }).png().toBuffer();
      if (x + w > width) { y += line + 1; line = x = 0; }
      frames.push([x, y, w, h]);
      layers.push({ input, left:x, top:y });
      x += w + 1;
      line = Math.max(line, h);
    }
    sprites.push({ code, frames });
  }
  const height = y + line + 1;
  await sharp({ create: { width, height, channels: 4, background: '#0000' } })
    .composite(layers).png().toFile('src/assets/flight-' + name + '.png');
  manifest.push({ name, width, height, sprites });
}
writeFileSync('src/assets/flight-biomes.json', JSON.stringify(manifest) + '\n');
