/**
 * The earth below the pen's soil, down to the planet's middle: sixteen layers (the first four are the soil the pen has always had), and the
 * caves between the soil and the magma. Depths are native pixels under the lip of the soil. Everything is worked out from the place alone, so
 * nothing of it is saved, and the picture is the same on every visit.
 */

/** where the old soil's picture ends, where the layers start to bend round the middle, and the middle */
export const SOIL_END = 768, CURVE = 3840, CENTRE = 6656;
/** the pen's loop, in native pixels (128 chunks) */
export const CHUNKS = 128, CELL = 256, LOOP = CHUNKS * CELL;
/** The planet turns twice as the view goes once round the valley, so that its edge under the magma moves at the pace of the rock above it. */
export const TURN = LOOP / (4 * Math.PI);

export interface Layer { /** i18n: `deep.<key>` */ key: string; top: number; bottom: number; /** how deep its foot is in the real Earth, km */ km: number }
const row = (key: string, height: number, km: number) => ({ key, height, km });
export const LAYERS: readonly Layer[] = (() => {
  let y = 0;
  return [
    row('topsoil', 128, .001), row('subsoil', 192, .003), row('deepsoil', 192, .012), row('bedrock', 256, .06),
    row('sediment', 384, 1), row('karst', 512, 2), row('aquifer', 384, 4), row('metamorphic', 384, 10),
    row('crystal', 512, 15), row('lowercrust', 384, 25), row('magma', 512, 35), row('uppermantle', 512, 410),
    row('transition', 384, 660), row('lowermantle', 640, 2891), row('outercore', 768, 5150), row('innercore', 512, 6371),
  ].map(({ key, height, km }) => ({ key, top: y, bottom: y += height, km }));
})();

/** which layer (0..15) a depth is in */
export function layerAt(y: number): number {
  let n = 0;
  while (n < LAYERS.length - 1 && y >= LAYERS[n].bottom) n++;
  return n;
}
/** how deep that is in the real Earth, km: each layer has its own scale */
export function kmAt(y: number): number {
  const n = layerAt(y), { top, bottom, km } = LAYERS[n], from = n ? LAYERS[n - 1].km : 0;
  return from + (km - from) * Math.max(0, Math.min(1, (y - top) / (bottom - top)));
}
export function depthText(y: number): string {
  const km = kmAt(y), m = km * 1000;
  return km >= 100 ? Math.round(km) + ' km' : km >= 1 ? km.toFixed(1) + ' km' : m >= 10 ? Math.round(m) + ' m' : m.toFixed(1) + ' m';
}

/** The furthest down the view goes (its `depth`): the planet's middle in the middle of the picture. `rest`: where the lip of the soil is in the picture when the view is at the ground. */
export const deepest = (H: number, rest: number) => CENTRE + rest - Math.round(H / 2);
/** Where the arrows stop on the way down: the soil, then each layer it does not show, then the middle. */
export function deepStops(H: number, rest: number, soil: number): number[] {
  const out = [soil];
  for (const { top, bottom } of LAYERS.slice(3, 15)) {
    const at = Math.round((top + bottom) / 2 + rest - H / 2);
    if (at > soil + 100) out.push(at);
  }
  out.push(deepest(H, rest));
  return out;
}

/** a number 0..1 that belongs to a place */
export function hash(x: number, y: number, k: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(k | 0, 0x9e3779b1);
  h = Math.imul(h ^ h >>> 15, 0x85ebca6b);
  h = Math.imul(h ^ h >>> 13, 0xc2b2ae35);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** Smooth noise, 0..1, with bumps `w` by `h` pixels. `w` divides the loop, so it closes. */
export function noise(x: number, y: number, w: number, h: number, k: number): number {
  const n = LOOP / w, u = x / w, v = y / h, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  const s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), i0 = mod(i, n), i1 = mod(i + 1, n);
  const p = hash(i0, j, k), q = hash(i0, j + 1, k);
  const top = p + (hash(i1, j, k) - p) * s, foot = q + (hash(i1, j + 1, k) - q) * s;
  return top + (foot - top) * t;
}

/** Where the soil's own caves lead on down through its floor, in chunk `i` (null: nowhere there). */
export function shaftAt(i: number): number | null {
  const id = mod(i, CHUNKS);
  return hash(id, 0, 401) < .4 ? 60 + Math.floor(hash(id, 1, 401) * 136) : null;
}

