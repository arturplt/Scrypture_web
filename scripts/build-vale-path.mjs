/**
 * Renders the Valley Viewer's ground and path (the foreground plane of scripts/vendor/valley-viewer-world.js, without its objects) for each
 * of the Long Vale's 16 regions: public/assets/vale/r00_path.png .. r15_path.png (2048 wide each, the rows from the ground's top to the bottom)
 * and path.json. The pen paints them as the ground's plane (ui/penValley.ts), one picture pixel to a pixel of the path's own.
 *
 *   node scripts/build-vale-path.mjs [seed]     (default seed: Bracken)
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const seed = process.argv[2] || 'Bracken';
globalThis.ScryptureDepthSprites = JSON.parse(readFileSync(join(ROOT, 'public/assets/vale/depth-sprites.json'), 'utf8'));
globalThis.VALE_GROUND_ONLY = true;
await import('./vendor/vale-depth.js');
await import('./vendor/valley-viewer-world.js');
const V = globalThis.ScryptureWorld;
const factory = (w, h) => { const c = { width: w, height: h, data: null }; c.getContext = () => ({ createImageData: (a, b) => ({ width: a, height: b, data: new Uint8ClampedArray(a * b * 4) }), putImageData: (img) => { c.data = img.data; } }); return c; };
const T = 256, H = 240;
const world = V.create(seed, 1, factory);
const regions = [];
let top = H;
const strips = [];
for (let r = 0; r < 16; r++) {
  const out = new Uint8ClampedArray(8 * T * H * 4);
  for (let k = 0; k < 8; k++) {
    const c = world.chunk(3, 8 * r + k);
    for (let y = 0; y < H; y++) out.set(c.data.subarray(y * T * 4, (y + 1) * T * 4), (y * 8 * T + k * T) * 4);
  }
  for (let y = 0; y < H; y++) { let any = false; for (let x = 0; x < 8 * T && !any; x++) any = out[(y * 8 * T + x) * 4 + 3] > 0; if (any) { top = Math.min(top, y); break; } }
  strips.push(out);
}
const out = join(ROOT, 'public/assets/vale');
mkdirSync(out, { recursive: true });
for (let r = 0; r < 16; r++) {
  const id = `r${String(r).padStart(2, '0')}`;
  await sharp(Buffer.from(strips[r].slice(top * 8 * T * 4)), { raw: { width: 8 * T, height: H - top, channels: 4 } }).png({ palette: true, colours: 256, dither: 0 }).toFile(join(out, `${id}_path.png`));
  regions.push({ id, name: V.biomes[r].name });
}
writeFileSync(join(out, 'path.json'), JSON.stringify({ seed, top, height: H - top, road: V.ROAD - top, regions }, null, 1) + '\n');
console.log('rows', top, '..', H - 1, 'road at', V.ROAD - top);
