/**
 * Arthur's torch on the meadow by night, with depth. What stands further back than the flame is lit on the side the viewer sees; what stands nearer
 * is lit on its far side, so it stays dark; and everything in the light throws a shadow, on the ground and on what is behind it.
 *
 * All of it is put together on a small canvas of its own by drawing alone (no pixel is read back in a frame), which NativePen then lays over the
 * night with 'color-dodge': black or nothing leaves the picture as it is, brighter brings back the colours the night took.
 *
 * The ground is seen at a slant: a step down the picture is two along it, everywhere here.
 */
import type { Cover } from './penView';

/** how far the light goes, in native pixels */
export const REACH = 112;
/** the canvas: this wide each way from the flame, and this far above and below the bearer's feet */
const ABOVE = 128, BELOW = REACH / 2 + 2, W = REACH * 2, H = ABOVE + BELOW;
const FIRE = [190, 148, 70] as const, STEPS = 7;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** the light at a distance, 0..1 */
export const fall = (r2: number) => { const k = 1 - r2 / (REACH * REACH); return k <= 0 ? 0 : k ** .95; };
/** where a shadow on the ground line `y` comes from: how much wider it is than what throws it (standing at `foot`), and how high on it the ray passes; null: no shadow falls there */
export function ray(y: number, foot: number, torch: number, high: number): { s: number; z: number } | null {
  if (Math.abs(foot - torch) < 1) return null;
  const s = (y - torch) / (foot - torch);
  return s <= 1 ? null : { s, z: high * (1 - 1 / s) };
}

const sheet = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const made = new Map<string, HTMLCanvasElement>();
/** a picture of light in flat, dithered steps: `at` gives how bright it is at a point */
function light(key: string, w: number, h: number, at: (x: number, y: number) => number): HTMLCanvasElement {
  let c = made.get(key);
  if (c) return c;
  c = sheet(w, h);
  const g = c.getContext('2d')!, d = g.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const s = Math.max(0, Math.min(STEPS, Math.floor(at(x, y) * (STEPS + .6) + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - .5) * .5))) / STEPS;
    for (let k = 0; k < 3; k++) d.data[i + k] = FIRE[k] * s;
    d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  made.set(key, c);
  return c;
}
/** the light on the ground round his feet, from a flame so high */
const pool = (high: number) => light('g' + high, W, BELOW * 2, (x, y) => fall((x - REACH) ** 2 + ((y - BELOW) * 2) ** 2 + (high * .6) ** 2) * 1.25);
/** the light on an upright thing so far behind the flame (middle of the picture: straight behind it) */
const wall = (back: number) => light('w' + back, W, W, (x, y) => {
  const r2 = (x - REACH) ** 2 + (y - REACH) ** 2 + back * back;
  return 1.3 * fall(r2) * (.72 + .28 * back / (Math.sqrt(r2) || 1));
});
let ramp: HTMLCanvasElement | null = null;
/** from the torch's left (nothing) to its right (all), dithered: how much of the relief lit from the left shows over the other */
function sides(): HTMLCanvasElement {
  if (ramp) return ramp;
  ramp = sheet(W, H);
  const g = ramp.getContext('2d')!;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x - REACH) / 48 + .5 > (BAYER[(y & 3) * 4 + (x & 3)] + .5) / 16) g.fillRect(x, y, 1, 1);
  return ramp;
}

/** the torch in the picture: its flame, the line its bearer stands on */
export interface Fire { x: number; y: number; foot: number }

