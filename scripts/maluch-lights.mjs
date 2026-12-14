// Rebuild the small emission table after changing either rally atlas.
// From the project root run node scripts/maluch-lights.mjs
import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';
const { sprites } = JSON.parse(readFileSync('src/maluch/rally.atlas.json', 'utf8'));
const { data, info } = await sharp('public/assets/maluch/rally/atlas_emission.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const table = {};
for (const [id, [ox, oy, w, h]] of Object.entries(sprites)) {
  // Runs of consecutive illuminated pixels, stored as [offset, length, palette index, opacity].
  const runs = [];
  for (let p = 0; p < w * h; p++) {
    const i = 4 * ((oy + Math.floor(p / w)) * info.width + ox + p % w);
    const r = data[i], g = data[i+1], b = data[i+2], a = Math.max(r, g, b);
    if (!a) continue;
    const colour = r >= g && r >= b ? 0 : g >= b ? 1 : 2;
    const n = runs.length - 4;
    if (n >= 0 && runs[n] + runs[n+1] === p && runs[n+2] === colour && runs[n+3] === a) runs[n+1]++;
    else runs.push(p, 1, colour, a);
  }
  if (runs.length) table[id] = runs;
}
writeFileSync('src/maluch/glowRuns.json', '{\n' + Object.entries(table).map(([id, runs]) =>
  '  ' + JSON.stringify(id) + ': ' + JSON.stringify(runs)).join(',\n') + '\n}\n');
