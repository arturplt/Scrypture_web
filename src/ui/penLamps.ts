/**
 * Lantern and torch light for Bóbr's houses, and torches in the caves. The scene is drawn at its own colours; this makes one picture to lay over it: dark
 * where no lamp reaches, a warm tint close to a flame, in eight flat steps (their borders dithered), at the Pen's own pixel grid.
 *
 * A room is worked out in three directions: `x` across the picture, `z` up from the floor, `d` out from the back wall towards the viewer.
 * The wall is the plane d = 0, the floor z = 0, and each piece of furniture a flat cut-out standing at the depth of its foot. A pixel is
 * in shadow when the line from it to the flame passes through one of those cut-outs, so the shadows have the furniture's own outlines.
 * It is all worked out once for a room and kept until something in it changes; the flames' flicker is three such pictures taken in turn.
 */
import type { Chunk, Point } from '../domain/penWorld';
import { facing, lightIndoors, type Relief } from './actorLight';

type Brush = CanvasRenderingContext2D;
/** a sprite: where it is on its page, and its foot */
export interface Sprite { img: CanvasImageSource; rect: readonly [number, number, number, number]; pivot: readonly [number, number] }
/** a thing in a room: its entry, and its foot from the middle of the floor line */
export type Piece = readonly [id: string, dx: number, dy: number];

/** where an entry's flame is, from its foot; how far it reaches; how bright it is (1: a torch); `cool`: blue light. `hang`: how far out from the wall it hangs */
interface Source { dx: number; dy: number; reach: number; power: number; cool?: boolean; hang?: number }
const src = (dx: number, dy: number, reach: number, power: number, more: Partial<Source> = {}): Source => ({ dx, dy, reach, power, ...more });
const SOURCES: Record<string, Source> = {
  'w-HOM-186': src(0, -24, 230, 1, { hang: 34 }), 'w-HOM-185': src(0, -19, 170, .85), 'lp1-HOM-184': src(0, -14, 160, .8), 'w-HOM-187': src(0, -22, 140, .7),
  'w-HOM-188': src(4, -42, 200, 1, { hang: 14 }), 'w-HOM-189': src(0, -42, 190, .95),
  'w-HOM-181': src(0, -38, 100, .55), 'w-HOM-182': src(0, -51, 110, .55), 'w-HOM-183': src(-8, -49, 110, .55, { hang: 12 }), 'w-HOM-161': src(0, -38, 120, .6),
  'w-HOM-163': src(0, -18, 130, .75), 'w-HOM-190': src(0, -16, 130, .75), 'w-HOM-191': src(0, -18, 140, .8), 'w-HOM-192': src(0, -26, 110, .6), 'w-HOM-164': src(0, -22, 90, .5), 'w-HOM-114': src(-2, -28, 100, .6), 'w-HOM-193': src(0, -14, 110, .6),
  'w-HOM-195': src(0, -28, 110, .5, { cool: true }), 'w-HOM-196': src(0, -34, 120, .55, { cool: true }),
};
/** the light an entry gives, if any. Lanterns, torches and flames from the other shelves are known by their name. */
export function sourceOf(id: string, name = '', height = 40): Source | undefined {
  return SOURCES[id] ?? (/lantern|torch|candle|brazier|lamp\b|campfire|flame/i.test(name) && !/extinguish|fungus|flood/i.test(name)
    ? src(0, -Math.round(height * .6), 140, .75, { cool: /blue|green|violet|magic/i.test(name) }) : undefined);
}

export interface Lamp { x: number; z: number; d: number; reach: number; power: number; cool: boolean }
/** a cut-out that throws a shadow: `x` its left edge, `top` the height of its top row */
export interface Blocker { x: number; top: number; d: number; w: number; h: number; mask: Uint8Array }

