/** Time of day and sprite-space lighting for the cars and rally stage. */
import { DT } from './tuning';

/** Seconds of a run for one hour of the day, and the hour a run begins at. */
export const HOUR_SECONDS = 10, START_HOUR = 5;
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
  return skyForHour(hourAt(ticks));
}

function skyForHour(hour: number): Sky {
  const psi = (hour - 6) / 12 * Math.PI, s = Math.sin(psi);
  const sun = smooth(-0.1, 0.3, s), warm = 1 - smooth(0.08, 0.5, Math.abs(s));
  const up = 2 * smooth(-0.12, 0.12, s) - 1;   // fade between opposite light directions at the horizon
  // Keep the projected length at the horizon. Collapsing it to zero would
  // light the car head-on for one instant and flash across the glass.
  const lx = -Math.cos(psi) * up, ly = Math.max(0.14, Math.sqrt(1 - lx * lx));
  const key = mix(mix([0.4, 0.5, 0.9], [1, 0.96, 0.88], sun), [1, 0.55, 0.25], warm * sun).map(c => c * (0.3 + 0.5 * sun)) as unknown as Rgb;
  const ambient = mix([0.25, 0.29, 0.44], mix([0.6, 0.62, 0.68], [0.62, 0.5, 0.46], warm), sun);
  return {
    hour, sun, sunArc: psi, light: [lx, ly, 0.55], key, ambient, lamps: clamp((0.7 - sun) / 0.5),
    dark: [8, 12, 42, 0.64 * (1 - sun)], warm: [255, 110, 40, 0.16 * warm * sun],
  };
}

// Sample the whole scenery light together. Otherwise each colour channel
// crossing a quantisation boundary triggers another set of repaints.
let scenerySky: Sky | undefined;
const sceneryShades: Shade[] = [];

/** The light for something drawn before the night overlay (steady strength),
 * or after it (the car, foreground plants and banners get the real light). */
export function shadeFor(sky: Sky, own: boolean, flip = 1): Shade {
  const hour = Math.round(sky.hour * 16) / 16;
  if (scenerySky?.hour !== hour) {
    scenerySky = skyForHour(hour);
    sceneryShades.length = 0;
  }
  const slot = (own ? 2 : 0) + (flip < 0 ? 1 : 0);
  const cached = sceneryShades[slot];
  if (cached) return cached;
  const s = scenerySky;
  const light: Rgb = flip < 0 ? [-s.light[0], s.light[1], s.light[2]] : s.light;
  const kmax = Math.max(...s.key) || 1, amean = (s.ambient[0] + s.ambient[1] + s.ambient[2]) / 3;
  const key = own ? s.key : s.key.map(c => c / kmax * 0.7) as unknown as Rgb;
  const ambient = own ? s.ambient : s.ambient.map(c => c / amean * 0.62) as unknown as Rgb;
  return sceneryShades[slot] = { light, key, ambient };
}

export interface Shade {
  /** Direction in sprite space, X right, Y up, Z towards us. */
  light: Rgb; key: Rgb; ambient: Rgb;
  /** Positions in sprite pixels, Y down. */
  lamp?: PointLight;
  bulb?: PointLight; ghost?: boolean;
}
type PointLight = { x: number; y: number; k: number };
const q = (x: number, step: number) => Math.round(x / step) * step;

// Per-run counters are differences between snapshots. Never read canvas pixels
// to collect timings and never send measurements off the device.
export const lightingStats = { reads: 0, bases: 0, reflections: 0, scenery: 0, pixels: 0, gpu: 0 };
export type Detail = 0 | 1 | 2;
let frameNumber = 0, pixelsLeft = Infinity, timeLeft = Infinity, spent = false;
export function beginLighting(live: boolean, detail: Detail = 2) {
  frameNumber++;
  spent = false;
  pixelsLeft = live ? [10000, 18000, 32000][detail] : Infinity;
  timeLeft = live ? [0.65, 1.1, 2][detail] : Infinity;
}

