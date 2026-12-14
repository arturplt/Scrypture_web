/** The day and the night: a clock that runs with the run, the light of the sun or the moon, and the pack cars shaded from their normal maps. */
import { DT } from './tuning';

/** Seconds of a run for one hour of the day, and the hour a run begins at. */
export const HOUR_SECONDS = 10, START_HOUR = 8;
export type Rgb = readonly [number, number, number];
export interface Sky {
  hour: number;
  /** 1 in full day, 0 in the night, with dusk and dawn between */
  sun: number;
  /** the sun's height (-1..1) and the moon's, as a share of their arcs: x runs from the left (rising) to the right (setting) */
  sunArc: number;
  /** the direction towards the light, x right and y up on the screen, z towards us (not unit) */
  light: Rgb;
  /** the colour and strength of the sun or moon, of the sky's glow on shaded sides, of the lamps (0 by day) */
  key: Rgb; ambient: Rgb; lamps: number;
  /** what is laid over the picture: a dark blue by night and an orange at dusk, each [r, g, b, alpha] */
  dark: readonly [number, number, number, number]; warm: readonly [number, number, number, number];
}
const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** (`window.mlHour` = n starts every run at that hour, to look at the night.) */
export const hourAt = (ticks: number) => (((globalThis as { mlHour?: number }).mlHour ?? START_HOUR) + ticks * DT / HOUR_SECONDS) % 24;

export function skyAt(ticks: number): Sky {
  const hour = hourAt(ticks), psi = (hour - 6) / 12 * Math.PI, s = Math.sin(psi);
  const sun = smooth(-0.1, 0.3, s), warm = 1 - smooth(0.08, 0.5, Math.abs(s));
  const up = s >= 0 ? 1 : -1;   // the moon rides the same arc half a day later
  const lx = -Math.cos(psi) * up, ly = Math.max(0.14, Math.abs(s));
  const key = mix(mix([0.4, 0.5, 0.9], [1, 0.96, 0.88], sun), [1, 0.55, 0.25], warm * sun).map(c => c * (0.3 + 0.5 * sun)) as unknown as Rgb;
  const ambient = mix([0.18, 0.22, 0.4], mix([0.6, 0.62, 0.68], [0.62, 0.5, 0.46], warm), sun);
  return {
    hour, sun, sunArc: psi, light: [lx, ly, 0.55], key, ambient, lamps: clamp((0.7 - sun) / 0.5),
    dark: [8, 12, 42, 0.64 * (1 - sun)], warm: [255, 110, 40, 0.16 * warm * sun],
  };
}

/** A car's colour map and normal map, read into numbers once, and the pictures shaded from them. */
export interface LitMap { w: number; h: number; albedo: Uint8ClampedArray; normal: Float32Array; shaded: Map<string, HTMLCanvasElement>; last?: HTMLCanvasElement }
export function buildLit(albedo: HTMLImageElement, normal: HTMLImageElement): LitMap | null {
  const w = albedo.naturalWidth, h = albedo.naturalHeight;
  if (!w || normal.naturalWidth !== w || normal.naturalHeight !== h) return null;
  const read = (img: HTMLImageElement) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0); return x.getImageData(0, 0, w, h).data; };
  const a = new Uint8ClampedArray(read(albedo)), n = read(normal), out = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    let x = n[i * 4] / 127.5 - 1, y = n[i * 4 + 1] / 127.5 - 1, z = n[i * 4 + 2] / 127.5 - 1;
    const len = Math.hypot(x, y, z) || 1;
    x /= len; y /= len; z /= len;
    out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z;
  }
  return { w, h, albedo: a, normal: out, shaded: new Map() };
}

/** The same from a rectangle of a big atlas whose colour and normal pictures are already read. */
export function buildLitRegion(albedo: ImageData, normal: ImageData, x0: number, y0: number, w: number, h: number): LitMap {
  const a = new Uint8ClampedArray(w * h * 4), out = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = ((y0 + y) * albedo.width + x0 + x) * 4, i = y * w + x;
    a[i * 4] = albedo.data[s]; a[i * 4 + 1] = albedo.data[s + 1]; a[i * 4 + 2] = albedo.data[s + 2]; a[i * 4 + 3] = albedo.data[s + 3];
    let nx = normal.data[s] / 127.5 - 1, ny = normal.data[s + 1] / 127.5 - 1, nz = normal.data[s + 2] / 127.5 - 1;
    const len = Math.hypot(nx, ny, nz) || 1;
    out[i * 3] = nx / len; out[i * 3 + 1] = ny / len; out[i * 3 + 2] = nz / len;
  }
  return { w, h, albedo: a, normal: out, shaded: new Map() };
}

/** The light for something drawn before the night is laid over the world (`own` false: a steady strength, the overlay darkens it) or after (the real light). */
export function shadeFor(s: Sky, own: boolean): Shade {
  if (own) return { light: s.light, key: s.key, ambient: s.ambient };
  const kmax = Math.max(...s.key) || 1, amean = (s.ambient[0] + s.ambient[1] + s.ambient[2]) / 3;
  return { light: s.light, key: s.key.map(c => c / kmax * 0.7) as unknown as Rgb, ambient: s.ambient.map(c => c / amean * 0.62) as unknown as Rgb };
}

