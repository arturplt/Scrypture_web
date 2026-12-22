/**
 * Arthur's torch on the meadow by night, with depth. What stands further back than the flame is lit on the side the viewer sees; what stands nearer
 * is lit on its far side, so it stays dark; and everything in the light throws a shadow, on the ground and on what is behind it.
 *
 * It is worked out pixel by pixel in plain arrays, from cut-outs of what stands there (torchRelief.ts), and given as one small canvas, which NativePen
 * then lays over the night (`relight`): the picture gets some more of itself, so the colours the night took come back. (Putting it together out of
 * canvas drawing took several hundred draws a frame, and most of a slow phone's time.)
 *
 * It is laid on by copying, multiplying and adding, never by 'color-dodge', which would do it in one: Firefox cannot do that one on the graphics card,
 * and after a few frames of it draws the whole canvas without the card, which full screen is ten times slower.
 *
 * The ground is seen at a slant: a step down the picture is two along it, everywhere here.
 */
import type { Cut } from './torchRelief';

/** how far the light goes, in native pixels */
export const REACH = 112;
/** the canvas: this wide each way from the flame, and this far above and below the bearer's feet */
const ABOVE = 128, BELOW = REACH / 2 + 2, W = REACH * 2, H = ABOVE + BELOW;
const FIRE = [190, 148, 70] as const, STEPS = 7;
/** what is left of the light in a shadow */
const SHADE = .14;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v / 16 - .5) * .5);

/** the light at a distance, 0..1 */
export const fall = (r2: number) => { const k = 1 - r2 / (REACH * REACH); return k <= 0 ? 0 : k ** .95; };
const FALL = Float32Array.from({ length: (REACH * REACH >> 4) + 2 }, (_, i) => fall(i * 16));
/** where a shadow on the ground line `y` comes from: how much wider it is than what throws it (standing at `foot`), and how high on it the ray passes; null: no shadow falls there */
export function ray(y: number, foot: number, torch: number, high: number): { s: number; z: number } | null {
  if (Math.abs(foot - torch) < 1) return null;
  const s = (y - torch) / (foot - torch);
  return s <= 1 ? null : { s, z: high * (1 - 1 / s) };
}

/** the torch in the picture: its flame, the line its bearer stands on */
export interface Fire { x: number; y: number; foot: number }
/** something standing in the picture: its cut-out, where its top left corner is and the line it stands on; mirrored, or shrunk to `scale` */
export interface Standing { foot: number; cut: Cut; x: number; y: number; flip?: boolean; scale?: number; /** it only throws a shadow: it is drawn, and lit, elsewhere (Bóbr, the crate) */ only?: boolean }

/** whether something in this place could be in the light, or throw a shadow into it */
export const within = (fire: Fire, foot: number, x0: number, x1: number) => (foot - fire.foot) * 2 > -REACH && foot - fire.foot < BELOW && x1 > fire.x - REACH && x0 < fire.x + REACH;

