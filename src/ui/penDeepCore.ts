/**
 * The planet under the magma: its mantle and its core, drawn as a ball round the middle. What the rock is like at every angle and distance is
 * worked out once, coarsely (`coreMap`, in the worker); each picture then only looks up, pixel by pixel, which spot of the ball it shows, and
 * takes that spot's grain from the pack. What is molten flows: its grain moves on a pixel at a time. The inner core is apart from that: discs in discs, each
 * a picture that penDeep.ts turns.
 */
import { CENTRE, hash, LAYERS, LOOP, noise } from '../domain/penDeep';
import { frameAt, FX, type HeartPage } from './penDeepRock';

const OLIVINE = 11, MOLTEN = 14, GOLD = 15;
/** the ball is worked out in so many steps round, and every 4 pixels outwards */
const ROUND = 4096, OUT = 740, STEP = 4;
const RADII = LAYERS.map((l) => CENTRE - l.top);
const LEVELS = 16;
/** Above this depth there is only rock. (The mantle bends down at the picture's sides; what lies over it there is more of the mantle.) */
export const CORE_TOP = 3800;

export interface CoreMap { /** level (4 bits), variant (2), 64: molten */ spots: Uint8Array; /** the lower edge of layers 12..15 at each angle, as distances from the middle */ edges: Uint16Array; /** the inner core's, the widest first */ discs: Uint32Array[] }

const ring = (a: number, times: number, shift = 0) => Math.sin((a / ROUND) * times * 2 * Math.PI + shift);
const level = (v: number) => Math.max(0, Math.min(LEVELS - 1, Math.round(v * (LEVELS - 1))));

/** Everything about the ball that does not depend on where one looks from. */
export function coreMap(page: HeartPage): CoreMap {
  const spots = new Uint8Array(ROUND * OUT), edges = new Uint16Array(ROUND * 4);
  for (let a = 0; a < ROUND; a++) for (let n = 0; n < 4; n++) {
    const big = [9, 12, 16, 7][n];
    edges[n * ROUND + a] = Math.round(RADII[12 + n] + big * ring(a, [23, 17, 11, 9][n], n) + big * .5 * ring(a, [61, 43, 29, 24][n], n * 2) + 2 * ring(a, [211, 167, 131, 57][n]));
  }
  const X = LOOP / ROUND;
  for (let k = 0; k < OUT; k++) {
    const r = k * STEP + 2;
    for (let a = 0; a < ROUND; a++) {
      let n = 0;
      while (n < 4 && r < edges[n * ROUND + a]) n++;
      const x = a * X, y = r;
      let v: number, hot = false;
      if (n === 0) {   // the upper mantle: cool and dark on top, with melt on its way up
        v = .16 + .5 * noise(x, y, 512, 90, 201) + .3 * noise(x, y, 128, 34, 202) + (2816 - y) / 2600;
        const rise = Math.abs(noise(x, y, 512, 330, 203) - .5) + Math.abs(noise(x, y, 64, 26, 204) - .5) * .06;
        hot = rise < .017 && noise(x, y, 1024, 260, 205) > .36;
        if (hot || rise < .05) v += .2 * Math.max(0, 1 - rise / .05) + .06;
      } else if (n === 1) {   // the transition: squeezed into bands
        const band = noise(x, y + 14 * ring(a, 19) + 6 * ring(a, 53), 4096, 22, 211);
        v = .1 + .72 * band + .24 * noise(x, y, 256, 40, 212);
      } else if (n === 2) {   // the lower mantle: plumes of hot rock that climb from the core
        const sway = x + 180 * Math.sin(y / 74) + 90 * Math.sin(y / 31), plume = noise(sway, y, 1024, 520, 221) * .8 + noise(sway, y, 256, 90, 222) * .2, low = 1 - (y - 1280) / 640;
        v = .12 + .14 * low + .3 * noise(x, y, 256, 46, 223) + Math.max(0, plume - .45) * 2;
        hot = plume + low * .12 > .745;
      } else {   // the outer core (and on in to the middle, under the discs): liquid iron, in slow whirls
        const turn = x + 700 * Math.sin(y / 118) + 260 * Math.sin(y / 47 + a / ROUND * 14 * Math.PI);
        v = .16 + .78 * noise(turn, y + 26 * ring(a, 9), 2048, 62, 231) + .26 * noise(turn, y, 512, 24, 232) + (1280 - y) / 4200;
      }
      const s = noise(x, y, 256, 60, 206), variant = s < .42 ? 0 : s < .6 ? 1 : 2;
      spots[k * ROUND + a] = level(v) | variant << 4 | (hot ? 64 : 0);
    }
  }
  return { spots, edges, discs: DISCS.map((_, k) => innerDisc(page, k)) };
}