export interface Shade {
  /** the direction to the light in the picture's own frame (x right, y up), with its z */
  light: Rgb; key: Rgb; ambient: Rgb;
  /** a lamp on the car: where (picture pixels, y down) and how bright */
  lamp?: { x: number; y: number; k: number };
}
const q = (x: number, step: number) => Math.round(x / step) * step;
/** The picture lit this way. Light and colours are rounded, so a car turning slowly reuses what it has. */
/** Called at the start of each picture: whether it belongs to the running game (`live`, so shading may be spread over frames) or to a still view (the editor, which shades everything at once). */
export function beginLighting(live: boolean) { shadeBudget.n = live ? 2 : Infinity; }
/** Pictures a frame may still make from scratch; past it, scenery shows its last version a moment longer so the clock never stalls a frame. */
export const shadeBudget = { n: 2 };
export function shade(m: LitMap, s: Shade, slow = false): HTMLCanvasElement {
  const theta = q(Math.atan2(s.light[1], s.light[0]), slow ? Math.PI / 9 : Math.PI / 18), r = q(Math.hypot(s.light[0], s.light[1]), slow ? 0.1 : 0.05);
  const lx = Math.cos(theta) * r, ly = Math.sin(theta) * r, lz = s.light[2], len = Math.hypot(lx, ly, lz);
  const step = slow ? 0.08 : 0.04, key = s.key.map(c => q(c, step)), amb = s.ambient.map(c => q(c, step)), lampK = s.lamp ? q(s.lamp.k, 0.2) : 0;
  const id = [theta.toFixed(2), r, key.join(), amb.join(), lampK, lampK && s.lamp ? `${Math.round(s.lamp.x)},${Math.round(s.lamp.y)}` : ''].join('|');
  const hit = m.shaded.get(id);
  if (hit) { m.last = hit; return hit; }
  if (slow && m.last) { if (shadeBudget.n <= 0) return m.last; shadeBudget.n--; }
  const L = [lx / len, ly / len, lz / len], H0 = [L[0], L[1], L[2] + 1], hl = Math.hypot(H0[0], H0[1], H0[2]), H = [H0[0] / hl, H0[1] / hl, H0[2] / hl];
  const c = document.createElement('canvas'); c.width = m.w; c.height = m.h;
  const ctx = c.getContext('2d')!, img = ctx.createImageData(m.w, m.h), o = img.data;
  const strength = (key[0] + key[1] + key[2]) / 3;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const i = y * m.w + x, a = m.albedo[i * 4 + 3];
    if (!a) continue;
    const nx = m.normal[i * 3], ny = m.normal[i * 3 + 1], nz = m.normal[i * 3 + 2];
    const diff = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]), spec = Math.pow(Math.max(0, nx * H[0] + ny * H[1] + nz * H[2]), 24) * 0.22 * strength;
    let lr = 0, lg = 0, lb = 0;
    if (lampK && s.lamp) {
      const dx = s.lamp.x - x, dy = -(s.lamp.y - y), dz = 14, d2 = dx * dx + dy * dy + dz * dz, ndl = Math.max(0, (nx * dx + ny * dy + nz * dz) / Math.sqrt(d2)), f = lampK * ndl * 1.5 / (1 + d2 / 576);
      lr = f; lg = f * 0.93; lb = f * 0.7;
    }
    o[i * 4] = m.albedo[i * 4] * (amb[0] + key[0] * diff + lr) + 255 * spec * key[0];
    o[i * 4 + 1] = m.albedo[i * 4 + 1] * (amb[1] + key[1] * diff + lg) + 255 * spec * key[1];
    o[i * 4 + 2] = m.albedo[i * 4 + 2] * (amb[2] + key[2] * diff + lb) + 255 * spec * key[2];
    o[i * 4 + 3] = a;
  }
  ctx.putImageData(img, 0, 0);
  if (m.shaded.size >= (slow ? 3 : 64)) m.shaded.delete(m.shaded.keys().next().value!);
  m.shaded.set(id, c); m.last = c;
  return c;
}

/** A picture that has no normal map (the wheels, the Maluch) darkened by the light of the hour: multiplied by one colour. */
// All instances of a sprite share the same clock. Repaint one surface as dusk changes
// instead of allocating (and retaining) several full-width landscapes per layer.
const tints = new WeakMap<object, { id: number; canvas: HTMLCanvasElement }>();
export function tint<T extends HTMLImageElement | HTMLCanvasElement>(img: T, rgb: Rgb): T | HTMLCanvasElement {
  const f = rgb.map(c => clamp(q(c, 0.04), 0, 1)) as unknown as Rgb;
  if (f[0] > 0.97 && f[1] > 0.97 && f[2] > 0.97) return img;
  const r = Math.round(f[0] * 255), g = Math.round(f[1] * 255), b = Math.round(f[2] * 255), id = (r << 16) | (g << 8) | b;
  const last = tints.get(img);
  if (last?.id === id) return last.canvas;
  const canvas = last?.canvas ?? document.createElement('canvas');
  if (!last) {
    canvas.width = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
    canvas.height = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
  }
  const c = canvas.getContext('2d')!;
  c.globalCompositeOperation = 'copy'; c.drawImage(img, 0, 0);
  c.globalCompositeOperation = 'multiply'; c.fillStyle = `rgb(${r},${g},${b})`; c.fillRect(0, 0, canvas.width, canvas.height);
  c.globalCompositeOperation = 'destination-in'; c.drawImage(img, 0, 0);
  tints.set(img, { id, canvas });
  return canvas;
}
/** How much of the light reaches a flat picture: the sky's glow plus the key light face on. */
export const flatTint = (s: Sky): Rgb => [0, 1, 2].map(i => clamp(s.ambient[i] + s.key[i] * s.light[2] * 0.9 + 0.25 * (1 - s.sun) * 0)) as unknown as Rgb;