/** screen pixels on the floor to depth: the floor is seen from a low angle */
export const DEPTH = 1.6;
export const FLICKER = 3;
/** how bright each lamp is in each of the flicker's pictures (they are out of step with one another) */
export const flare = (lamp: number, frame: number) => [1, .9, 1.07][(lamp * 2 + frame) % FLICKER];

const falloff = (r2: number, reach: number) => { const k = 1 - r2 / (reach * reach); return k <= 0 ? 0 : k * k; };
/** is the point in one of the cut-outs' shadow from the lamp? */
export function shaded(l: Lamp, x: number, z: number, d: number, blockers: readonly Blocker[]) {
  for (const b of blockers) {
    const t = (b.d - l.d) / (d - l.d);
    if (!(t > .02 && t < .98) || Math.abs(d - b.d) < 1.5) continue;
    const u = Math.round(l.x + (x - l.x) * t - b.x), v = Math.round(b.top - (l.z + (z - l.z) * t));
    if (u >= 0 && v >= 0 && u < b.w && v < b.h && b.mask[v * b.w + u]) return true;
  }
  return false;
}

// Eight steps from unlit to beside the flame. The middle one leaves the picture as it is.
type Tint = readonly [number, number, number, number];
const WARM: readonly Tint[] = [[9, 7, 30, 178], [13, 9, 34, 146], [19, 11, 34, 112], [26, 14, 28, 76], [34, 18, 16, 38], [0, 0, 0, 0], [255, 164, 72, 30], [255, 190, 98, 62]];
const COOL: readonly Tint[] = [WARM[0], [10, 14, 42, 146], [12, 20, 48, 112], [14, 28, 54, 76], [18, 38, 60, 38], [0, 0, 0, 0], [96, 210, 235, 26], [130, 226, 240, 56]];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const step = (light: number, x: number, y: number) => Math.max(0, Math.min(7, Math.floor(light * 8 + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - .5) * .3)));
/** several lamps together: each adds less, so a well-lit room keeps its shapes */
const gather = (v: number) => v / (1 + v * .45);
const css = ([r, g, b, a]: Tint) => `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`;
const WARM_CSS = WARM.map(css);

function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function write(c: HTMLCanvasElement, w: number, h: number, light: Float32Array, cool: Float32Array | null, base: number, warm = WARM, only?: (i: number) => boolean) {
  const g = c.getContext('2d')!, out = g.createImageData(w, h), p = out.data;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (only && !only(i)) continue;
    const blue = cool ? cool[i] : 0, n = step(base + gather(light[i] + blue), x, y), t = (blue > light[i] ? COOL : warm)[n], j = i * 4;
    p[j] = t[0]; p[j + 1] = t[1]; p[j + 2] = t[2]; p[j + 3] = t[3];
  }
  g.putImageData(out, 0, 0);
}

/** A room as the light sees it, in the picture's own pixels. */
export interface RoomScene {
  w: number; h: number; floor: number;
  /** the light there is without any lamp, 0..1 */ base: number; /** how much the lamps count for (less beside daylight) */ gain: number;
  pieces: readonly Piece[];
  /** the walls, floor and ceiling drawn from their normal maps */ shell: (g: Brush, sprite: (id: string) => Sprite | null) => void;
  /** goes up when anything above but the size and the base changes */ key: string;
}
/** the lamps of the room on show, for whoever walks about in it (ui/arthurLayer.ts) */
export interface RoomLight {
  /** light somebody's picture `r` (`n` wide) into `to`: its foot (ox, oy) is over the point (x, y) of the floor, `up` above it */ dress(r: Relief, n: number, to: Uint32Array, ox: number, oy: number, x: number, y: number, up: number): void;
  /** the torch somebody carries (null: none): where its flame is in the picture, `y` its feet's line, `out` how far nearer than they are */ carry(torch: { x: number; high: number; y: number; out: number; power: number } | null): void;
  /** throw somebody's shadow: their picture `c`, whose foot (ox, oy) stands at (x, y). `bearer`: it is he who has the torch, which throws no shadow of him */ cast(g: Brush, c: HTMLCanvasElement, ox: number, oy: number, x: number, y: number, bearer?: boolean): void;
}
export interface LampArt { albedo(id: string): Sprite | null; normal(id: string): Sprite | null; name(id: string): string }