export type Filling = 'dry' | 'pool' | 'flooded' | 'lava';
/** A cavern: its middle within its cell (`y` from the top of the cell), and how far it reaches. */
export interface Cavern { x: number; y: number; rx: number; ry: number; layer: number; filling: Filling }
/** the rows of cells caves can be in, from the soil's end to the mantle */
export const CAVE_ROWS = (CURVE - SOIL_END) / CELL;
/** by layer: how often a cell has a cavern, how wide it may be, and how often one leads to the next beside it and below it */
const CAVES: Record<number, readonly [often: number, least: number, most: number, beside: number, below: number]> = {
  4: [.42, 22, 52, .55, .7], 5: [.96, 34, 100, .85, .62], 6: [.9, 40, 98, .85, .6], 7: [.4, 20, 46, .5, .55],
  8: [.9, 44, 100, .7, .5], 9: [.42, 20, 50, .5, .5], 10: [.8, 34, 92, .5, .35],
};
export function cavern(i: number, j: number): Cavern | null {
  if (j < 0 || j >= CAVE_ROWS) return null;
  const id = mod(i, CHUNKS), r = (k: number) => hash(id, j, 500 + k), y0 = SOIL_END + j * CELL;
  let y = 88 + Math.floor(r(1) * 80);
  const layer = layerAt(y0 + y), [often, least, most] = CAVES[layer];
  if (r(0) > often && !(j === 0 && shaftAt(id) !== null)) return null;
  // (many small ones and a few that are enormous)
  const rx = Math.round(least + (most - least) * r(2) ** 1.6), ry = Math.min(66, Math.round(rx * (.42 + .3 * r(3))) + 6);
  y = Math.min(y, CURVE - 48 - ry - y0);
  const filling: Filling = layer === 6 ? 'flooded' : layer === 10 ? (r(4) < .72 ? 'lava' : 'dry') : layer === 5 && rx > 48 && r(4) < .55 ? 'pool' : 'dry';
  return { x: 100 + Math.floor(r(5) * 56), y, rx, ry, layer, filling };
}
/** how high what fills a cavern stands, in halves of its height from its middle */
export const SURFACE: Record<Filling, number> = { dry: 9, flooded: 9, pool: .35, lava: .3 };
export interface Way { /** from the corner of the cell it starts in */ points: { x: number; y: number }[]; r: number }
/** The passages that start in a cell: to the cavern beside it, to the one below, and up to a shaft from the soil. */
export function ways(i: number, j: number): Way[] {
  const a = cavern(i, j), out: Way[] = [], id = mod(i, CHUNKS);
  if (!a) return out;
  const r = (k: number) => hash(id, j, 600 + k), [, , , beside, below] = CAVES[a.layer];
  const wind = (from: { x: number; y: number }, to: { x: number; y: number }, k: number, most: number) => {
    const n = Math.max(3, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / 42)), points = [from];
    const len = Math.hypot(to.x - from.x, to.y - from.y), nx = -(to.y - from.y) / len, ny = (to.x - from.x) / len;
    for (let q = 1; q < n; q++) {
      const t = q / n, off = (r(k + q) - .5) * 2 * most * Math.sin(t * Math.PI);
      points.push({ x: Math.round(from.x + (to.x - from.x) * t + nx * off), y: Math.round(from.y + (to.y - from.y) * t + ny * off) });
    }
    points.push(to);
    return points;
  };
  const right = cavern(i + 1, j), wide = 7 + Math.floor(r(1) * 8);
  /** (a passage leaves a pool, or a lake of fire, above its surface) */
  const door = (c: Cavern) => c.y + Math.min(0, Math.round(c.ry * SURFACE[c.filling]) - wide - 9);
  if (right && r(0) < beside) out.push({ points: wind({ x: a.x, y: door(a) }, { x: right.x + CELL, y: door(right) }, 10, 26), r: wide });
  const under = cavern(i, j + 1);
  // (what is full of water or lava does not drain into the cave below)
  const holds = a.filling === 'pool' || a.filling === 'lava' || (a.filling === 'flooded' && under?.filling !== 'flooded');
  if (under && !holds && r(2) < below) out.push({ points: wind({ x: a.x, y: a.y }, { x: under.x, y: under.y + CELL }, 30, 40), r: 7 + Math.floor(r(3) * 7) });
  const shaft = j === 0 ? shaftAt(id) : null;
  if (shaft !== null) out.push({ points: [{ x: shaft, y: -40 }, { x: shaft, y: 14 }, ...wind({ x: shaft, y: 14 }, { x: a.x, y: a.y }, 50, 14).slice(1)], r: 12 });
  return out;
}

/** A crack along which the rock has slipped: where it crosses the middle of its height, how it leans, and how far one side has dropped. */
export interface Fault { x: number; y: number; half: number; lean: number; drop: number }
export function fault(i: number): Fault | null {
  const id = mod(i, CHUNKS), r = (k: number) => hash(id, k, 700);
  if (r(0) > .36) return null;
  return { x: Math.floor(r(1) * CELL), y: 1100 + Math.floor(r(2) * 2300), half: 260 + Math.floor(r(3) * 280), lean: (r(4) < .5 ? -1 : 1) * (.15 + .35 * r(5)), drop: (r(6) < .5 ? -1 : 1) * (14 + Math.floor(r(7) * 26)) };
}
/** how far a fault has moved the rock at (x, y): nothing on one side of it, fading out on the other. `x` from the corner of the fault's own cell */
export function slip(f: Fault, x: number, y: number): number {
  const t = Math.abs(y - f.y) / f.half;
  if (t >= 1) return 0;
  const side = x - f.x - f.lean * (y - f.y);
  return side <= 0 || side > 400 ? 0 : f.drop * Math.min(1, (1 - t) * 3) * (1 - side / 400);
}
const wave = (x: number, times: number) => Math.sin(x * times * 2 * Math.PI / LOOP);
/** the bends the layers have been pressed into: how far the rock at (x, y) has moved */
export function fold(x: number, y: number): number {
  const press = Math.max(0, 1 - Math.abs(y - 2240) / 900), tilt = y / 520;
  return (7 + 22 * press) * Math.sin(x * 61 * 2 * Math.PI / LOOP + tilt) + (4 + 9 * press) * Math.sin(x * 149 * 2 * Math.PI / LOOP - tilt * 1.7) + 3 * wave(x, 403);
}
/** the rock begins this far down (the soil's own bedrock hangs over the first of it), and ends here, where the mantle does */
export const rockFrom = (x: number) => 786 + Math.round(8 * wave(x, 97) + 5 * wave(x, 311) + 3 * wave(x, 1201));
export const rockTo = (x: number) => 3824 + Math.round(8 * wave(x, 83) + 4 * wave(x, 293) + 2 * wave(x, 1103));
