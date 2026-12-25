/**
 * Paints the rock under the pen's soil, one square of 256 pixels at a time, from the Heart of the World pack (public/assets/terrain/heart).
 * Pure pixel work on plain arrays: it runs in a worker (penDeep.worker.ts), and in the tests without any canvas. A square is painted from the
 * place alone and looks a little past its own edges, so that caves, crystals and light carry on into the next one.
 */
import { CAVE_ROWS, type Cavern, cavern, CELL, CENTRE, fault, fold, hash, LAYERS, LOOP, noise, rockFrom, rockTo, slip, SOIL_END, SURFACE, ways } from '../domain/penDeep';

/** the pack's page: its colours with the relief shaded in, and its own light (both rgba) */
export interface HeartPage { w: number; lit: Uint8ClampedArray; glow: Uint8ClampedArray }
/** something that moves, over the picture: an animation of the pack, `n` of its frames one below another */
export interface Moving { fx: number; x: number; y: number; n: number; /** the frame it is at when the others start */ off: number; /** seconds between one run and the next (0: all the time) */ rest: number }
/** Spots of a square that glow and change: LAKE, FILM (the skin of a lake of lava) or CRACK, with the place, as kind << 16 | y << 8 | x. */
export interface RockSquare { data: Uint8ClampedArray; moving: Moving[]; hot: Uint32Array }
export const LAKE = 1, FILM = 2, CRACK = 3;
export const SQUARE = CELL;

// The pack: 18 frames to a layer, then the finds, then the animations of six frames (docs: art/heart/README.md).
const OUTCROP = 5, VEIN = 9, CLUSTER = 12, PENDANT = 15, SPIRE = 16;
const FIND = 288;
export const FX = { drip: 324, ripple: 330, falls: 336, bubbles: 342, glint: 348, lavafall: 354, ember: 360, steam: 366, current: 372, pulse: 378 };
export const HEART = FIND + 31;
const SHALE = 3, SANDSTONE = 4, LIMESTONE = 5, AQUIFER = 6, MARBLE = 7, AMETHYST = 8, GRANITE = 9, BASALT = 10, MOLTEN = 14;
/** where a frame is on the page */
export const frameAt = (k: number) => [2 + k % 8 * 36, 2 + (k >> 3) * 36] as const;

/** by layer: how light the rock is of itself, what lies in it, what stands on its caves' floors, and how often */
const LOOK: Record<number, { light: number; buried: number[]; floor: number[]; often: number }> = {
  4: { light: .86, buried: [6, 7, 8, 9, 10, 11, 6, 8], floor: [14, 2], often: .3 },
  5: { light: .74, buried: [6, 9, 8, 10], floor: [14, 14, 3, 4], often: .5 },
  6: { light: .72, buried: [12, 9], floor: [12, 14], often: .4 },
  7: { light: .72, buried: [25, 24, 28, 27], floor: [25, 16], often: .35 },
  8: { light: .6, buried: [13, 15, 17], floor: [17, 15, 12, 13], often: .7 },
  9: { light: .78, buried: [30, 29, 26, 25, 27, 32], floor: [18, 22, 18], often: .45 },
  10: { light: .74, buried: [19, 21], floor: [19, 21, 23, 22], often: .5 },
};
const MX = 48, MY = 144, MW = SQUARE + 2 * MX, MH = SQUARE + 2 * MY;
const ROCK = 0, AIR = 1, WATER = 2, LAVA = 3;
/** the water stands this high in the passages that come down into the flooded layer */
const TABLE = LAYERS[6].top + 12;
const smooth = (t: number) => t * t * (3 - 2 * t);
const BAYER = [0, .5, .75, .25];