const FLAT = new Set(['w-HOM-069', 'w-HOM-070', 'w-HOM-151', 'w-HOM-193']);   // (a rug or a pool throws no shadow)

/** how far a carried torch lights a room */
const CARRIED = 124;
/** what a room's pixels are like: which way they face, how high and how far out they are; and the light its own lamps give them */
interface Field { id: number; w: number; h: number; floor: number; N: Uint8ClampedArray; Z: Float32Array; D: Float32Array; blockers: readonly Blocker[]; sum: Float32Array[]; blue: Float32Array[] | null }
let fields = 0;
/** how much of a lamp's light a pixel at (x, z, d) takes. `N` at `j` is the normal map, which says which way it faces; the floor's lies on its back. */
function reachOf(l: Lamp, x: number, z: number, d: number, N: Uint8ClampedArray, j: number, ground: boolean, near: readonly Blocker[]) {
  const vx = l.x - x, vz = l.z - z, vd = l.d - d, fall = falloff(vx * vx + vz * vz + vd * vd, l.reach);
  if (fall < .02) return 0;
  const a = N[j] / 127.5 - 1, b = N[j + 1] / 127.5 - 1, c = N[j + 2] / 127.5 - 1;
  const v = fall * (ground ? facing(a, c, -b, vx, vz, vd) : facing(a, b, c, vx, vz, vd));
  return shaded(l, x, z, d, near) ? v * .12 : v;
}

