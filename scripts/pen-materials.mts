// npm run pen:materials. The original rig remains editable, and other games keep their own palette.
// Each PNG contains albedo on the left and a matching relief map on the right.
// R/G = signed, screen-space normal X/Y (Y down), B = height, A = binary coverage.
import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { imageNames, RIGS, RIG_STAGES, type RigStage } from '../src/domain/rig/rig';
import { PEN_FLORA } from '../src/ui/penFlora';

const dest = 'src/assets/pen';
mkdirSync(dest, { recursive: true });
const read = async (file: string) => {
  const { data, info: { width: w, height: h } } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w, h };
};
type Picture = Awaited<ReturnType<typeof read>>;
const write = ({ data, w, h }: Picture, file: string) => sharp(data, { raw: { width: w, height: h, channels: 4 } })
  .png({ compressionLevel: 9 }).toFile(file);
const clamp = (x: number, max = 255) => Math.min(max, Math.max(0, x));
const lum = (r: number, g: number, b: number) => 0.3 * r + 0.6 * g + 0.1 * b;
const palette = (hex: string) => hex.split(' ').map(c => [...Buffer.from(c, 'hex')]);
const fur = palette('241529 432137 62303b 873c35 aa4d32 c96335 e68144 f8a15d ffc581 ffe2a9 fff5da');
const leather = palette('26192a 432334 63323e 81454a a45c50 c07b5f e3a477 f5c991');
const moss = palette('242034 323230 48502e 6f7125 969126 b9ab37 d7c64c');
const brass = palette('4e292e 783d23 a46526 d5952a f4c343 ffea83');
const glass = palette('142237 164652 177771 44b6a0 a8eccc');
const silver = palette('201927 413041 67505a 98777a c4a09a e6c9b3 fff9e1');
const grass = palette('142c32 1c4338 30603b 548139 83a73d b8ca4b e7e670');
const pink = palette('632742 9d3957 d45670 f48b8e ffc8af');
const poppy = palette('591f31 a12a32 e44728 ff842d');
const violet = palette('504370 8061a0 b28ac1 f1c5db');
const daisies = palette('8a5541 ca8e37 f7be38 ffe081 fff3c9 fffff1');
const ramp = (colours: number[][], v: number) => colours[Math.round(clamp(v, colours.length - 1))];

function coat(r: number, g: number, b: number, tail: boolean, x: number, y: number, size: number) {
  const v = lum(r, g, b);
  if (tail) {
    const step = size >= 96 ? 10 : 7;
    const d = (x + y) % step === 0 || (x - y) % step === 0;
    return ramp(leather, (v - 17) / 24 - (d ? 0.85 : 0));
  }
  if (g > r + 8 && b > r) return ramp(glass, (v - 20) / 47);
  if (g > b * 1.55 && g > r * 0.79 && v > 32) return ramp(moss, (v - 28) / 30);
  if (g > b * 1.85 && g > r * 0.59 && r > 92) return ramp(brass, (v - 48) / 36);
  if (r - b < 32 && g - b < 9) return ramp(silver, (v - 20) / 37);
  if (g < b * 1.17 && r - b < 95) return ramp(leather, (v - 21) / 25);
  return ramp(fur, (v - 18) / 22);
}

function leaf(r: number, g: number, b: number) {
  const v = lum(r, g, b);
  if (b > r && b > g) return ramp(violet, (v - 65) / 44);
  if (r > g * 1.45 && b > g * 0.85 && b > 48) return ramp(pink, (v - 46) / 36);
  if (r > g * 1.8 && r > 85) return ramp(poppy, (r - 93) / 63 + g / 148);
  if (r > 160 && g > 128 && (r > g * 1.07 || b > 128)) return ramp(daisies, (v - 109) / 28);
  if (b > g * 0.7 && r >= g) return ramp(silver, (v - 20) / 38);
  return ramp(grass, (v - 27) / 29);
}