// Keep room for visible road tiles, signs and fuel. A large or repeatedly
// deferred sprite may go over budget once, when it gets a fresh frame.
function available(area: number, priority: boolean, waiting: number) {
  if (pixelsLeft === Infinity) return true;
  if (!spent && waiting >= 5) return true;
  return timeLeft > 0 && area <= pixelsLeft - (priority ? 0 : 6500);
}

/** Albedo, normal and (height, depth, roughness) are stacked vertically. */
export class MaterialSheet {
  private maps = new Map<string, LitMap>();
  private firstFrame?: number;
  private deferred = new Map<string, number>();
  constructor(readonly image: HTMLImageElement, readonly frames: Record<string, number[]>) {}

  shaded(id: string, s: Shade, scenery = false): HTMLCanvasElement | null {
    const frame = this.frames[id], img = this.image;
    if (!frame || !img.complete || !img.naturalWidth) return null;
    let m = this.maps.get(id);
    if (!m) {
      const [x, y, w, h] = frame, layer = img.naturalHeight / 3;
      if (!Number.isInteger(layer) || x + w > img.naturalWidth || y + h > layer) return null;
      const priority = /^(asphalt|gravel|timber|fuel|sign|warning|finish_stripe|road)/.test(id);
      if (scenery && pixelsLeft !== Infinity) {
        this.firstFrame ??= frameNumber;
        const age = frameNumber - this.firstFrame;
        const since = this.deferred.get(id) ?? frameNumber;
        if ((age < 6 && w * h > 2048 * age * age) || !available(w * h, priority, frameNumber - since)) {
          this.deferred.set(id, since);
          return null;
        }
      }
      const start = performance.now();
      const c = document.createElement('canvas');
      c.width = w; c.height = h * 3;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      for (let k = 0; k < 3; k++) ctx.drawImage(img, x, y + layer * k, w, h, 0, k * h, w, h);
      m = buildLit(ctx.getImageData(0, 0, w, h * 3));
      lightingStats.reads++;
      m.priority = priority;
      if (scenery) timeLeft -= performance.now() - start;
      this.deferred.delete(id);
      this.maps.set(id, m);
    }
    return shade(m, s, scenery);
  }
}

interface Surface { canvas: HTMLCanvasElement; image: ImageData; uploaded: boolean }
interface LitMap {
  w: number; h: number; albedo: Uint8ClampedArray;
  normal: Float32Array; surface: Float32Array; gloss: Float32Array;
  shaded: Map<string, Surface>; last?: HTMLCanvasElement;
  priority?: boolean; waiting?: number; lastShade?: Shade;
  // Separate output per vehicle. A ghost may share the base, never its reflection.
  reflections?: Map<number, { id: string; out: Surface }>;
}

function allocate(m: LitMap, shared?: ImageData): Surface {
  const canvas = document.createElement('canvas');
  canvas.width = m.w; canvas.height = m.h;
  const image = shared ?? canvas.getContext('2d')!.createImageData(m.w, m.h);
  return { canvas, image, uploaded: false };
}
function upload(out: Surface) {
  if (!out.uploaded) {
    out.canvas.getContext('2d')!.putImageData(out.image, 0, 0);
    lightingStats.pixels += out.canvas.width * out.canvas.height;
    out.uploaded = true;
  }
  return out.canvas;
}