export function createRoomLight(art: LampArt) {
  const masks = new Map<string, { w: number; h: number; alpha: Uint8Array }>(), flames = new Map<string, HTMLCanvasElement>(), shapes = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
  let lamps: Lamp[] = [], shown: { id: string; x: number; y: number }[] = [], frames: HTMLCanvasElement[] = [], made = '', madeAt = -1e9, complete = false, job: Generator<void, boolean> | null = null, scene: RoomScene | null = null, now = 0;

  /** the torch being carried about, and what is kept of the room to light by it as it moves */
  let carried: Lamp | null = null, field: Field | null = null, mix: HTMLCanvasElement | null = null, mixed = '', mixedAt = -1e9;

  /** The room's picture for this moment with the torch's light added: only the part it reaches is worked out again. */
  const withTorch = (c: HTMLCanvasElement, s: RoomScene, f: number) => {
    const l = carried, q = field;
    if (!l || !q || q.w !== c.width || q.h !== c.height) { mixed = ''; return c; }
    const key = [l.x, l.z, l.d, l.power, f, q.id].join();
    if (mix && mixed && (key === mixed || (now - mixedAt < 45 && now >= mixedAt))) return mix;
    if (!mix || mix.width !== q.w || mix.height !== q.h) mix = canvas(q.w, q.h);
    mixed = key; mixedAt = now;
    const g = mix.getContext('2d')!, { w, h, N, Z, D, floor } = q, sy = floor - l.z, near = q.blockers.filter((b) => Math.abs(b.x + b.w / 2 - l.x) < l.reach + b.w);
    const x0 = Math.max(0, l.x - l.reach), x1 = Math.min(w, l.x + l.reach), y0 = Math.max(0, sy - l.reach), y1 = Math.min(h, sy + l.reach);
    g.clearRect(0, 0, w, h);
    g.drawImage(c, 0, 0);
    if (x1 <= x0 || y1 <= y0) return mix;
    const out = g.createImageData(x1 - x0, y1 - y0), p = out.data, warm = q.sum[f], cool = q.blue?.[f];
    // (what it adds is worked out for every second pixel each way: it is done again at each of his steps, and a phone has to keep up)
    const span = x1 - x0, row = new Float32Array((span + 1) >> 1);
    for (let y = y0, j = 0; y < y1; y++) for (let x = x0; x < x1; x++, j += 4) {
      const i = y * w + x, k = (x - x0) >> 1;
      if (!((y - y0) & 1) && !((x - x0) & 1)) row[k] = reachOf(l, x, Z[i], D[i], N, i * 4, y >= floor && Z[i] === 0, near) * l.power;
      const blue = cool ? cool[i] : 0, v = warm[i] + row[k];
      const t = (blue > v ? COOL : WARM)[step(s.base + gather(v + blue), x, y)];
      p[j] = t[0]; p[j + 1] = t[1]; p[j + 2] = t[2]; p[j + 3] = t[3];
    }
    g.putImageData(out, x0, y0);
    return mix;
  };

  const pixels = (s: Sprite) => {
    const [x, y, w, h] = s.rect, c = canvas(w, h), g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(s.img, x, y, w, h, 0, 0, w, h);
    return { c, g, data: g.getImageData(0, 0, w, h) };
  };
  const maskOf = (id: string, s: Sprite) => {
    let m = masks.get(id);
    if (!m) {
      const { data } = pixels(s);
      m = { w: data.width, h: data.height, alpha: new Uint8Array(data.width * data.height) };
      for (let i = 0; i < m.alpha.length; i++) m.alpha[i] = data.data[i * 4 + 3] > 127 ? 1 : 0;
      masks.set(id, m);
    }
    return m;
  };
  /** the burning part of a lamp's sprite: drawn again over the dark */
  const flameOf = (id: string, s: Sprite) => {
    let c = flames.get(id);
    if (!c) {
      const p = pixels(s), d = p.data.data, cool = SOURCES[id]?.cool;
      for (let i = 0; i < d.length; i += 4) if (!(cool ? d[i + 2] > 170 : d[i] > 205 && d[i] - d[i + 2] > 60)) d[i + 3] = 0;
      p.g.putImageData(p.data, 0, 0);
      flames.set(id, c = p.c);
    }
    return c;
  };

  /** Works the room out a piece at a time (a lamp, or one of the flicker's pictures), so that no single frame waits for all of it. True at the end if every sprite was in. */
  function* build(s: RoomScene): Generator<void, boolean> {
    const { w, h, floor } = s, size = w * h, mid = Math.floor(w / 2);
    const relief = canvas(w, h), rg = relief.getContext('2d', { willReadFrequently: true })!;
    rg.imageSmoothingEnabled = false;
    rg.fillStyle = '#8080ff';
    rg.fillRect(0, 0, w, h);
    let whole = true;
    s.shell(rg, (id) => { const n = art.normal(id); if (!n || !art.albedo(id)) whole = false; return n; });
    // Where each pixel of the picture is in the room.
    const Z = new Float32Array(size), D = new Float32Array(size), blockers: Blocker[] = [];
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (y < floor) Z[i] = floor - y; else D[i] = (y - floor) * DEPTH;
    const found: Lamp[] = [], seen: typeof shown = [];
    for (const [id, dx, dy] of s.pieces) {
      const a = art.albedo(id), n = art.normal(id);
      if (!a) { whole = false; continue; }
      const m = maskOf(id, a), x0 = mid + dx - a.pivot[0], y0 = floor + dy - a.pivot[1], foot = floor + dy, hung = dy < -30, d = hung ? 2 : Math.max(2, dy * DEPTH);
      if (n) rg.drawImage(n.img, n.rect[0], n.rect[1], m.w, m.h, x0, y0, m.w, m.h); else whole = false;
      const flat = FLAT.has(id);
      if (!flat) for (let v = 0; v < m.h; v++) {
        const y = y0 + v;
        if (y < 0 || y >= h) continue;
        for (let u = Math.max(0, -x0); u < m.w && x0 + u < w; u++) if (m.alpha[v * m.w + u]) { const i = y * w + x0 + u; D[i] = d; Z[i] = (hung ? floor : foot) - y; }
      }
      const light = sourceOf(id, art.name(id), m.h);
      if (light) {
        found.push({ x: mid + dx + light.dx, z: (hung ? -dy : 0) - light.dy, d: d + (light.hang ?? 3), reach: light.reach, power: light.power, cool: !!light.cool });
        seen.push({ id, x: x0, y: y0 });
      } else if (!hung && !flat) blockers.push({ x: x0, top: foot - y0, d, w: m.w, h: m.h, mask: m.alpha });
    }
    const N = rg.getImageData(0, 0, w, h).data;
    const sum = Array.from({ length: FLICKER }, () => new Float32Array(size)), blue = found.some((l) => l.cool) ? sum.map(() => new Float32Array(size)) : null;
    lamps = found; shown = seen;
    for (const [k, l] of found.entries()) {
      yield;
      const to = l.cool ? blue! : sum, sy = floor - l.z, near = blockers.filter((b) => Math.abs(b.x + b.w / 2 - l.x) < l.reach + b.w);
      for (let y = Math.max(0, Math.floor(sy - l.reach)); y < Math.min(h, sy + l.reach); y++) for (let x = Math.max(0, l.x - l.reach); x < Math.min(w, l.x + l.reach); x++) {
        const i = y * w + x, v = reachOf(l, x, Z[i], D[i], N, i * 4, y >= floor && Z[i] === 0, near) * l.power * (l.cool ? s.gain ** 3 : s.gain);
        if (v) for (let f = 0; f < FLICKER; f++) to[f][i] += v * flare(k, f);
      }
    }
    const next: HTMLCanvasElement[] = [];
    for (const [f, light] of sum.entries()) { yield; const c = canvas(w, h); write(c, w, h, light, blue && blue[f], s.base); next.push(c); }
    frames = next;
    field = { id: ++fields, w, h, floor, N, Z, D, blockers, sum, blue };
    return whole;
  }

  const light: RoomLight = {
    carry(t) {
      const d = t && scene ? (t.y - scene.floor) * DEPTH + t.out : 0;
      carried = t && scene && t.power > .02 ? { x: Math.round(t.x), z: Math.round(t.high), d: Math.max(3, d), reach: CARRIED, power: Math.round(t.power * 24) / 24, cool: false } : null;
    },
    dress(r, n, to, ox, oy, x, y, up) {
      if (!scene) { to.set(r.colour); return; }
      const { base, gain, floor } = scene, d = (y - floor) * DEPTH, f = frame(), dx = x - ox, high = oy + up;
      // (the room's own lamps are far enough off to come from one side for the whole of somebody; the torch is not)
      const from = lamps.map((l, k) => ({ x: l.x - x, y: l.z - 22, z: l.d - d, cool: l.cool, v: falloff((l.x - x) ** 2 + (l.z - 22) ** 2 + (l.d - d) ** 2, l.reach) * l.power * (l.cool ? gain ** 3 : gain) * flare(k, f) })).filter((l) => l.v > .02);
      const t = carried;
      lightIndoors(r, n, to, (nx, ny, nz, px, py, pz) => {
        let warm = 0, cool = 0;
        for (const l of from) { const v = l.v * facing(nx, ny, nz, l.x, l.y, l.z); if (l.cool) cool += v; else warm += v; }
        if (t) { const u = t.x - px - dx, v = t.z - high + py, w = t.d - d - pz; warm += falloff(u * u + v * v + w * w, t.reach) * t.power * facing(nx, ny, nz, u, v, w); }
        return (cool > warm ? COOL : WARM)[Math.max(1, Math.min(7, Math.floor((base + gather(warm + cool)) * 8)))];   // (never quite as dark as an empty corner: they are who one is looking at)
      });
    },
    cast(g, c, ox, oy, x, y, bearer) {
      if (!scene) return;
      let shape = shapes.get(c);
      if (!shape) {
        shape = canvas(c.width, c.height);
        const s = shape.getContext('2d')!;
        s.drawImage(c, 0, 0);
        s.globalCompositeOperation = 'source-atop';
        s.fillStyle = '#0a0718';
        s.fillRect(0, 0, c.width, c.height);
        shapes.set(c, shape);
      }
      const { floor, w, h } = scene, d = (y - floor) * DEPTH;
      const strongest = (carried && !bearer ? [...lamps, carried] : lamps).map((l) => ({ l, v: falloff((l.x - x) ** 2 + (l.z - 20) ** 2 + (l.d - d) ** 2, l.reach) * l.power })).filter((o) => o.v > .1).sort((a, b) => b.v - a.v).slice(0, 2);
      for (const { l, v } of strongest) {
        const pull = Math.min(.03, l.z > 48 ? 1 / (l.z - 40) : .03), clamp = (n: number, m: number) => Math.max(-m, Math.min(m, n));
        const ax = clamp((x - l.x) * pull, 1.3), way = (d - l.d) / DEPTH * pull, ay = way < 0 ? Math.min(-.15, clamp(way, .8)) : Math.max(.15, clamp(way, .8));
        g.save();
        g.imageSmoothingEnabled = false;
        g.globalAlpha = .2 + .1 * Math.round(Math.min(1, v * 1.5) * 3);
        g.save();
        g.beginPath(); g.rect(0, floor, w, h - floor); g.clip();
        g.setTransform(1, 0, -ax, -ay, x, y);
        g.drawImage(shape, -ox, -oy);
        g.restore();
        if (l.d > d + 4) {   // (the lamp is nearer to the viewer: the shadow climbs the back wall)
          const m = Math.min(2, l.d / (l.d - d));
          g.beginPath(); g.rect(0, 0, w, floor); g.clip();
          g.setTransform(m, 0, 0, m, Math.round(l.x + (x - l.x) * m), Math.round(floor + l.z * (m - 1)));
          g.drawImage(shape, -ox, -oy);
        }
        g.restore();
      }
    },
  };
  let still = false;
  const flamesOver = (g: Brush) => { for (const l of shown) { const a = art.albedo(l.id); if (a) g.drawImage(flameOf(l.id, a), l.x, l.y); } };
  const frame = () => still ? 0 : [0, 0, 1, 0, 2, 0, 0, 2, 1, 0, 2, 2, 0, 1][Math.floor(now / 170) % 14];
  return {
    light,
    /** the whole of it at once, without flicker: for a still picture */
    finish(g: Brush, s: RoomScene) {
      scene = s; still = true;
      const work = build(s);
      while (!work.next().done);
      g.drawImage(frames[0], 0, 0);
      flamesOver(g);
    },
    /** lay the light over the room just drawn on `g`. `time` in ms; `calm`: no flicker */
    paint(g: Brush, s: RoomScene, time: number, calm: boolean) {
      now = time; still = calm;
      const key = [s.key, s.w, s.h, Math.round(s.base * 24)].join('|'), room = s.key.split('|')[0];
      // Rebuilt at once for another room; while pictures come in or furniture is dragged, a few times a second.
      const other = !scene || room !== scene.key.split('|')[0] || s.w !== scene.w || s.h !== scene.h;
      if (other || (!job && (key !== made || !complete) && time - madeAt > 160)) {
        if (other) { frames = []; field = null; carried = null; }
        scene = s; made = key; madeAt = time;
        job = build(s);
      }
      if (job) { const r = job.next(); if (r.done) { complete = r.value; job = null; } }
      const c = frames[frame()];
      if (c) g.drawImage(withTorch(c, s, frame()), 0, 0);
      else { g.fillStyle = WARM_CSS[Math.max(0, Math.min(5, Math.floor(s.base * 8)))]; g.fillRect(0, 0, s.w, s.h); }   // (the lamps are not up yet)
      flamesOver(g);
    },
  };
}