/** What is hollow in a square and round it, and what it is filled with. */
export function hollows(id: number, y0: number): Uint8Array {
  const open = new Uint8Array(MW * MH), j0 = (y0 - SOIL_END) / CELL, x0 = id * CELL;
  const rough = new Float32Array(MW * MH).fill(NaN);
  const cut = (cx: number, cy: number, rx: number, ry: number, flat: number) => {
    const reach = 7;
    for (let y = Math.max(0, Math.floor(cy - ry - reach) + MY); y < Math.min(MH, cy + ry + reach + MY); y++) for (let x = Math.max(0, Math.floor(cx - rx - reach) + MX); x < Math.min(MW, cx + rx + reach + MX); x++) {
      const at = y * MW + x;
      if (open[at]) continue;
      const dx = x - MX - cx, dy = y - MY - cy;
      let n = rough[at];
      if (n !== n) { const wx = x0 + x - MX, wy = y0 + y - MY; n = rough[at] = (noise(wx, wy, 16, 13, 41) - .5) * 9 + (noise(wx, wy, 64, 40, 42) - .5) * 9; }
      const k = Math.min(rx, ry);
      if (Math.hypot(dx / (rx + n * rx / k * .6), dy / (ry + n)) < 1 && dy < flat + n * .5) open[at] = AIR;
    }
  };
  const near: { c: Cavern; x: number; y: number }[] = [];
  for (let j = j0 - 2; j <= j0 + 1; j++) for (let i = -2; i <= 1; i++) {
    const c = cavern(id + i, j), ox = i * CELL, oy = (j - j0) * CELL;
    if (!c) continue;
    near.push({ c, x: ox + c.x, y: oy + c.y });
    // A big cavern is two or three hollows run together, with a floor to stand on unless it holds water or fire.
    const flat = c.filling === 'dry' ? c.ry * .55 : 999;
    cut(ox + c.x, oy + c.y, c.rx, c.ry, flat);
    if (c.rx > 40) {
      const side = hash(id + i & 127, j, 51) < .5 ? -1 : 1;
      cut(ox + c.x + side * Math.round(c.rx * .45), oy + c.y - Math.round(c.ry * .3), Math.round(c.rx * .5), Math.round(c.ry * .85), flat + c.ry * .3);
    }
    for (const w of ways(id + i, j)) for (let k = 1; k < w.points.length; k++) {
      const a = w.points[k - 1], b = w.points[k], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
      for (let q = 0; q <= n; q++) {
        const x = ox + Math.round(a.x + (b.x - a.x) * q / n), y = oy + Math.round(a.y + (b.y - a.y) * q / n);
        if (x > -MX - 30 && x < SQUARE + MX + 30 && y > -MY - 30 && y < SQUARE + MY + 30) cut(x, y, w.r, w.r, 999);
      }
    }
  }
  const flooded = LAYERS[6];
  for (let y = 0; y < MH; y++) {
    const wy = y0 + y - MY;
    if (wy >= TABLE && wy < flooded.bottom + 40) for (let x = 0; x < MW; x++) if (open[y * MW + x]) open[y * MW + x] = WATER;
  }
  for (const { c, x: cx, y: cy } of near) {
    const what = c.filling === 'pool' ? WATER : c.filling === 'lava' ? LAVA : 0, from = c.ry * SURFACE[c.filling], to = c.ry * 1.3;
    if (!what) continue;
    const y1 = Math.min(MH, Math.round(cy + to) + MY), half = Math.round(c.rx * 1.25);
    for (let y = Math.max(0, Math.round(cy + from) + MY); y < y1; y++) for (let x = Math.max(0, cx - half + MX); x < Math.min(MW, cx + half + MX); x++) if (open[y * MW + x]) open[y * MW + x] = what;
  }
  return open;
}

/** how far each spot of rock is from the nearest cave, up to 40 */
function depths(open: Uint8Array) {
  const d = new Uint8Array(MW * MH);
  for (let i = 0; i < d.length; i++) d[i] = open[i] ? 0 : 40;
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const i = y * MW + x; if (d[i]) d[i] = Math.min(d[i], x ? d[i - 1] + 1 : 40, y ? d[i - MW] + 1 : 40); }
  for (let y = MH - 1; y >= 0; y--) for (let x = MW - 1; x >= 0; x--) { const i = y * MW + x; if (d[i]) d[i] = Math.min(d[i], x < MW - 1 ? d[i + 1] + 1 : 40, y < MH - 1 ? d[i + MW] + 1 : 40); }
  return d;
}