export function buildLit({ data, width: w, height }: ImageData): LitMap {
  const h = height / 3, size = w * h, plane = size * 4;
  const albedo = data.slice(0, plane), normal = new Float32Array(size * 3);
  const surface = new Float32Array(size), gloss = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const p = i * 4, n = p + plane, t = n + plane;
    if (!data[p + 3]) { surface[i] = -Infinity; continue; }
    const x = data[n] - 127.5, y = data[n + 1] - 127.5, z = data[n + 2] - 127.5;
    const inv = 1 / Math.sqrt(x * x + y * y + z * z);
    normal[i * 3] = x * inv; normal[i * 3 + 1] = y * inv; normal[i * 3 + 2] = z * inv;
    // Depth is in native pixels. Exaggerate fine relief for readable seams at
    // this scale. Normals already include the local slopes in the source packs.
    surface[i] = data[t + 1] - 128 + (data[t] - 128) / 32;
    gloss[i] = 1 - data[t + 2] / 255;
  }
  return { w, h, albedo, normal, surface, gloss, shaded: new Map() };
}

function shine(nh: number, gloss: number) {
  const a = nh * nh, b = a * a, c = b * b;
  // Interpolate between broad matte and narrow polished highlights.
  const tight = c * c * c * c * c * c;
  return c + (tight - c) * gloss;
}

/** Short directional contact shadow. Stay inside the sprite, never sample
 * another atlas entry or turn a wheel cutout into a shadow caster. */
function visibility(m: LitMap, x: number, y: number, dx: number, dy: number, rise: number, z: number) {
  const u = x + dx, v = y + dy;
  if (u < 0 || u >= m.w || v < 0 || v >= m.h) return 1;
  let hit = m.surface[v * m.w + u] - z - rise;
  const a = u + 2 * dx, b = v + 2 * dy;
  if (a >= 0 && a < m.w && b >= 0 && b < m.h) hit = Math.max(hit, m.surface[b * m.w + a] - z - 3 * rise);
  return 1 - 0.68 * clamp((hit - 0.35) * 0.55);
}

export function shade(m: LitMap, s: Shade, scenery = false): HTMLCanvasElement {
  // shadeFor shares four immutable variants. A deferred sprite keeps
  // its old shade reference until the budget allows a successful paint.
  if (scenery && m.lastShade === s && m.last) return m.last;
  const step = scenery ? 0.08 : 0.04;
  const theta = q(Math.atan2(s.light[1], s.light[0]), scenery ? Math.PI / 12 : Math.PI / 36);
  const r = q(Math.hypot(s.light[0], s.light[1]), scenery ? 0.25 : 0.05), z = s.light[2];
  const key = s.key.map(c => q(c, step)), amb = s.ambient.map(c => q(c, step));
  const lamp = s.lamp && { ...s.lamp, k: q(s.lamp.k, 0.1) };
  const id = [theta, r, z, ...key, ...amb, lamp?.k, lamp?.x, lamp?.y].join();
  let base = m.shaded.get(id);
  if (!base) {
    const area = m.w * m.h;
    if (scenery && m.last) {
      m.waiting ??= frameNumber;
      if (!available(area, !!m.priority, frameNumber - m.waiting)) return m.last;
    }
    const start = scenery ? performance.now() : 0;
    if (m.shaded.size >= (scenery ? 2 : 6)) {
      const oldest = m.shaded.keys().next().value!;
      base = m.shaded.get(oldest)!;
      m.shaded.delete(oldest);
    } else {
      // Scenery is uploaded immediately. Only cars need to keep each CPU
      // image for their reflection pass.
      const shared = scenery ? m.shaded.values().next().value?.image : undefined;
      base = allocate(m, shared);
    }
    paint(m, base.image.data, theta, r, z, key, amb, lamp);
    base.uploaded = false;
    m.shaded.set(id, base);
    if (scenery) {
      spent = true;
      pixelsLeft -= area;
      lightingStats.scenery++;
      upload(base);
      timeLeft -= performance.now() - start;
    } else lightingStats.bases++;
  }
  m.waiting = undefined;
  m.lastShade = scenery && sceneryShades.includes(s) ? s : undefined;
  if (!s.bulb || s.bulb.k < 0.05) return m.last = upload(base);

  const bx = q(s.bulb.x, 12), by = q(s.bulb.y, 12), power = q(s.bulb.k, 0.1);
  const reflection = [id, bx, by, power].join(), slot = s.ghost ? 1 : 0;
  m.reflections ??= new Map();
  let cached = m.reflections.get(slot);
  if (!cached) {
    cached = { id: '', out: allocate(m) };
    m.reflections.set(slot, cached);
  }
  if (cached.id !== reflection) {
    reflect(m, base.image.data, cached.out.image.data, bx, by, power);
    cached.id = reflection;
    cached.out.uploaded = false;
    lightingStats.reflections++;
  }
  return upload(cached.out);
}