// Optional first import from the art sheet. The four registered 1x tiles are the maintained sources.
const strips = [[155, 9], [160, 15], [155, 21], [173, 26]];
async function importStrips(path: string) {
  const ref = await read(path);
  if (ref.w !== 1536 || ref.h !== 1024) throw Error('Expected the 1536 × 1024 Bóbr and meadow sheet');
  const crops = [[142, 509, 952, 58], [150, 589, 1010, 97], [136, 698, 1116, 137], [143, 847, 1154, 159]];
  for (const [i, [w, h]] of strips.entries()) {
    const [left, top, width, height] = crops[i], data = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const sx = left + Math.floor((x + 0.5) * width / w), sy = top + Math.floor((y + 0.5) * height / h);
      const p = (sy * ref.w + sx) * 4, t = (y * w + x) * 4;
      if (ref.data[p + 3] < 155 && y < h - 1) continue;
      data.set(leaf(ref.data[p], ref.data[p + 1], ref.data[p + 2]), t);
      data[t + 3] = 255;
    }
    // Root the last blade at the same level and colour as the first.
    for (let y = 0; y < h; y++) data.copy(data, (y * w + w - 1) * 4, y * w * 4, (y * w + 1) * 4);
    await write({ data, w, h }, `${dest}/grass${i + 1}.png`);
  }
}
if (process.argv[2]) await importStrips(process.argv[2]);

// Relief above the rounded base, in native coordinates. The muzzle, cheek, ear and bedroll
// project in front of their surroundings even where the coat is dark.
const lobes: Record<RigStage, number[][]> = {
  hatchling: [[22, 16, 13, 11], [27, 23, 7, 5]],
  young: [[41, 15, 18, 14], [52, 21, 9, 7], [25, 14, 8, 8], [27, 43, 13, 13]],
  adult: [[63, 18, 23, 18], [77, 24, 12, 9], [48, 14, 9, 9], [24, 24, 11, 11], [51, 50, 15, 12], [42, 63, 11, 9]],
  ancient: [[57, 38, 28, 21], [49, 49, 16, 10], [85, 22, 11, 10], [20, 15, 12, 12], [86, 84, 14, 12]],
};
function material(pic: Picture, name: string, stage?: RigStage, surround?: Buffer) {
  const { w, h, data } = pic, n = w * h, strip = !stage && name.startsWith('grass');
  const tail = name.endsWith('tail'), z = new Float32Array(n), dist = new Float32Array(n), rgba = Buffer.alloc(n * 4);
  const index = (x: number, y: number) => {
    if (strip) x = (x + w) % w;
    return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x;
  };
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    if (data[p + 3] < 128) {
      data.fill(0, p, p + 4);
      if (surround && surround[p + 3]) {
        dist[i] = 99;
        z[i] = lum(surround[p], surround[p + 1], surround[p + 2]) / 255;
      }
      continue;
    }
    const r = data[p], g = data[p + 1], b = data[p + 2];
    if (stage) {
      const x = i % w, y = Math.floor(i / w);
      let colour = coat(r, g, b, tail, x, y, w);
      if (stage === 'adult' && y >= 32 && y <= 52 && x >= 40 && g > r * 0.61 && b < g * 0.22) {
        colour = ramp(moss, (lum(r, g, b) - 26) / 26);
      }
      // Resolve the tiny eye highlights on the walking profile by hand.
      if (name === 'walk-body') {
        if (stage === 'young' && x === 52 && y === 21) colour = silver[6];
        if (stage === 'adult' && x === 67 && (y === 19 || y === 20)) colour = silver[0];
        if (stage === 'adult' && x === 68 && y === 19) colour = silver[6];
      }
      data.set(colour, p);
    }
    else if (!strip && g > r && g > b) data.set(leaf(r, g, b), p);
    data[p + 3] = 255;
    z[i] = lum(r, g, b) / 255;
    dist[i] = 99;
  }
  // Two-pass chamfer field. An edge bevel and local contrast give different shapes
  // to the flat tail, deep fur, fine stems and the overlapping rosettes of the meadow.
  for (const step of [1, -1]) for (let i = step > 0 ? 0 : n - 1; i >= 0 && i < n; i += step) {
    if (!dist[i]) continue;
    const x = i % w, y = Math.floor(i / w);
    dist[i] = Math.min(dist[i], 1 + (dist[index(x - step, y)] ?? 0), 1 + (dist[index(x, y - step)] ?? 0),
      1.41 + (dist[index(x - step, y - step)] ?? 0), 1.41 + (dist[index(x + step, y - step)] ?? 0));
  }
  for (let i = 0; i < n; i++) if (dist[i]) {
    const x = i % w, y = Math.floor(i / w);
    let volume = 0;
    if (stage && !tail && !name.startsWith('walk-')) for (const [cx, cy, rx, ry] of lobes[stage]) {
      volume += Math.max(0, 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2) ** 2;
    }
    const round = 1 - Math.exp(-dist[i] / (stage ? w / 14 : 2.2));
    z[i] = stage ? (tail ? 22 + 66 * round + 75 * z[i] : 33 + 107 * round + 48 * z[i] + 51 * volume)
      : 15 + 75 * round + 139 * z[i] + (strip ? 29 * (1 - y / h) : 20);
  }
  const depth = (x: number, y: number, c: number) => z[index(x, y)] || c * 0.55;
  const q = (x: number) => clamp(8 * Math.round(x / 8));
  for (let i = 0; i < n; i++) if (data[i * 4 + 3]) {
    const x = i % w, y = Math.floor(i / w), k = stage ? 0.027 : 0.014;
    let dx = 0, dy = 0;
    for (let j = -1; j <= 1; j++) {
      const f = k * (j === 0 ? 0.5 : 0.25);
      dx += f * (depth(x - 1, y + j, z[i]) - depth(x + 1, y + j, z[i]));
      dy += f * (depth(x + j, y - 1, z[i]) - depth(x + j, y + 1, z[i]));
    }
    const scale = 127 / Math.hypot(dx, dy, 1);
    rgba.set([q(128 + dx * scale), q(128 + dy * scale), q(z[i]), 255], i * 4);
  }
  return { ...pic, map: rgba, name };
}

