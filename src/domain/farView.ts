/**
 * Far views the player makes: one region's far hills (`ranges`) or the land in front of them (`land`), the size of the Vale's own pictures
 * (domain/vale.ts). `shapeView` draws hills from a few settings; `bakeView` makes a picture ready for the pen: its two ends run into the
 * Vale's own picture of that region, which already meets its neighbours, so no straight cut shows where two regions meet.
 */
import { LAND_TILE, RANGES_TILE } from './valley';
import { VALE_GROUND, VALE_ROWS } from './vale';
import { cloneData, makePixels, type Pixels } from './pixeledit';

export type FarKind = 'ranges' | 'land';
export const farWidth = (kind: FarKind) => (kind === 'land' ? LAND_TILE : RANGES_TILE);
/** how far in from each end the region's own picture shows through, in pixels */
export const farBlend = (kind: FarKind) => (kind === 'land' ? 96 : 48);

export const FAR_STYLES = ['hills', 'mountains', 'mesas', 'dunes', 'woods'] as const;
export type FarStyle = (typeof FAR_STYLES)[number];
export interface FarShape { style: FarStyle; /** ridges, one behind another */ layers: number; /** 0..100 */ height: number; /** 0..100 */ rough: number; snow: boolean; /** colours of the nearest and the farthest ridge, #rrggbb */ near: string; far: string; seed: number }
export const FAR_DEFAULT: Record<FarKind, FarShape> = {
  ranges: { style: 'mountains', layers: 3, height: 65, rough: 45, snow: true, near: '#5f86a3', far: '#a9cbd9', seed: 1 },
  land: { style: 'woods', layers: 2, height: 35, rough: 35, snow: false, near: '#3f7a3a', far: '#7fae6b', seed: 1 },
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const rgb = (h: string): [number, number, number] => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) || 0) as [number, number, number];
/** 0..1, the same for the same numbers */
const hash = (seed: number, n: number) => {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(n | 0, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
const noise = (seed: number, x: number) => { const i = Math.floor(x), t = smooth(x - i); return hash(seed, i) * (1 - t) + hash(seed, i + 1) * t; };
/** straight lines between random heights: sharp tops and valleys */
const jagged = (seed: number, x: number) => { const i = Math.floor(x), t = x - i; return hash(seed, i) * (1 - t) + hash(seed, i + 1) * t; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
const dither = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];

/** how high a ridge stands at `x`, 0..1 */
function ridge(s: FarShape, seed: number, x: number, wide: number): number {
  const r = s.rough / 100, u = x / wide;
  const fine = (f: (seed: number, x: number) => number) => (f(seed + 1, u * 2.7) - .5) * .5 * (.3 + r) + (f(seed + 2, u * 6.1) - .5) * .4 * r + (f(seed + 3, u * 15) - .5) * .18 * r;
  if (s.style === 'mountains') return clamp(jagged(seed, u * 1.3) * .8 + .15 + fine(jagged), 0, 1);
  if (s.style === 'mesas') {
    const h = noise(seed, u * 1.6) + (noise(seed + 1, u * 5) - .5) * .3 * r, steps = 3, f = h * steps, i = Math.floor(f);
    return clamp((i + smooth(clamp((f - i - .8) / .2, 0, 1))) / steps + .12 + (noise(seed + 3, u * 14) - .5) * .06 * r, 0, 1);
  }
  if (s.style === 'dunes') {   // a long slope up, a short one down
    const v = u * 1.4 + noise(seed + 5, u) * .6, i = Math.floor(v), t = v - i, tall = .35 + .65 * hash(seed, i), next = .35 + .65 * hash(seed, i + 1);
    return clamp((t < .72 ? smooth(t / .72) * tall : smooth((1 - t) / .28) * tall) * .8 + .1 * (tall + next) / 2 + (noise(seed + 3, u * 9) - .5) * .06 * r, 0, 1);
  }
  return clamp(noise(seed, u * 1.2) * .75 + .15 + fine(noise) * .7, 0, 1);
}

/** The hills those settings make, `farWidth(kind)` by VALE_ROWS, solid from the ridge down. */
export function shapeView(kind: FarKind, s: FarShape): Pixels {
  const W = farWidth(kind), H = VALE_ROWS, out = makePixels(W, H), n = clamp(Math.round(s.layers), 1, 4), near = rgb(s.near), far = rgb(s.far);
  for (let l = 0; l < n; l++) {   // the farthest first
    const back = n === 1 ? 0 : 1 - l / (n - 1), seed = s.seed * 101 + l * 17, wide = (kind === 'land' ? 190 : 120) * (1 - back * .25);
    const most = (VALE_GROUND - 6) * s.height / 100, tall = most * (.45 + .55 * back), foot = VALE_GROUND - most * .22 * back;
    const c = near.map((v, i) => v + (far[i] - v) * back);
    const tops = Array.from({ length: W + 24 }, (_, x) => Math.round(foot - tall * ridge(s, seed, x - 12, wide)));
    const at = (x: number) => tops[clamp(x + 12, 0, tops.length - 1)];
    const trees = new Int16Array(W);   // how far a tree stands above the ridge
    if (s.style === 'woods') for (let x = -4; x < W + 4; x += 3 + Math.floor(hash(seed + 7, x) * 4)) {
      const big = 4 + Math.floor(hash(seed + 8, x) * (kind === 'land' ? 9 : 5)), fir = hash(seed + 9, x) < .5, half = fir ? Math.ceil(big / 3) : Math.ceil(big / 2.4);
      for (let d = -half; d <= half; d++) if (x + d >= 0 && x + d < W) trees[x + d] = Math.max(trees[x + d], Math.round(fir ? big * (1 - Math.abs(d) / (half + .5)) : big * Math.sqrt(Math.max(0, 1 - (d / (half + .5)) ** 2))));
    }
    for (let x = 0; x < W; x++) {
      const ground = at(x), top = Math.max(0, ground - trees[x]);
      for (let y = top; y < H; y++) {
        const deep = y - ground, i = (y * W + x) * 4;
        let light = 0;
        if (deep < 0) light = y === top ? .05 : -.16;
        else {
          // lit from the left: the sides of the ridge that climb to the right are bright, and those sides lean as they go down
          const lean = x + Math.round((s.style === 'mountains' ? deep * .45 : deep * .2) * (hash(seed + 11, Math.floor(x / 23)) - .5) * 2), slope = at(lean - 5) - at(lean + 5);
          light = clamp(slope / 14, -1, 1) * (s.style === 'mountains' || s.style === 'mesas' ? .17 : .09) * clamp(1 - deep / 70, .25, 1);
          if (deep === 0) light += .12;
          if (s.style === 'mesas') light += (Math.floor((y + (noise(seed + 13, x / 40) * 4)) / 5) & 1) * -.07;
          light -= clamp(deep / 90, 0, 1) * .12;
        }
        light = (Math.floor(light * 12 + dither(x, y))) / 12;   // few shades, mixed by a pattern of pixels
        const white = s.snow && ground < foot - tall * .45 && deep >= 0 && deep < (foot - tall * .45 - ground) * .55 + hash(seed + 15, Math.floor(x / 2)) * 4;
        for (let k = 0; k < 3; k++) out.data[i + k] = white ? (light < 0 ? [190, 208, 228] : [240, 246, 250])[k] : clamp(c[k] * (1 + light) + (light > 0 ? light * 40 : 0), 0, 255);
        out.data[i + 3] = 255;
      }
    }
  }
  return out;
}

/** the highest row of the land that reaches the bottom of column `x` (VALE_ROWS: none does) */
export function groundTop(p: Pixels, x: number): number {
  let y = p.height;
  while (y > 0 && p.data[((y - 1) * p.width + x) * 4 + 3] > 0) y--;
  return y;
}

/** `art` as the pen shows it: `own` is the Vale's picture of the same region and kind. The art itself is left as it was made. */
export function bakeView(kind: FarKind, art: Pixels, own: Pixels): Pixels {
  const W = farWidth(kind), H = VALE_ROWS, out = cloneData(art), blend = farBlend(kind);
  const copy = (from: Pixels, x: number, sy: number, y: number) => {
    const i = (y * W + x) * 4;
    if (sy < 0 || sy >= H) { out.data.fill(0, i, i + 4); return; }
    const s = (sy * W + x) * 4;
    for (let k = 0; k < 4; k++) out.data[i + k] = from.data[s + k];
  };
  for (let x = 0; x < W; x++) {
    const edge = Math.min(x, W - 1 - x);
    if (edge < blend) {
      const mine = smooth(edge / blend), a = groundTop(art, x), b = groundTop(own, x), top = Math.round(b + (a - b) * mine);
      for (let y = 0; y < H; y++) {
        const from = y < top ? mine > .5 : dither(x, y) < mine;   // (above the hills, birds and clouds are one picture's or the other's, not a mix of dots)
        const [pic, t] = from ? [art, a] : [own, b];
        copy(pic, x, t >= H ? H : y < top ? y - top + t : Math.min(H - 1, y - top + t), y);
        if (y >= top && out.data[(y * W + x) * 4 + 3] === 0) copy(from ? own : art, x, Math.min(H - 1, y - top + (from ? b : a)), y);   // (a picture with nothing in this column: the other one's)
      }
    }
    if (kind === 'land') for (let y = VALE_GROUND; y < H; y++) if (out.data[(y * W + x) * 4 + 3] === 0) copy(own, x, y, y);   // (the meadow stands against it here: no holes)
  }
  return out;
}

/** What is left of a picture once its sky is cleared: every pixel joined to the top edge that is close (`tolerance` 0..100) to the colour of the pixel it was reached from and not far from the sky's own. */
export function clearSky(p: Pixels, tolerance: number): void {
  const { width: W, height: H, data: d } = p, step = (tolerance * 1.2) ** 2, whole = (tolerance * 5) ** 2, seen = new Uint8Array(W * H), stack: number[] = [], sky = [0, 0, 0];
  let n = 0;
  for (let x = 0; x < W; x++) if (d[x * 4 + 3]) { n++; for (let k = 0; k < 3; k++) sky[k] += d[x * 4 + k]; }
  if (!n || tolerance <= 0) return;
  const gap = (i: number, r: number, g: number, b: number) => (d[i] - r) ** 2 + (d[i + 1] - g) ** 2 + (d[i + 2] - b) ** 2;
  const reach = (q: number, from: number) => {
    if (seen[q]) return;
    const i = q * 4;
    if (d[i + 3] && (gap(i, sky[0] / n, sky[1] / n, sky[2] / n) > whole || (from >= 0 && d[from * 4 + 3] && gap(i, d[from * 4], d[from * 4 + 1], d[from * 4 + 2]) > step))) return;
    seen[q] = 1; stack.push(q);
  };
  for (let x = 0; x < W; x++) reach(x, -1);
  while (stack.length) {
    const q = stack.pop()!, x = q % W;
    if (x) reach(q - 1, q); if (x < W - 1) reach(q + 1, q); if (q >= W) reach(q - W, q); if (q < W * (H - 1)) reach(q + W, q);
  }
  for (let q = 0; q < W * H; q++) if (seen[q]) d.fill(0, q * 4, q * 4 + 4);
}