export function createTorchScene() {
  const out = sheet(W, H), one = sheet(W, H), two = sheet(W, H), g = out.getContext('2d')!, a = one.getContext('2d')!, b = two.getContext('2d')!;
  /** `c` with the picture's own coordinates, wiped */
  const start = (c: CanvasRenderingContext2D, ox: number, oy: number) => { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, W, H); c.translate(-ox, -oy); };
  /** `cover`: what stands on the ground, in paint order; `casts`: who throws a shadow but is drawn elsewhere (Bóbr, the crate); the ground runs from `top` to `bottom`. Gives the light and where it goes. */
  return (fire: Fire, cover: readonly Cover[], casts: readonly Cover[], top: number, bottom: number): { canvas: HTMLCanvasElement; x: number; y: number } => {
    const { x: tx, y: ty, foot: t } = fire, high = t - ty, ox = tx - REACH, oy = t - ABOVE;
    const near = (c: Cover) => (c.foot - t) * 2 > -REACH && c.foot - t < BELOW && (!c.span || (c.span[1] > ox && c.span[0] < ox + W));
    const lit = cover.filter(near), all = [...lit, ...casts.filter(near)];
    start(g, ox, oy);
    g.save();
    g.beginPath(); g.rect(ox, top, W, bottom - top); g.clip();
    g.drawImage(pool(Math.round(high / 8) * 8), ox, t - BELOW);
    // shadows on the ground, a line at a time
    g.globalCompositeOperation = 'destination-out';
    g.globalAlpha = .86;
    const last = Math.min(bottom, t + BELOW), first = Math.max(top, t - BELOW);
    // (what stands nearly side by side throws its shadow as one: the lines are what costs)
    const groups = new Map<number, Cover[]>();
    for (const c of all) {
      if (Math.abs(c.foot - t) < 1) continue;
      const key = Math.round((c.foot - t) / 5) * 2 + (c.foot > t ? 1 : 0), had = groups.get(key);
      if (had) had.push(c); else groups.set(key, [c]);
    }
    for (const them of groups.values()) {
      const foot = them[0].foot, down = foot > t;
      start(a, ox, oy);
      for (const c of them) {
        a.save();
        a.translate(0, foot - c.foot);
        c.draw(a);
        a.restore();
      }
      const edge = down ? Math.max(first, Math.floor(foot) + 1) : Math.min(last, Math.ceil(foot));
      for (let k = 0, tall = 1; ; k += tall) {
        tall = k < 8 ? 1 : 2;
        const y = down ? edge + k : edge - k - tall, r = ray(y, foot, t, high);
        if (down ? y >= last : y < first) break;
        if (!r) continue;
        const from = Math.round(foot - r.z) - 1 - oy, half = REACH / r.s;
        if (from >= 0 && from < H) g.drawImage(one, REACH - half, from, half * 2, 1, ox, y, W, tall);
      }
    }
    g.restore();
    // then what stands there, from the back: each hides the light behind it, and shows its own
    for (const c of lit) {
      g.globalCompositeOperation = 'destination-out';
      g.globalAlpha = 1;
      c.draw(g);
      if (c.foot > t) continue;   // (its lit side is turned away from the viewer)
      const back = (t - c.foot) * 2, glow = wall(Math.round(back / 8) * 8);
      start(a, ox, oy);
      if (c.relief) {
        c.relief(a, 1);   // (left of the torch: lit from the right)
        start(b, ox, oy);
        c.relief(b, -1);
        b.globalCompositeOperation = 'destination-in';
        b.drawImage(sides(), ox, oy);
        a.drawImage(two, ox, oy);
        a.globalCompositeOperation = 'multiply';
        a.drawImage(glow, ox, ty - REACH);
        a.globalCompositeOperation = 'destination-in';
        c.draw(a);
      } else {
        c.draw(a);
        a.globalCompositeOperation = 'source-in';
        a.drawImage(glow, ox, ty - REACH);
      }
      // the shadows of what stands between it and the flame
      a.globalCompositeOperation = 'destination-out';
      a.globalAlpha = .86;
      for (const o of all) {
        if (o.foot <= c.foot + 2 || o.foot >= t - 1) continue;
        const s = (c.foot - t) / (o.foot - t);
        a.setTransform(s, 0, 0, s, tx * (1 - s) - ox, c.foot - high - s * (o.foot - high) - oy);
        a.imageSmoothingEnabled = false;
        o.draw(a);
      }
      g.globalCompositeOperation = 'source-over';
      g.drawImage(one, ox, oy);
    }
    return { canvas: out, x: ox, y: oy };
  };
}