/** which of the pack's rocks is at a place: beds of sediment, lenses and intrusions; `v` is the depth it lay at before it was folded */
function rockAt(layer: number, x: number, v: number): number {
  switch (layer) {
    case 4: { const h = hash(Math.floor(v / 46), 0, 61); return h < .45 ? SANDSTONE : h < .72 ? SHALE : LIMESTONE; }
    case 5: return hash(Math.floor(v / 74), 0, 62) < .2 ? SHALE : LIMESTONE;
    case 6: return noise(x, v, 128, 60, 63) > .62 ? LIMESTONE : AQUIFER;
    case 7: { const h = hash(Math.floor(v / 38), 0, 64); return h < .55 ? MARBLE : h < .8 ? SHALE : GRANITE; }
    case 8: return noise(x, v, 128, 90, 65) > .5 ? AMETHYST : GRANITE;
    case 9: return noise(x, v, 64, 150, 66) > .72 ? BASALT : GRANITE;
    default: return layer < 4 ? SHALE : layer;
  }
}

/** Where in the run of the light each crack of a square is (its corner at `x0`, `y0`): worked out once, for `warm`. */
export const phases = (hot: Uint32Array, x0: number, y0: number) => Uint8Array.from(hot, (spot) => { const X = x0 + (spot & 255), Y = y0 + (spot >> 8 & 255); return (X + Y * 2 + 5 * Math.round(Math.sin(X / 23) * 4) >> 1) & 63; });
const PULSE = Array.from({ length: 64 }, (_, i) => .86 + .3 * Math.max(0, Math.sin(i / 64 * 2 * Math.PI)));
/** The hot spots of a square at a step of the clock, into its pixels: lava drifts, its skin flickers, and light runs through the cracks. `still` holds the square as it was painted; `x0`, `y0` is its corner. */
export function warm(px: Uint32Array, still: Uint32Array, hot: Uint32Array, phase: Uint8Array, { lit, w: PW }: HeartPage, x0: number, y0: number, step: number) {
  const [ax, ay] = frameAt(MOLTEN * 18), [cx, cy] = frameAt(FX.current + step % 6);
  for (let n = 0; n < hot.length; n++) {
    const spot = hot[n], kind = spot >> 16, y = spot >> 8 & 255, x = spot & 255, X = x0 + x, Y = y0 + y;
    let r: number, g: number, b: number;
    if (kind === LAKE) {
      const q = ((ay + (Y - (step >> 2) & 31)) * PW + ax + (X - step + Math.round(3 * Math.sin(Y / 9 + step / 11)) & 31)) * 4;
      r = lit[q]; g = lit[q + 1] * .86; b = lit[q + 2] * .7;
      // (the pack's own current runs over it)
      const c = ((cy + (Y & 31)) * PW + cx + (X & 31)) * 4;
      if (lit[c + 3] > 127) { r = lit[c]; g = lit[c + 1]; b = lit[c + 2]; }
    } else if (kind === FILM) {
      const up = hash(X >> 2, step >> 2, 77) > .6 ? 1 : 0;
      r = 255; g = 214 + 30 * up; b = 104 + 62 * up;
    } else {
      const c = still[y << 8 | x], k = PULSE[phase[n] - step & 63];
      r = Math.min(255, (c & 255) * k); g = Math.min(255, (c >> 8 & 255) * k * (k > 1 ? 1.12 : 1)); b = c >> 16 & 255;
    }
    px[y << 8 | x] = 0xff000000 | b << 16 | g << 8 | r;
  }
}