// Only the moving light changes between these frames. Keep the base in CPU
// memory until it is shown on its own, avoiding a second canvas upload.
function reflect(m: LitMap, base: Uint8ClampedArray, o: Uint8ClampedArray, bx: number, by: number, k: number) {
  const { w, h, albedo, normal, surface, gloss } = m;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, p = i * 4;
    if (!albedo[p + 3]) continue;
    const u = bx - x, v = y - by, d = 80 - surface[i], d2 = u * u + v * v + d * d;
    const nz = normal[i * 3 + 2], inv = 1 / Math.sqrt(d2);
    const ndl = (normal[i * 3] * u + normal[i * 3 + 1] * v + nz * d) * inv;
    const power = k * 1.1 / (1 + d2 / 30000);
    const warm = power * (0.1 + Math.max(0, ndl));
    const glint = power * gloss[i] * 135 * shine(Math.max(0, (ndl + nz) / Math.sqrt(2 + 2 * d * inv)), gloss[i]);
    o[p] = base[p] + albedo[p] * warm + glint;
    o[p + 1] = base[p + 1] + albedo[p + 1] * warm * 0.79 + glint * 0.85;
    o[p + 2] = base[p + 2] + albedo[p + 2] * warm * 0.47 + glint * 0.58;
    o[p + 3] = albedo[p + 3];
  }
}

function paint(m: LitMap, o: Uint8ClampedArray, theta: number, r: number, z: number,
  key: number[], amb: number[], lamp?: PointLight) {
  const len = Math.hypot(r, z), lx = Math.cos(theta) * r / len, ly = Math.sin(theta) * r / len, lz = z / len;
  const half = 1 / Math.sqrt(2 + 2 * lz);
  const dx = Math.round(Math.cos(theta)), dy = -Math.round(Math.sin(theta)), rise = z * Math.hypot(dx, dy) / (r || 0.001);
  const { w, h, albedo, normal, surface, gloss } = m;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, p = i * 4;
    if (!albedo[p + 3]) continue;
    const nx = normal[i * 3], ny = normal[i * 3 + 1], nz = normal[i * 3 + 2];
    const dot = nx * lx + ny * ly + nz * lz;
    const vis = visibility(m, x, y, dx, dy, rise, surface[i]);
    const diff = Math.max(0, dot) * vis;
    const spec = shine(Math.max(0, (dot + nz) * half), gloss[i]) * gloss[i] * 135 * vis;
    let warm = 0;
    if (lamp) {
      const u = lamp.x - x, v = y - lamp.y, d2 = u * u + v * v + 144;
      warm += lamp.k * Math.max(0, nx * u + ny * v + nz * 12) / Math.sqrt(d2) * 1.4 / (1 + d2 / 180);
    }
    o[p] = albedo[p] * (amb[0] + key[0] * diff + warm) + spec * key[0];
    o[p + 1] = albedo[p + 1] * (amb[1] + key[1] * diff + warm * 0.79) + spec * key[1];
    o[p + 2] = albedo[p + 2] * (amb[2] + key[2] * diff + warm * 0.47) + spec * key[2];
    o[p + 3] = albedo[p + 3];
  }
}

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
export const flatTint = (s: Sky): Rgb => [0, 1, 2].map(i => clamp(s.ambient[i] + s.key[i] * s.light[2] * 0.9)) as unknown as Rgb;