/** The inner core is a nest of discs, each three quarters as wide as the one it turns in, and each faster than that. */
export const DISCS = Array.from({ length: 10 }, (_, k) => Math.round(512 * .74 ** k));
/** how far disc `k` has turned after `t` seconds: the widest goes round in a minute, the least in under three seconds */
export const spun = (k: number, t: number) => t / 60 * 1.48 ** k * 2 * Math.PI;

/** One disc of the inner core: a wreath of crystals that grow outwards, on a square picture of its own (`2 * R` wide). */
export function innerDisc({ lit, w }: HeartPage, k: number): Uint32Array {
  const R = DISCS[k], next = DISCS[k + 1] ?? 0, size = R * 2, out = new Uint32Array(size * size), bytes = new Uint8ClampedArray(out.buffer), scale = Math.max(.12, R / 512);
  // two rings of them, the outer between the inner
  const seeds = [.94, .8].flatMap((far, q) => {
    const n = Math.max(9, Math.min(38, Math.round(2 * Math.PI * R * far / 15)));
    return Array.from({ length: n }, (_, i) => {
      const h = (m: number) => hash(i + q * 64, k, 241 + m), a = (i + .5 * q + (h(0) - .5) * .5) / n * 2 * Math.PI, d = R * (far + (h(1) - .5) * .06), lean = a + (h(2) - .5) * .7;
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, ax: Math.cos(lean), ay: Math.sin(lean), tone: h(3) };
    });
  });
  const [fx, fy] = frameAt(GOLD * 18 + k % 3), reach = 150 * scale + 12;
  const inner = next || 16, band = R - inner;
  const count = Math.max(3, Math.round(R / 24)), phase = hash(k, 3, 271);
  const arc = Math.PI * 2 * (inner + band * .5) / count;
  const radius = Math.min(14, band * .32);
  const inlay = [[78, 24, 31], [166, 60, 19], [255, 166, 41], [255, 233, 141], [255, 255, 232]];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = i - R + .5, y = j - R + .5, d = Math.hypot(x, y);
    if (d > R || d < next - 3) continue;   // (the next disc lies over the rest)
    let best = 1e9, second = 1e9, s = seeds[0];
    for (const q of seeds) {
      // (longer outwards than across: they are columns)
      const dx = x - q.x, dy = y - q.y;
      if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
      const m = Math.abs(-dx * q.ay + dy * q.ax) * 1.55 + Math.abs(dx * q.ax + dy * q.ay) * .72;
      if (m < best) { second = best; best = m; s = q; } else if (m < second) second = m;
    }
    const dx = x - s.x, dy = y - s.y, along = dx * s.ax + dy * s.ay, across = -dx * s.ay + dy * s.ax;
    const face = along > 26 * scale - Math.abs(across) * .8 ? (across < 0 ? .98 : .72) : across < -7 * scale ? .9 : across < 5 * scale ? .78 : .56;
    const p = ((fy + (Math.floor(along + 640) & 31)) * w + fx + (Math.floor(across + 640) & 31)) * 4, grain = (lit[p] + lit[p + 1]) / 2 / 196;
    let v = face * (.86 + .2 * s.tone) * (.8 + .2 * Math.min(1.15, grain));
    const seam = second - best;
    if (seam < 1.6) v *= .5; else if (seam < 3.4 && across < 0) v = 1.12;
    // Its rim is cut and catches the light; the disc that turns in it throws a shadow on it.
    if (d > R - 1.5) v = .4; else if (d > R - 3.5) v = 1.2; else if (d < next + 2 + 5 * scale) v *= .5;
    // Light from the heart: rings of it, that thin out.
    const near = Math.max(0, 1 - d / 330), glow = Math.floor(near * near * 6) / 6, at = (j * size + i) * 4;
    // Bake the inlay into each disc. The large diamond and its two smaller
    // satellites give the eye a single point to track through a revolution.
    const radial = d - inner - band * .5;
    let tint = -1;
    if (!next && d < 17) tint = d < 15 ? 0 : 3;
    else if (Math.abs(radial) < radius + 1) {
      const angle = (Math.atan2(y, x) / (2 * Math.PI) + 1 + phase) * count;
      const sector = Math.round(angle) % count, along = (angle - Math.round(angle)) * arc;
      const main = sector === 0, span = radius * (main ? 1 : .54);
      const cut = Math.abs(along) * .75 + Math.abs(radial);
      if (cut < span + 1) {
        tint = cut > span ? 0 : cut > span * .69 ? 3 : main ? (along < 0 ? 4 : 2) : 1;
      } else if (main && Math.abs(Math.abs(along) - radius * 2.25) + Math.abs(radial) < radius * .44) {
        tint = 4;
      } else if (band > 22 && Math.abs(radial) < 1 && Math.abs(along) < arc * .28) tint = 2;
    }
    if (tint >= 0) {
      bytes.set(inlay[tint], at);
      bytes[at + 3] = 255;
      continue;
    }
    if (k % 2 && d < R - 4) v *= .82;
    v = Math.floor(v * 12) / 12;
    bytes[at] = Math.min(255, 276 * v + 110 * glow); bytes[at + 1] = Math.min(255, 196 * v + 120 * glow); bytes[at + 2] = Math.min(255, 84 * v + 120 * glow); bytes[at + 3] = 255;
  }
  return out;
}