// ---- Underground ----

/** a small torch in the wall of a cave: (x, y) is the flame, `foot` the sprite's bottom */
export interface CaveLamp extends Point { foot: number; reach: number }
export const CAVE_TORCH = 'w-HOM-188';

/** The torches along a chunk's cave. The burrows above it are the animals' own and have no lamps. Pure in the chunk. */
export function caveLamps(c: Chunk): CaveLamp[] {
  if (c.marine) return [];
  const out: CaveLamp[] = [];
  c.cave.forEach((p, i) => {
    if (i < 2 || i > c.cave.length - 3 || (i + (c.seed >>> 3)) % 2) return;
    const reach = Math.min(66, p.x + 6, 262 - p.x);   // (light is worked out a chunk at a time, so it ends before the chunk does)
    if (reach > 28 && out.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 46)) out.push({ x: p.x + 1, y: p.y - 4, foot: p.y + 6, reach });
  });
  return out;
}

// In the earth the light is painted on the walls behind the animals, and the dark over them.
const NONE: Tint = [0, 0, 0, 0];
const GLOW: readonly Tint[] = [NONE, [96, 44, 34, 52], [118, 54, 34, 82], [146, 70, 36, 104], [176, 92, 42, 120], [208, 120, 54, 132], [236, 154, 74, 142], [255, 190, 104, 152]];
const DARK: readonly Tint[] = [[9, 7, 30, 120], [9, 7, 30, 96], [13, 9, 34, 64], [19, 11, 34, 30], NONE, NONE, NONE, NONE];
const RAYS = 512, INTO = 6;
/** how far the lamp's light gets in each direction before the earth stops it (it shows on the first few pixels of the wall) */
export function sight(open: Uint8Array, w: number, h: number, x: number, y: number, reach: number) {
  const far = new Float32Array(RAYS);
  for (let k = 0; k < RAYS; k++) {
    const a = k * Math.PI * 2 / RAYS, cx = Math.cos(a), cy = Math.sin(a);
    let r = 1;
    for (; r < reach; r++) { const px = Math.round(x + cx * r), py = Math.round(y + cy * r); if (px >= 0 && py >= 0 && px < w && py < h && !open[py * w + px]) break; }
    far[k] = r + INTO;
  }
  return far;
}