/** Marks a cut-out's pixels in `to` (an array of the canvas's size) with `v`; with `gain`, writes there how it takes the light, from the side the torch is on. */
function blit(o: Standing, ox: number, oy: number, to: Uint8Array | Uint16Array, v: number, gain?: Uint8Array) {
  const { cut } = o, k = o.scale ?? 1, w = Math.round(cut.w * k), h = Math.round(cut.h * k), l = Math.round(o.x) - ox, t = Math.round(o.y) - oy, flip = !!o.flip;
  const a = flip ? cut.right : cut.left, b = flip ? cut.left : cut.right, x0 = Math.max(0, -l), xe = Math.min(w, W - l);
  for (let y = Math.max(0, -t), ye = Math.min(h, H - t); y < ye; y++) {
    const from = (k === 1 ? y : Math.min(cut.h - 1, Math.floor((y + .5) / k))) * cut.w, row = (y + t) * W + l;
    for (let x = x0; x < xe; x++) {
      const u = k === 1 ? x : Math.min(cut.w - 1, Math.floor((x + .5) / k)), j = from + (flip ? cut.w - 1 - u : u);
      if (!a[j]) continue;
      to[row + x] = v;
      if (gain) { const m = SIDE[x + l]; gain[row + x] = a[j] * m + b[j] * (1 - m); }
    }
  }
}
/** how far above a thing's lowest pixel its outline may be and still be taken to rest on the ground there (the rounded ends of a rock or a drift) */
const RIM = 4;
/** each cut-out's lowest pixel in every column (-1: none), and the lowest of all */
const feet = new WeakMap<Cut, { low: Int16Array; base: number }>();
function feetOf(cut: Cut) {
  let f = feet.get(cut);
  if (!f) {
    const low = new Int16Array(cut.w).fill(-1);
    let base = -1;
    for (let i = 0; i < cut.left.length; i++) if (cut.left[i]) { base = Math.floor(i / cut.w); low[i % cut.w] = base; }
    feet.set(cut, f = { low, base });
  }
  return f;
}
/** The line a thing's picture really ends on, which its shadow starts from: sprites have a few empty rows below them, or stand a little back in their row. One that hangs well above its line keeps that line. */
export function standsOn(o: Standing) {
  const { base } = feetOf(o.cut), end = Math.round(o.y) + Math.round((base + 1) * (o.scale ?? 1));
  return base < 0 || Math.abs(end - o.foot) > 12 ? o.foot : end;
}
/** Fills in, under a thing's outline, what is between it and the line its lowest pixel is on; only where `to` is still 0. */
function rim(o: Standing, ox: number, oy: number, to: Uint8Array | Uint16Array, v: number) {
  const { low, base } = feetOf(o.cut), k = o.scale ?? 1, w = Math.round(o.cut.w * k), l = Math.round(o.x) - ox, t = Math.round(o.y) - oy, end = Math.min(H, t + Math.round((base + 1) * k));
  for (let x = Math.max(0, -l), xe = Math.min(w, W - l); x < xe; x++) {
    const u = Math.min(o.cut.w - 1, Math.floor((x + .5) / k)), at = low[o.flip ? o.cut.w - 1 - u : u];
    if (at < 0 || base - at > RIM) continue;
    for (let y = Math.max(0, t + Math.floor((at + 1) * k)); y < end; y++) if (!to[y * W + x + l]) to[y * W + x + l] = v;
  }
}
/** how much a thing at this place across the canvas is lit from its left: left of the torch it is lit from its right */
const SIDE = Float32Array.from({ length: W }, (_, x) => Math.max(0, Math.min(1, (x - REACH) / 48 + .5)));

