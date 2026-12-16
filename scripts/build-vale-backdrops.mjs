/**
 * Renders the Long Vale's 16 biomes (scripts/vendor/long-vale-world.js, from the Scrypture Environment Studio 2.4 pack) into backdrop
 * pictures for Bóbr's pen: for each region its mountain ranges and its landscape (with and without buildings), by day, cropped to what
 * shows above the pen's meadow. The pen swaps them in for its own mountains and tree line (domain/vale.ts, ui/PenScene.tsx).
 *
 *   node scripts/build-vale-depth.mjs              (after updating the catalogue LODs)
 *   node scripts/build-vale-backdrops.mjs [seed]     (default seed: Bracken)
 *
 * Writes public/assets/vale/r00_ranges.png .. r15_land_wild.png and vale.json.
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const seed = process.argv[2] || 'Bracken';
// The standalone viewer uses the same bank and placement code.
globalThis.ScryptureDepthSprites = JSON.parse(readFileSync(join(ROOT, 'public/assets/vale/depth-sprites.json'), 'utf8'));
await import('./vendor/vale-depth.js');
await import('./vendor/long-vale-world.js');
const V = globalThis.ScryptureWorld;

/** a canvas that only keeps its pixels */
const factory = (w, h) => { const c = { width: w, height: h, data: null }; c.getContext = () => ({ createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), putImageData: im => { c.data = im.data; } }); return c; };
const T = 256, H = 240, ZONE = 2048;

/** the chunks of plane `i` side by side, as RGBA */
function strip(world, i, first, n) {
  const w = n * T, out = new Uint8ClampedArray(w * H * 4);
  for (let k = 0; k < n; k++) {
    const c = world.chunk(i, first + k);
    for (let y = 0; y < H; y++) out.set(c.data.subarray(y * T * 4, (y + 1) * T * 4), (y * w + k * T) * 4);
  }
  return { w, data: out };
}
/** the rows that have any pixel */
function rows(s) {
  let top = H, bottom = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < s.w; x++) if (s.data[(y * s.w + x) * 4 + 3]) { top = Math.min(top, y); bottom = Math.max(bottom, y); break; }
  return [top, bottom];
}
const crop = (s, top, bottom) => s.data.slice(top * s.w * 4, (bottom + 1) * s.w * 4);
/** the first row from which the picture is solid all the way across (its ground: below that the meadow covers it) */
function solidFrom(s, from) {
  for (let y = from; y < H; y++) { let all = true; for (let x = 0; x < s.w; x += 2) if (!s.data[(y * s.w + x) * 4 + 3]) { all = false; break; } if (all) return y; }
  return H - 1;
}

const out = join(ROOT, 'public/assets/vale');
mkdirSync(out, { recursive: true });
const built = V.create(seed, 1, factory), wild = V.create(seed, 1, factory);
wild.setStructures(false);
const regions = [], cuts = [];
// first find every region's rows; then all pictures are cut to the same rows (the highest peak to the lowest ground line), so the pen places every backdrop alike
for (let r = 0; r < 16; r++) {
  const ranges = strip(built, 1, 2 * r, 2), land = strip(built, 2, 4 * r, 4), landW = strip(wild, 2, 4 * r, 4);
  const top = Math.min(rows(ranges)[0], rows(land)[0], rows(landW)[0]);
  const ground = Math.max(solidFrom(land, rows(land)[0]), solidFrom(landW, rows(landW)[0]));   // (the landscape is solid from here down: the meadow covers it)
  cuts.push({ r, ranges, land, landW, top, ground });
}
const TOP = Math.min(...cuts.map(c => c.top)), BOTTOM = Math.min(H - 1, Math.max(...cuts.map(c => c.ground)) + 8);
for (const { r, ranges, land, landW, ground } of cuts) {
  const png = (s, file) => sharp(Buffer.from(crop(s, TOP, BOTTOM)), { raw: { width: s.w, height: BOTTOM - TOP + 1, channels: 4 } }).png({ palette: true, colours: 256, dither: 0 }).toFile(join(out, file));
  const id = `r${String(r).padStart(2, '0')}`, name = V.biomes[r].name;
  await png(ranges, `${id}_ranges.png`); await png(land, `${id}_land.png`); await png(landW, `${id}_land_wild.png`);
  regions.push({ id, name, rangesW: ranges.w, landW: land.w, ground: ground - TOP });
  console.log(id, name, 'ground', ground);
}
writeFileSync(join(out, 'vale.json'), JSON.stringify({ seed, time: 'day', top: TOP, height: BOTTOM - TOP + 1, regions }, null, 1) + '\n');
console.log('rows', TOP, '..', BOTTOM);