/** the light on a chunk's soil (two pictures, for the flicker) and the dark for its unlit passages. `open`: which of its pixels are dug out */
export function caveLight(open: Uint8Array, w: number, h: number, lamps: readonly CaveLamp[]): { glow: HTMLCanvasElement[]; dark: HTMLCanvasElement } {
  const sum = [new Float32Array(w * h), new Float32Array(w * h)];
  lamps.forEach((l, n) => {
    const far = sight(open, w, h, l.x, l.y, l.reach);
    for (let y = Math.max(0, l.y - l.reach); y < Math.min(h, l.y + l.reach); y++) for (let x = Math.max(0, l.x - l.reach); x < Math.min(w, l.x + l.reach); x++) {
      const dx = x - l.x, dy = y - l.y, r = Math.hypot(dx, dy);
      if (r > far[(Math.round(Math.atan2(dy, dx) * RAYS / (Math.PI * 2)) + RAYS) % RAYS]) continue;
      const v = falloff(r * r, l.reach) * .85;
      for (let f = 0; f < 2; f++) sum[f][y * w + x] += v * (f === n % 2 ? 1 : .9);
    }
  });
  const glow = sum.map((light) => { const c = canvas(w, h); write(c, w, h, light, null, 0, GLOW, (i) => light[i] > .06); return c; });
  // The dark sets in below the burrows, which stay as they are.
  const dim = sum[0].map((v, i) => v * 1.6 + Math.max(0, .5 - Math.max(0, Math.floor(i / w) - 225) / 90)), dark = canvas(w, h);
  write(dark, w, h, dim, null, 0, DARK, (i) => !!open[i]);
  return { glow, dark };
}