/** in `owner`: the ground right under something's edge */
const UNDER = 65535;
export interface Shadow { foot: number; mask: Uint8Array }
/** The light itself, one byte (0..STEPS) a pixel, into `out`. The ground runs from `top` to `bottom`; `phase`: where the picture's corner is in the world, so the dither stays with the ground. */
export function shine(fire: Fire, things: readonly Standing[], top: number, bottom: number, phase: readonly [number, number], out: Uint8Array, room = scratch()) {
  const { x: tx, y: ty, foot: t } = fire, high = t - ty, ox = tx - REACH, oy = t - ABOVE, { owner, gain, masks } = room;
  // what throws shadows, those standing nearly side by side as one
  const groups: Shadow[] = [], byLine = new Map<number, Shadow>();
  const line = things.map((o) => standsOn(o)), keyOf = (o: Standing, n: number) => Math.round((line[n] - t) / 5) * 2 + (o.foot > t ? 1 : 0);
  // (of those taken together, the shadow starts where the furthest back of them ends: the others hide the little that is too much)
  const starts = new Map<number, number>();
  /** level with the torch, or its picture ends on the other side of it: a shadow would start away from it, so it throws none */
  const level = (o: Standing, n: number) => o.foot > t ? line[n] - t < 3 : t - line[n] < 1;
  things.forEach((o, n) => { if (level(o, n)) return; const key = keyOf(o, n); starts.set(key, Math.min(starts.get(key) ?? Infinity, line[n])); });
  for (const [n, o] of things.entries()) {
    if (level(o, n)) continue;
    const key = keyOf(o, n);
    let s = byLine.get(key);
    if (!s) {
      const mask = masks[groups.length] ??= new Uint8Array(W * H);
      mask.fill(0);
      byLine.set(key, s = { foot: starts.get(key)!, mask });
      groups.push(s);
    }
    const up = oy - (s.foot - line[n]);
    blit(o, ox, up, s.mask, 1);
    rim(o, ox, up, s.mask, 1);
  }
  // what is seen where: 0 the ground, 1 something with its dark side to the viewer, else the thing's number + 2
  owner.fill(0);
  things.forEach((o, n) => {
    if (o.only) return;
    if (o.foot > t) blit(o, ox, oy, owner, 1); else blit(o, ox, oy, owner, n + 2, gain);
  });
  // (under the rounded ends of what is nearer than the torch the ground is dark as well: its shadow joins it all along)
  for (const o of things) if (o.foot > t) rim(o, ox, oy, owner, UNDER);
  // for each thing lit, the shadows that reach it: how much bigger they are there, and where a line of the picture comes from
  const reached = things.map((o) => o.only || o.foot > t ? [] : groups.filter((s) => s.foot > o.foot + 4 && s.foot < t - 1).map((s) => {
    const k = (o.foot - t) / (s.foot - t);
    return { mask: s.mask, k: 1 / k, add: (high - o.foot + oy) / k + s.foot - high - oy };
  }));
  const pool = (high * .6) ** 2, lines: { mask: Uint8Array; k: number; row: number }[] = [];
  for (let y = 0, i = 0; y < H; y++) {
    const py = y + oy, ground = py >= top && py < bottom, by = ((py + phase[1]) & 3) * 4, gy = ((py - t) * 2) ** 2 + pool, wy = (py - ty) ** 2;
    lines.length = 0;
    if (ground) for (const s of groups) {
      const r = ray(py + .5, s.foot, t, high);   // (the middle of the row: the first one below the thing is in its shadow already)
      if (!r) continue;
      const row = Math.round(s.foot - r.z) - 1 - oy;
      if (row >= 0 && row < H) lines.push({ mask: s.mask, k: 1 / r.s, row: row * W });
    }
    for (let x = 0; x < W; x++, i++) {
      const who = owner[i], dx = x - REACH;
      let v = 0;
      if (who === 0 || who === UNDER) {
        if (!ground) { out[i] = 0; continue; }
        const r2 = dx * dx + gy;
        if (r2 < REACH * REACH) {
          v = FALL[r2 >> 4] * 1.25;
          if (who === UNDER) v *= SHADE;
          else for (const l of lines) if (l.mask[l.row + ((REACH + dx * l.k) | 0)]) { v *= SHADE; break; }
        }
      } else if (who > 1) {
        const back = (t - things[who - 2].foot) * 2, r2 = dx * dx + wy + back * back;
        if (r2 < REACH * REACH) {
          v = 1.3 * FALL[r2 >> 4] * (.72 + .28 * back / (Math.sqrt(r2) || 1)) * gain[i] / 255;
          for (const s of reached[who - 2]) {
            const row = Math.round(y * s.k + s.add);
            if (row >= 0 && row < H && s.mask[row * W + ((REACH + dx * s.k) | 0)]) { v *= SHADE; break; }
          }
        }
      }
      out[i] = v <= 0 ? 0 : Math.max(0, Math.min(STEPS, v * (STEPS + .6) + BAYER[by + ((x + ox + phase[0]) & 3)]));
    }
  }
}
/** the arrays it works in, kept from one time to the next */
export const scratch = () => ({ owner: new Uint16Array(W * H), gain: new Uint8Array(W * H), masks: [] as Uint8Array[] });
export const SIZE = [W, H] as const;

/** The light as pixels, ready for a canvas of `SIZE`. (Runs in the worker, or on the page where there is none.) */
export function createTorchPixels() {
  const room = scratch(), steps = new Uint8Array(W * H);
  // how much more of itself a pixel gets, a third at a time (it can be nearly three times)
  const more = (v: number, s: number) => { const k = v * s / STEPS / 255; return Math.round(255 * Math.min(1, k / (1 - k) / 3)); };
  const TONE = Uint32Array.from({ length: STEPS + 1 }, (_, s) => (0xff000000 | more(FIRE[2], s) << 16 | more(FIRE[1], s) << 8 | more(FIRE[0], s)) >>> 0);
  return ({ fire, top, bottom, phase }: Pick<TorchJob, 'fire' | 'top' | 'bottom' | 'phase'>, things: readonly Standing[], px: Uint32Array) => {
    shine(fire, things, top, bottom, phase, steps, room);
    for (let i = 0; i < px.length; i++) px[i] = TONE[steps[i]];
  };
}

