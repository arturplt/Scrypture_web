import type { Chunk } from '../domain/penWorld';
import type { DigEdit } from '../domain/valley';
import { anyCanvas, anyPicture } from './anyCanvas';
import { type LakeArt, loadLakes } from './penLake';
import { soilDetails, type SoilSheet } from './penBiomeSoil';

type Brush = CanvasRenderingContext2D;
type Page = HTMLCanvasElement;
export type TerrainArt = { soil: Page; burrow: Page; interior: CanvasPattern; patterns: CanvasPattern[]; /** the water's beds and banks */ lakes: LakeArt };
const url = (pack: number, channel: string) => '/assets/terrain/living0' + pack + '/lod1-' + channel + '.png';
async function page(pack: number, channel: string) {
  const { picture, w, h } = await anyPicture(url(pack, channel)), cv = anyCanvas(w, h);
  cv.getContext('2d')!.drawImage(picture, 0, 0);
  return cv;
}
// Bake relief into the small shared pages once. Day/night tint is applied by NativePen.
async function lit(pack: number) {
  const base = await page(pack, 'albedo');
  try {
    const [normal, height] = await Promise.all(['normal','height'].map(k => page(pack, k)));
    const pixels = (cv: Page) => cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height);
    const out = pixels(base), n = pixels(normal).data, h = pixels(height).data;
    for (let i = 0; i < out.data.length; i += 4) {
      const light = 1 + (n[i+1] - n[i]) / 950 + (h[i] - 128) / 1280;
      for (let j = 0; j < 3; j++) out.data[i+j] *= light;
    }
    base.getContext('2d')!.putImageData(out, 0, 0);
  } catch { /* The colour page alone works offline too. */ }
  return base;
}
export function tile(g: Brush, page: Page, id: number, x: number, y: number) {
  const k = id - 1;
  g.drawImage(page, 2 + k % 8 * 36, 2 + Math.floor(k / 8) * 36, 32, 32, x, y, 32, 32);
}
let loading: Promise<TerrainArt> | undefined;
export function loadTerrain() {
  return loading ??= Promise.all([lit(6), lit(7), loadLakes()]).then(([soil, burrow, lakes]) => {
    // Break up repeating strata at integer pixel offsets. The 128px
    // sampling window repeats twice per chunk with no fractional scaling.
    const pattern = (page: Page, sx: number, sy: number, w: number, h: number) => {
      const cv = anyCanvas(128, 128);
      const g = cv.getContext('2d')!;
      const src = page.getContext('2d')!.getImageData(sx, sy, w, h);
      const dst = g.createImageData(128, 128);
      const a = new Uint32Array(src.data.buffer), b = new Uint32Array(dst.data.buffer);
      const offsets = Array.from({length: 128}, (_, i) => Math.round(5 * Math.sin(i * Math.PI / 64) + 2 * Math.sin(i * Math.PI / 16)));
      for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
        const u = (x + offsets[y] + w) % w, v = (y + offsets[x] + h) % h;
        b[y*128+x] = a[v*w+u];
      }
      g.putImageData(dst, 0, 0);
      return g.createPattern(cv, 'repeat')!;
    };
    const patterns = Array.from({ length: 16 }, (_, k) => pattern(soil, 2 + (k%8)*36, 2 + (k>>3)*36, 32, 32));
    // Sample just the inside of BUR-001. Its straight edges never reach the Pen.
    const interior = pattern(burrow, 2, 14, 32, 8);
    return { soil, burrow, patterns, interior, lakes };
  }).catch(e => { loading = undefined; throw e; });
}

// Surface to bedrock, in Long Vale region order. Each boundary uses world
// coordinates with periods dividing the valley circumference.
const beds = [
  [12,15,7,9], [7,8,15,9], [7,8,13,9], [13,5,8,10],
  [13,3,5,9], [2,3,4,6], [1,2,3,4], [12,15,6,9],
  [11,12,15,6], [1,11,3,5], [11,2,6,10], [2,9,6,10],
  [14,6,9,10], [14,14,6,10], [9,6,15,10], [7,15,6,9],
];
export function strata(g: Brush, c: Chunk, art: TerrainArt, edits: DigEdit[], roll: (n: number) => number, sheet?: SoilSheet) {
  const base = c.water ? 130 : 0;
  g.fillStyle = art.patterns[15];
  g.fillRect(0, 0, 256, 768);
  for (let i = 3; i >= 0; i--) {
    g.fillStyle = art.patterns[beds[c.region][i] - 1];
    g.beginPath();
    g.moveTo(0, 0);
    for (let x = 0; x < 256; x += 2) {
      const u = (x + c.id * 256) * Math.PI / 256;
      const y = base + [26,72,141,237][i] + Math.round((7 + i * 4) * Math.sin(u + i * 2) +
        5 * Math.sin(5 * u + i) + 2 * Math.sin(19 * u) + Math.sin(73 * u));
      g.lineTo(x, y);
      g.lineTo(x + 2, y);
    }
    g.lineTo(256, 0);
    g.fill();
  }
  for (let i = 0; i < 82; i++) {
    const y = base + roll(736 - base);
    tile(g, art.soil, y > 240 ? [32,33,37][roll(3)] : [29,30,31,32,34,35,37,38][roll(8)], roll(225), y);
  }
  if (sheet) soilDetails(g, c, sheet, false);
  for (const e of edits) {
    if (e.tool <= 16) {
      g.fillStyle = art.patterns[e.tool - 1];
      for (let y = -16; y <= 16; y++) {
        const r = Math.round(Math.sqrt(256 - y*y) + Math.sin(y * .7));
        g.fillRect(e.x - r, e.y + y, 2*r+1, 1);
      }
    } else if (e.tool >= 29 && e.tool <= 38) tile(g, art.soil, e.tool, e.x - 16, e.y - 16);
  }
  for (let y = 0; y < 768; y += 16) {
    g.fillStyle = 'rgba(23,19,36,' + Math.min(.67, .13 + y / 760) + ')';
    g.fillRect(0, y, 256, 16);
  }
}