type Tile = ReturnType<typeof material>;
const manifest: Record<string, Record<string, number[]>> = {};
async function pack(key: string, tiles: Tile[]) {
  const rects: Record<string, number[]> = {}, trimmed = tiles.map(tile => {
    let left = tile.w, top = tile.h, right = -1, bottom = -1;
    for (let i = 0; i < tile.w * tile.h; i++) if (tile.data[i * 4 + 3]) {
      const x = i % tile.w, y = Math.floor(i / tile.w);
      left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y);
    }
    if (key === 'meadow') return { tile, left: 0, top: 0, w: tile.w, h: tile.h };
    return { tile, left, top, w: right - left + 1, h: bottom - top + 1 };
  }).filter(t => t.w > 0).sort((a, b) => b.h - a.h);
  const width = key === 'meadow' ? 256 : Math.max(...tiles.map(t => t.w)) * 4;
  let x = 0, y = 0, row = 0;
  for (const {tile, left, top, w, h} of trimmed) {
    if (x + w > width) { y += row; row = x = 0; }
    rects[tile.name] = [x, y, w, h, left, top];
    x += w; row = Math.max(row, h);
  }
  const height = y + row, out = Buffer.alloc(8 * width * height);
  for (const {tile, left, top, w, h} of trimmed) {
    const [x, y] = rects[tile.name];
    for (let j = 0; j < h; j++) {
      const src = ((top + j) * tile.w + left) * 4, dst = ((y + j) * width * 2 + x) * 4;
      tile.data.copy(out, dst, src, src + 4 * w);
      tile.map.copy(out, dst + 4 * width, src, src + 4 * w);
    }
  }
  manifest[key] = rects;
  await write({ data: out, w: width * 2, h: height }, `${dest}/${key}.png`);
}
for (const stage of RIG_STAGES) {
  const rig = RIGS[stage];
  const sources = await Promise.all(imageNames(rig).map(async name => {
    const pic = await read(`public/assets/bobr-rig/${stage}/${name}.png`);
    if (pic.w !== rig.canvas[0] || pic.h !== rig.canvas[1]) throw Error(`${stage}/${name}: check rig registration`);
    return { name, pic };
  }));
  // The cut at the neck is a rig joint. Sample the assembled surface across it so the
  // normal map doesn't introduce a horizontal ridge through his beard or eggshell.
  const rest = Buffer.alloc(rig.canvas[0] * rig.canvas[1] * 4);
  for (const { name, pic } of sources) if (['body', 'head', 'front'].includes(name)) {
    for (let i = 0; i < rest.length; i += 4) if (pic.data[i + 3]) pic.data.copy(rest, i, i, i + 4);
  }
  await pack(stage, sources.map(({ name, pic }) =>
    material(pic, name, stage, name.startsWith('walk-') || name === 'tail' ? undefined : rest)));
}
const meadow = await Promise.all(strips.map(async (_, i) => material(await read(`${dest}/grass${i + 1}.png`), `grass${i + 1}`)));
for (const [name] of PEN_FLORA) meadow.push(material(await read(`public/assets/flora/standalone/${name}.png`), name));
await pack('meadow', meadow);
writeFileSync(`${dest}/tiles.json`, JSON.stringify(manifest, null, 2).replace(/\[\s+([\d,\s]+)\]/g, (_, a) => '[' + a.replace(/\s/g, '') + ']') + '\n');