/** what the page sends the worker: the scene, with each cut-out named by a number; `cuts` are the ones it has not seen, `forget`: drop all the earlier ones */
export interface TorchJob {
  fire: Fire; top: number; bottom: number; phase: readonly [number, number];
  things: (Omit<Standing, 'cut'> & { cut: number })[]; cuts: [number, Cut][]; forget: boolean; /** a buffer to answer in */ px: Uint32Array;
}
/** the light as it was last worked out, where in the picture it goes, and where the view was then */
export interface Glow { canvas: HTMLCanvasElement; x: number; y: number; left: number; floor: number }

/** The torch's light, worked out in a worker (torch.worker.ts) a frame or so behind the picture. */
export function createTorchScene() {
  const canvas = document.createElement('canvas');
  let g: CanvasRenderingContext2D | null = null, img: ImageData | null = null, spare: Uint32Array | null = null, own: ReturnType<typeof createTorchPixels> | null = null;
  let glow: Glow | null = null, asked: Omit<Glow, 'canvas'> | null = null, wanted = true, worker: Worker | null = null, ids = new WeakMap<Cut, number>(), known = 0;
  const show = (px: Uint32Array | null, at: Omit<Glow, 'canvas'>) => {
    if (!g) { canvas.width = W; canvas.height = H; g = canvas.getContext('2d')!; }
    img ??= g.createImageData(W, H);
    if (px) new Uint32Array(img.data.buffer).set(px);
    g.putImageData(img, 0, 0);
    glow = { canvas, ...at };
  };
  const quit = () => { worker?.terminate(); worker = null; asked = null; };
  if (typeof Worker !== 'undefined') {
    try {
      worker = new Worker(new URL('./torch.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<Uint32Array>) => { spare = e.data; if (asked && wanted) show(spare, asked); asked = null; };
      worker.onerror = quit;
    } catch { worker = null; }
  }
  return {
    get glow() { return glow; },
    /** it is still working on the last one */ get busy() { return !!asked; },
    light(fire: Fire, things: readonly Standing[], top: number, bottom: number, left: number, floor: number) {
      const at = { x: fire.x - REACH, y: fire.foot - ABOVE, left, floor }, scene = { fire, top, bottom, phase: [left, -floor] as const };
      wanted = true;
      if (!worker) {
        img ??= (g ??= (canvas.width = W, canvas.height = H, canvas.getContext('2d')!)).createImageData(W, H);
        (own ??= createTorchPixels())(scene, things, new Uint32Array(img.data.buffer));
        return show(null, at);
      }
      if (asked) return;
      const cuts: [number, Cut][] = [], forget = known > 1500;
      if (forget) { ids = new WeakMap(); known = 0; }
      const px = spare ?? new Uint32Array(W * H), named = things.map((o) => {
        let id = ids.get(o.cut);
        if (id === undefined) { ids.set(o.cut, id = ++known); cuts.push([id, o.cut]); }
        return { ...o, cut: id };
      });
      asked = at;
      spare = null;
      worker.postMessage({ ...scene, things: named, cuts, forget, px } satisfies TorchJob, [px.buffer as ArrayBuffer]);
    },
    /** the torch is out */ out() { glow = null; wanted = false; },
    stop: quit,
  };
}

/** Lays a light (from `createTorchScene`) on the picture at x, y; `power` 0..1. */
export function createRelight() {
  const part = document.createElement('canvas');
  let p: CanvasRenderingContext2D | null = null;
  return (g: CanvasRenderingContext2D, light: HTMLCanvasElement, x: number, y: number, power: number) => {
    if (!p) { part.width = W; part.height = H; p = part.getContext('2d')!; p.imageSmoothingEnabled = false; }
    p.globalCompositeOperation = 'source-over';
    p.clearRect(0, 0, W, H);
    p.drawImage(g.canvas, -x, -y);
    p.globalCompositeOperation = 'multiply';
    p.drawImage(light, 0, 0);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = power;
    for (let i = 0; i < 3; i++) g.drawImage(part, x, y);
    g.restore();
  };
}