/** marks of a molten spot, over its place in the grain */
const LIQUID = 0x40000000, MOVES = 0x20000000;

export function createCore(page: HeartPage, map: CoreMap) {
  // The five rocks' grain, each in three kinds and sixteen strengths of light.
  const grain = new Uint32Array(5 * 3 * LEVELS * 1024), bytes = new Uint8ClampedArray(grain.buffer);
  for (let rock = 0; rock < 5; rock++) for (let v = 0; v < 3; v++) for (let l = 0; l < LEVELS; l++) {
    const [fx, fy] = frameAt((OLIVINE + rock) * 18 + v), k = .2 + l / (LEVELS - 1) * [1.05, 1.15, 1.25, 1.12, 1][rock], mean = [0, 0, 0];
    for (let q = 0; q < 1024; q++) for (let c = 0; c < 3; c++) mean[c] += page.lit[((fy + (q >> 5)) * page.w + fx + (q & 31)) * 4 + c] / 1024;
    // (the grain is soft down here, so that what is large shows: the currents, not the ripples)
    const soft = rock === 3 ? .36 : .5;
    for (let q = 0; q < 1024; q++) {
      const p = ((fy + (q >> 5)) * page.w + fx + (q & 31)) * 4, at = ((rock * 3 + v) * LEVELS + l) * 4096 + q * 4;
      for (let c = 0; c < 3; c++) bytes[at + c] = (page.lit[p + c] * soft + mean[c] * (1 - soft)) * k;
      bytes[at + 3] = 255;
    }
  }
  // The pack's molten current, six frames of it: it runs where the liquid core is brightest (0: none there).
  const current = new Uint32Array(6 * 1024), runs = new Uint8ClampedArray(current.buffer);
  for (let n = 0; n < 6; n++) for (let q = 0; q < 1024; q++) {
    const [fx, fy] = frameAt(FX.current + n), p = ((fy + (q >> 5)) * page.w + fx + (q & 31)) * 4;
    if (page.lit[p + 3] > 127) runs.set([page.lit[p], page.lit[p + 1], page.lit[p + 2], 255], (n * 1024 + q) * 4);
  }
  /** the colour of a molten spot at a step of the clock */
  const molten = (cell: number, step: number) => (cell & LIQUID && (cell >> 10 & 15) > 10 && current[step % 6 << 10 | cell & 1023]) || grain[flowed(cell, step)];
  /** how many of the pack's squares go round the ball, for every 128 pixels outwards */
  const tiles = Array.from({ length: 32 }, (_, k) => Math.max(8, Math.round((k * 128 + 64) * 2 * Math.PI / 32)) * 32);
  // Where each pixel right of and under the middle lies, a row at a time.
  const rows = new Map<number, { r: Uint16Array; a: Uint16Array }>();
  let wide = 0;
  const row = (dy: number, need: number) => {
    let at = rows.get(dy);
    if (!at) {
      at = { r: new Uint16Array(need), a: new Uint16Array(need) };
      for (let x = 0; x < need; x++) { at.r[x] = Math.round(Math.hypot(x, dy)); at.a[x] = Math.round(Math.atan2(x, dy) * 32768 / Math.PI); }
      if (rows.size > 1600) rows.delete(rows.keys().next().value!);
      rows.set(dy, at);
    }
    return at;
  };
  const { spots, edges } = map;
  /** Which of the grain a molten spot shows at a step of the clock: in the outer core it drifts along with the current (LIQUID), elsewhere it climbs. */
  const flowed = (cell: number, step: number) => cell & LIQUID ? cell & 0x1ffffc00 | cell + ((step >> 2) << 5) & 992 | cell + step & 31 : cell & 0x1ffffc1f | cell + (step << 5) & 992;
  return {
    /** Fills rows `y0` to `y1` of `out` (W wide) with the ball as seen with `centre` (along the valley) in the middle and depth `top` in row 0. `one`: only every so many pixels each way, close together in `out`, for a picture that is gone in a moment. `cells`: gets what `flow` needs to know of every spot. */
    paint(out: Uint32Array, W: number, centre: number, top: number, y0: number, y1: number, step: number, one = 1, cells?: Uint32Array) {
      const half = Math.ceil(W / 2) + 1, mid = Math.floor(W / 2), from = Math.ceil(Math.max(y0, CORE_TOP - top) / one) * one;
      if (half > wide) { rows.clear(); wide = half; }
      const turn = Math.round(centre / LOOP * 131072) & 65535;
      const across = Math.ceil(W / one);
      for (let y = from; y < y1; y += one) {
        const dy = top + y - CENTRE, { r: rr, a: aa } = row(Math.abs(dy), wide);
        let at = y / one * across;
        for (let x = 0; x < W; x += one, at++) {
          const dx = x - mid, ax = dx < 0 ? -dx : dx, r = rr[ax];
          let a = aa[ax];
          if (dy > 0) a = 32768 - a;
          if (dx < 0) a = -a;
          a = a + turn & 65535;
          const cell = a >> 4;
          const rock = r >= edges[cell] ? 0 : r >= edges[ROUND + cell] ? 1 : r >= edges[2 * ROUND + cell] ? 2 : 3;
          const u = a * tiles[r >> 7] >> 16 & 31, v = r + (u >> 3) & 31;
          // (the coarse map's squares are frayed, a pixel or two each way)
          const fray = (u * 7 ^ v * 5) & 3, spot = spots[Math.min(OUT - 1, r + fray >> 2) * ROUND + (a + fray * 5 >> 4 & 4095)], kind = spots[Math.min(OUT - 1, r >> 2) * ROUND + cell] >> 4 & 3;
          const from = (((spot & 64 ? MOLTEN - OLIVINE : rock) * 3 + kind) * LEVELS + (spot & 64 ? 13 : spot & 15) << 10) + ((31 - v) << 5) + u, wet = r < DISCS[0] - 3 ? 0 : rock === 3 ? from | LIQUID : spot & 64 ? from | MOVES : 0;
          out[at] = wet ? molten(wet, step) : grain[from];
          if (cells) cells[at] = wet;
        }
      }
    },
    /** Moves what is molten, from spot `i0` to `i1`, on to another step; says whether there was any. */
    flow(out: Uint32Array, cells: Uint32Array, step: number, i0: number, i1: number) {
      let any = false;
      for (let i = i0; i < i1; i++) if (cells[i]) { out[i] = molten(cells[i], step); any = true; }
      return any;
    },
  };
}