/** One square: chunk `id`, `y0` its top. `soil`: 128 by 128 pixels of the bedrock that ends above it. */
export function paintRock(id: number, y0: number, page: HeartPage, soil?: Uint8ClampedArray): RockSquare {
  const data = new Uint8ClampedArray(SQUARE * SQUARE * 4), moving: Moving[] = [], x0 = id * CELL, caves = y0 < SOIL_END + CAVE_ROWS * CELL;
  const open = caves ? hollows(id, y0) : new Uint8Array(MW * MH), far = depths(open), j0 = (y0 - SOIL_END) / CELL;
  const { lit, glow, w: PW } = page;
  const faults = [-3, -2, -1, 0, 1, 2].flatMap((i) => { const f = fault(id + i); return f ? [{ ...f, x: f.x + i * CELL }] : []; }).filter((f) => Math.abs(f.y - y0 - 128) < f.half + 128);

  // What shines: lava, crystals, still water, vents.
  const lamps: { x: number; y: number; reach: number; power: number; tint: readonly [number, number, number] }[] = [];
  const homes: { c: Cavern; x: number; y: number; i: number; j: number }[] = [];
  for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = -1; i <= 1; i++) {
    const c = cavern(id + i, j);
    if (!c) continue;
    const x = i * CELL + c.x, y = (j - j0) * CELL + c.y;
    homes.push({ c, x, y, i: id + i, j });
    if (c.filling === 'lava') lamps.push({ x, y: y + c.ry * .5, reach: c.rx + 74, power: 1.25, tint: [1.25, .62, .28] });
    else if (c.layer === 8) lamps.push({ x, y, reach: c.rx + 60, power: 1.05, tint: [.95, .72, 1.3] });
    else if (c.layer === 6) lamps.push({ x, y, reach: c.rx + 44, power: .55, tint: [.5, 1.05, 1.15] });
    else if (c.layer === 9) lamps.push({ x, y: y + c.ry * .4, reach: c.rx + 40, power: .8, tint: [1.2, .66, .36] });
    else if (c.layer === 5) lamps.push({ x, y, reach: c.rx + 34, power: .42, tint: [.72, .95, 1.1] });
  }
  const light = (x: number, y: number, out: number[]) => {
    out[0] = out[1] = out[2] = 0;
    const step = BAYER[(y & 1) * 2 + (x & 1)] * .9;
    for (const l of lamps) {
      const d = ((x - l.x) ** 2 + (y - l.y) ** 2) / (l.reach * l.reach);
      if (d >= 1) continue;
      const v = Math.floor((1 - d) ** 2 * l.power * 7 + step) / 7;
      out[0] += v * l.tint[0]; out[1] += v * l.tint[1]; out[2] += v * l.tint[2];
    }
  };
  const L = [0, 0, 0], heat = new Uint8Array(SQUARE * SQUARE);
  const put = (at: number, r: number, g: number, b: number) => { heat[at >> 2] = 0; data[at] = r; data[at + 1] = g; data[at + 2] = b; data[at + 3] = 255; };

  for (let x = 0; x < SQUARE; x++) {
    const X = x0 + x, first = rockFrom(X), last = caves ? rockTo(X) : 1e9;
    for (let y = 0; y < SQUARE; y++) {
      const Y = y0 + y, at = (y * SQUARE + x) * 4, m = (y + MY) * MW + x + MX;
      if (Y >= last) continue;   // (the mantle is drawn from there: penDeepCore.ts)
      let v = Y + fold(X, Y), crack = false;
      for (const f of faults) {
        v += slip(f, x, Y);
        const s = x - f.x - f.lean * (Y - f.y), t = Math.abs(Y - f.y) / f.half;
        if (t < 1 && Math.abs(s + 4 * Math.sin(Y / 17)) < 1.6 * Math.min(1, (1 - t) * 4)) crack = true;
      }
      let layer = 4;
      while (layer < 15 && v >= LAYERS[layer].bottom) layer++;
      if (caves && layer > 10) layer = 10;
      const rock = rockAt(layer, X, v), iv = Math.floor(v);
      const u = X + Math.round(5 * Math.sin(iv * Math.PI / 64) + 2 * Math.sin(iv * Math.PI / 16));
      const shape = noise(X, v, 64, 44, 71), variant = shape < .42 ? 0 : shape < .6 ? 1 : 2;
      const [fx, fy] = frameAt(rock * 18 + variant);
      const p = ((fy + (iv & 31)) * PW + fx + (u & 31)) * 4;
      let r = lit[p], g = lit[p + 1], b = lit[p + 2];
      const bed = Y < first;
      if (bed && soil) { const q = ((Y & 127) * 128 + (X & 127)) * 4; r = soil[q]; g = soil[q + 1]; b = soil[q + 2]; }
      const what = open[m];
      if (what === AIR || (what === ROCK && far[m] < 26)) light(x, y, L); else L[0] = L[1] = L[2] = 0;
      const big = .78 + .38 * noise(X, Y, 256, 190, 72);
      if (what === ROCK) {
        const near = far[m], own = (bed ? 1 : (LOOK[layer]?.light ?? .8)) * big;
        // Veins: thin ridges in slow noise, so they branch and run on. In the lower crust some of them still glow.
        let hot = 0;
        if (!bed) {
          const ridge = Math.abs(noise(X, v, 64, 52, 73) - .5) + Math.abs(noise(X, v, 16, 14, 74) - .5) * .05;
          if (ridge < .014 && noise(X, v, 256, 160, 75) > .5) {
            const kind = layer === 9 || layer === 10 ? BASALT : layer === 4 ? LIMESTONE : layer === 7 ? SANDSTONE : layer === 8 ? AMETHYST : rock;
            const t = ridge < .007 ? 1.25 : .9;
            [r, g, b] = kind === BASALT ? [255 * t, 128 * t, 42 * t] : kind === AMETHYST ? [196 * t, 132 * t, 240 * t] : kind === SANDSTONE ? [226 * t, 178 * t, 112 * t] : kind === LIMESTONE ? [178 * t, 188 * t, 204 * t] : [112 * t, 196 * t, 204 * t];
            if (kind === BASALT) hot = 1;
          } else if (crack) { r *= .4; g *= .4; b *= .45; }
        }
        // Light reaches a little way into the walls. Ledges catch it, and the undersides of the rock do not.
        const into = near < 26 ? (1 - near / 26) ** 1.5 : 0;
        const top = near <= 2 && open[m - MW * near] ? 1.45 : near <= 2 && open[m + MW * near] ? .62 : 1;
        const k = own * top;
        r = r * (k + L[0] * into) + (hot && 34); g = g * (k + L[1] * into); b = b * (k + L[2] * into);
        if (hot) { r = Math.max(r, 205); g = Math.max(g, 84); }
      } else if (what === AIR) {
        // the wall at the back of the cave
        const k = .2 * big;
        r = r * (k + L[0] * .5) + 5; g = g * (k + L[1] * .5) + 4; b = b * (k + L[2] * .5) + 11;
      } else if (what === WATER) {
        let deep = 0;
        while (deep < 60 && open[m - deep * MW] === WATER) deep++;
        const sunk = Y >= TABLE, k = Math.min(1, (sunk ? Y - TABLE : deep) / 60), edge = deep === 1 && open[m - MW] === AIR;
        const sway = Math.floor((X + 9 * Math.sin(Y / 11)) / 7) + Math.floor(Y / 5) & 7 ? 0 : 9;
        r = edge ? 150 : 22 - 12 * k + r * .1 + sway * .5; g = edge ? 226 : 92 - 50 * k + g * .12 + sway; b = edge ? 220 : 118 - 52 * k + b * .14 + sway;
      } else {
        let deep = 0;
        while (deep < 12 && open[m - deep * MW] === LAVA) deep++;
        const [ax, ay] = frameAt(MOLTEN * 18 + variant), q = ((ay + (Y & 31)) * PW + ax + (X + 3 * Math.round(Math.sin(Y / 9)) & 31)) * 4;
        r = deep === 1 ? 255 : lit[q]; g = deep === 1 ? 226 : lit[q + 1] * .86; b = deep === 1 ? 122 : lit[q + 2] * .7;
      }
      // The soil's dark, carried on from its last row and lifted as the rock takes over.
      if (Y < SOIL_END + 256) {
        const a = .67 * (1 - Math.floor((Y - SOIL_END) / 16) / 16);
        r = r * (1 - a) + 23 * a; g = g * (1 - a) + 19 * a; b = b * (1 - a) + 36 * a;
      }
      put(at, r, g, b);
      // (cracks: what is orange in the rock near the magma)
      heat[at >> 2] = what === LAVA ? (open[m - MW] === LAVA ? LAKE : FILM) : what === ROCK && layer > 8 && r > 100 && r > g * 1.5 && r > b * 2.2 ? CRACK : 0;
    }
  }

  const L2 = [0, 0, 0];
  /** a frame of the pack with its corner at (x, y): `on` says which spots take it, `k` how light it is of itself */
  const stamp = (frame: number, x: number, y: number, k: number, on: (m: number) => boolean, flip = false) => {
    if (x > SQUARE || y > SQUARE || x < -32 || y < -32) return;
    const [fx, fy] = frameAt(frame);
    for (let j = Math.max(0, -y); j < 32 && y + j < SQUARE; j++) for (let i = Math.max(0, -x); i < 32 && x + i < SQUARE; i++) {
      const p = ((fy + j) * PW + fx + (flip ? 31 - i : i)) * 4, at = ((y + j) * SQUARE + x + i) * 4;
      if (lit[p + 3] < 128 || !data[at + 3] || !on((y + j + MY) * MW + x + i + MX)) continue;
      light(x + i, y + j, L2);
      put(at, lit[p] * (k + L2[0]) + glow[p] * .7, lit[p + 1] * (k + L2[1]) + glow[p + 1] * .7, lit[p + 2] * (k + L2[2]) + glow[p + 2] * .7);
    }
  };
  const inRock = (m: number) => !open[m], inCave = (m: number) => open[m] === AIR, inHollow = (m: number) => open[m] > 0;

  if (caves) {
    // Buried things: boulders, fossils and ores, and the pack's own veins.
    for (let gy = -1; gy <= 5; gy++) for (let gx = -1; gx <= 4; gx++) {
      const wx = (x0 + gx * 64 + LOOP) % LOOP, wy = y0 + gy * 52, h = (k: number) => hash(wx, wy, 80 + k);
      const x = gx * 64 + Math.floor(h(0) * 32), y = gy * 52 + Math.floor(h(1) * 20), layer = Math.max(4, Math.min(10, LAYERS.findIndex((l) => wy + 30 + fold(wx + 30, wy + 30) < l.bottom)));
      const mid = (y + 16 + MY) * MW + x + 16 + MX, look = LOOK[layer];
      if (y0 + y < 812 || y0 + y > CENTRE || y0 + y + 32 > 3808 || far[mid] < 25) continue;
      if (h(2) < .1) stamp(FIND + look.buried[Math.floor(h(3) * look.buried.length)], x, y, look.light + .12, inRock, h(4) < .5);
      else if (h(2) < .3) stamp(rockAt(layer, wx, wy) * 18 + OUTCROP + Math.floor(h(3) * 4), x, y, look.light * .92, inRock, h(4) < .5);
      else if (h(2) < .42) stamp(rockAt(layer, wx, wy) * 18 + VEIN + Math.floor(h(3) * 3), x, y, look.light * 1.15, inRock, h(4) < .5);
    }
    crystals();
    // What hangs from the caves' ceilings and stands on their floors.
    for (let slot = -3; slot <= 18; slot++) {
      const wx = (x0 + slot * 16 + LOOP) % LOOP, x = slot * 16 + Math.floor(hash(wx, 0, 90) * 12), mx = x + MX;
      if (mx < 14 || mx >= MW - 14) continue;
      for (let my = 1; my < MH - 1; my++) {
        const m = my * MW + mx, y = my - MY, h = (k: number) => hash(wx, y0 + y, 90 + k);
        if (!open[m]) continue;
        const layer = Math.max(4, Math.min(10, LAYERS.findIndex((l) => y0 + y < l.bottom))), stone = layer === 4 || layer === 7 ? rockAt(layer, x0 + x, y0 + y + fold(x0 + x, y0 + y)) : layer;
        if (!open[m - MW] && open[m] === AIR) {
          let run = 0;
          while (run < 132 && my + run < MH && open[m + run * MW]) run++;
          let foot = my + run;
          const lands = run < 132 && foot < MH && open[m + (run - 1) * MW] === AIR;
          if (lands && run > 22 && h(1) < (layer === 5 ? .3 : layer === 4 || layer === 7 ? .1 : .03)) column(x, y, run, stone, h(2) < .55, 4 + Math.round(run / 15 + h(3) * 3));
          else if (h(4) < (layer === 5 || layer === 6 ? .5 : layer === 8 ? .3 : .22)) {
            let up = my;
            for (let i = -11; i <= 11; i++) { let k = my; while (k > my - 14 && open[k * MW + mx + i]) k--; up = Math.min(up, k); }
            stamp(stone * 18 + PENDANT + (h(5) < .5 ? 0 : 2), x - 16, up - MY, LOOK[layer].light, inCave, h(6) < .5);
          }
          if (own(x, y) && (layer === 5 || layer === 6) && h(7) < .1) { foot = Math.min(28, run); if (foot > 20) moving.push({ fx: FX.drip, x: x - 16, y, n: 1, off: Math.floor(h(8) * 6), rest: 2 + h(9) * 5 }); }
        }
        if (!open[m + MW] && open[m] !== LAVA) {
          const wet = open[m] === WATER;
          let down = my;
          for (let i = -9; i <= 9; i++) { let k = my; while (k < Math.min(MH - 1, my + 12) && open[k * MW + mx + i]) k++; down = Math.max(down, k); }
          const top = down - MY - 31, k = LOOK[layer].light * (wet ? .75 : 1.1), pick = h(11), flip = h(13) < .5;
          if (pick < LOOK[layer].often * .42) {
            const f = LOOK[layer].floor, told = f[Math.floor(h(12) * f.length)], find = wet && told < 5 ? 14 : told;
            stamp(FIND + find, x - 16, top, k + .1, inHollow, flip);
            if (find === 18 && own(x, y)) moving.push({ fx: FX.steam, x: x - 16, y: top - 26, n: 1, off: Math.floor(h(14) * 6), rest: 0 });
          } else if (pick < LOOK[layer].often * .7) stamp(stone * 18 + (layer === 5 || layer === 4 ? SPIRE : CLUSTER + Math.floor(h(12) * 3)), x - 16, top, k, inHollow, flip);
          else if (pick < LOOK[layer].often) stamp(stone * 18 + OUTCROP + Math.floor(h(12) * 4), x - 16, top, k, inHollow, flip);
        }
      }
    }
    for (const { c, x, y, i, j } of homes) {
      const h = (k: number) => hash((i + 128) % 128, j, 120 + k), at = x + Math.round((h(0) - .5) * c.rx * .9), mx = at + MX;
      if (!own(at, y) || mx < 16 || mx > MW - 17) continue;
      const level = c.filling === 'pool' ? Math.round(c.ry * SURFACE.pool) : c.filling === 'lava' ? Math.round(c.ry * SURFACE.lava) : 0;
      if (level) {
        // A stream falls into it from the ceiling.
        let up = y + MY;
        while (up > 1 && open[up * MW + mx]) up--;
        const drop = y + level - (up - MY);
        if (h(1) < (c.filling === 'pool' ? .6 : .5) && drop > 20 && up > 1) moving.push({ fx: c.filling === 'pool' ? FX.falls : FX.lavafall, x: at - 16, y: up - MY, n: drop / 32, off: 0, rest: 0 });
        if (c.filling === 'pool') moving.push({ fx: FX.ripple, x: at - 16, y: y + level - 15, n: 1, off: 0, rest: 0 }, { fx: FX.ripple, x: x + Math.round(c.rx * (h(2) - .5)) - 16, y: y + level - 15, n: 1, off: 3, rest: 1.7 });
        else moving.push({ fx: FX.ember, x: x - 30, y: y + level - 32, n: 1, off: 1, rest: 0 }, { fx: FX.ember, x: x + 4, y: y + level - 36, n: 1, off: 4, rest: 0 });
      }
      if (c.filling === 'flooded') moving.push({ fx: FX.bubbles, x: x - 16, y: y + 2, n: 1, off: Math.floor(h(3) * 6), rest: 1 + h(4) * 3 });
      if (c.layer === 8) for (let q = 0; q < 3; q++) moving.push({ fx: FX.glint, x: x + Math.round((h(5 + q) - .5) * c.rx * 1.3) - 16, y: y + Math.round((h(8 + q) - .3) * c.ry * .8) - 16, n: 1, off: q * 2, rest: 2 + h(11 + q) * 4 });
    }
  }
  /** each moving thing belongs to one square */
  function own(x: number, y: number) { return x >= 0 && x < SQUARE && y >= 0 && y < SQUARE; }

  // A pillar where a stalactite and a stalagmite have met, or nearly.
  function column(x: number, y: number, run: number, stone: number, met: boolean, half: number) {
    const [fx, fy] = frameAt(stone * 18 + OUTCROP + 2);
    for (let j = -6; j < run + 8; j++) {
      const t = Math.max(0, Math.min(1, j / run)), pinch = Math.abs(t * 2 - 1.1), w = Math.round((met ? .32 + .68 * pinch ** 1.8 : Math.max(0, pinch - .12) ** 1.2) * half + Math.sin((y0 + y + j) * .7) * .6);
      if (w < 1 || y + j < 0 || y + j >= SQUARE) continue;
      for (let i = -w; i <= w; i++) {
        const px = x + i, at = ((y + j) * SQUARE + px) * 4;
        if (px < 0 || px >= SQUARE || !data[at + 3] || !open[(y + j + MY) * MW + px + MX]) continue;
        // (its colours are those of the boulder of the same stone)
        const s = (i + w) / (2 * w + 1), p = ((fy + 12 + (j & 7)) * PW + fx + 10 + Math.floor(s * 11)) * 4, side = s < .25 ? 1.2 : s < .7 ? .95 : .6;
        const ring = (y0 + y + j + (i >> 1)) % 9 === 0 ? .8 : 1;
        light(px, y + j, L2);
        const k = LOOK[stone]?.light ?? .7;
        put(at, lit[p] * side * ring * (k + L2[0]), lit[p + 1] * side * ring * (k + L2[1]), lit[p + 2] * side * ring * (k + L2[2]));
      }
    }
  }

  // Crystals taller than a man, from the walls of the crystal caverns towards their middle.
  function crystals() {
    for (const { c, x, y, i, j } of homes) {
      if (c.layer !== 8) continue;
      const h = (k: number) => hash((i + 128) % 128, j, 140 + k), n = 3 + Math.floor(h(0) * 4);
      for (let q = 0; q < n; q++) {
        const up = h(1 + q * 5) < .28, a = (up ? -Math.PI / 2 : Math.PI / 2) + (h(2 + q * 5) - .5) * 2.1;
        const bx = x + Math.cos(a) * c.rx * .95, by = y + Math.sin(a) * c.ry * (up ? .95 : .62);
        const len = c.ry * (.55 + .8 * h(3 + q * 5)), lean = a + Math.PI + (h(4 + q * 5) - .5) * .8, half = Math.max(3, Math.round(len * (.1 + .07 * h(5 + q * 5))));
        const dx = Math.cos(lean), dy = Math.sin(lean), r = len + 12;
        for (let py = Math.max(0, Math.floor(by - r)); py < Math.min(SQUARE, by + r); py++) for (let px = Math.max(0, Math.floor(bx - r)); px < Math.min(SQUARE, bx + r); px++) {
          const along = (px - bx) * dx + (py - by) * dy, across = -(px - bx) * dy + (py - by) * dx;
          if (along < -8 || along > len) continue;
          const tip = len - half * 1.8, w = along > tip ? half * (len - along) / (half * 1.8) : half;
          if (Math.abs(across) > w) continue;
          const m = (py + MY) * MW + px + MX;
          if (!open[m] && far[m] > 5) continue;
          const s = across / half, col = facet(s, along > tip, Math.abs(across) > w - 1);
          const dim = .55 + .45 * smooth(Math.max(0, Math.min(1, (along + 8) / (len * .7))));
          put((py * SQUARE + px) * 4, col[0] * dim, col[1] * dim, col[2] * dim);
        }
      }
    }
  }
  const hot: number[] = [];
  heat.forEach((kind, i) => { if (kind) hot.push(kind << 16 | (i >> 8) << 8 | i & 255); });
  return { data, moving, hot: Uint32Array.from(hot) };
}
/** the faces of a crystal, from its light side to its dark one */
const facet = (s: number, tip: boolean, edge: boolean): readonly [number, number, number] =>
  edge && s < 0 ? [240, 216, 255] : tip ? (s < -.1 ? [226, 178, 255] : [150, 92, 214]) : s < -.45 ? [204, 146, 246] : s < .2 ? [166, 104, 226] : s < .65 ? [116, 66, 178] : [84, 46, 140];
