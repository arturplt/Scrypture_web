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
  const hour = hourAt(ticks), psi = (hour - 6) / 12 * Math.PI, s = Math.sin(psi);
  const sun = smooth(-0.1, 0.3, s), warm = 1 - smooth(0.08, 0.5, Math.abs(s));
  const up = s >= 0 ? 1 : -1;   // the moon rides the same arc half a day later
  const lx = -Math.cos(psi) * up, ly = Math.max(0.14, Math.abs(s));
  const key = mix(mix([0.4, 0.5, 0.9], [1, 0.96, 0.88], sun), [1, 0.55, 0.25], warm * sun).map(c => c * (0.3 + 0.5 * sun)) as unknown as Rgb;
  const ambient = mix([0.25, 0.29, 0.44], mix([0.6, 0.62, 0.68], [0.62, 0.5, 0.46], warm), sun);
  return {
    hour, sun, sunArc: psi, light: [lx, ly, 0.55], key, ambient, lamps: clamp((0.7 - sun) / 0.5),
    dark: [8, 12, 42, 0.64 * (1 - sun)], warm: [255, 110, 40, 0.16 * warm * sun],
  };
}

/** The light for something drawn before the night overlay (steady strength),
 * or after it (the car, foreground plants and banners get the real light). */
export function shadeFor(s: Sky, own: boolean): Shade {
  if (own) return { light: s.light, key: s.key, ambient: s.ambient };
  const kmax = Math.max(...s.key) || 1, amean = (s.ambient[0] + s.ambient[1] + s.ambient[2]) / 3;
  return { light: s.light, key: s.key.map(c => c / kmax * 0.7) as unknown as Rgb, ambient: s.ambient.map(c => c / amean * 0.62) as unknown as Rgb };
}

export interface Shade {
  /** Direction in sprite space, X right, Y up, Z towards us. */
  light: Rgb; key: Rgb; ambient: Rgb;
  /** Positions in sprite pixels, Y down. */
  lamp?: PointLight;
  bulb?: PointLight;
}
type PointLight = { x: number; y: number; k: number };
const q = (x: number, step: number) => Math.round(x / step) * step;

// Scenery updates can wait a frame. Cars always respond to steering and suspension.
let budget = Infinity, frameNumber = 0;
export function beginLighting(live: boolean) {
  frameNumber++;
  budget = live ? 2 : Infinity;
}

/** Albedo, normal and (height, depth, roughness) are stacked vertically.
 * Read just the requested sprite, once. Avoid a full atlas readback on phones. */
export class MaterialSheet {
  private maps = new Map<string, LitMap>();
  private firstFrame?: number;
  constructor(private image: HTMLImageElement, private frames: Record<string, number[]>) {}

  shaded(id: string, s: Shade, scenery = false): HTMLCanvasElement | null {
    const frame = this.frames[id], img = this.image;
    if (!frame || !img.complete || !img.naturalWidth) return null;
    let m = this.maps.get(id);
    if (!m) {
      const [x, y, w, h] = frame, layer = img.naturalHeight / 3;
      if (!Number.isInteger(layer) || x + w > img.naturalWidth || y + h > layer) return null;
      if (scenery && budget !== Infinity) {
        // On a cold start shade the car first, then small props, then the
        // hedge and banners. Use the pre-lit art during these first six frames.
        this.firstFrame ??= frameNumber;
        const age = frameNumber - this.firstFrame;
        if (budget <= 0 || (age < 6 && w * h > 2048 * age * age)) return null;
      }
      const c = document.createElement('canvas');
      c.width = w; c.height = h * 3;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      for (let k = 0; k < 3; k++) ctx.drawImage(img, x, y + layer * k, w, h, 0, k * h, w, h);
      m = buildLit(ctx.getImageData(0, 0, w, h * 3));
      this.maps.set(id, m);
    }
    return shade(m, s, scenery);
  }
}

interface LitMap {
  w: number; h: number; albedo: Uint8ClampedArray;
  normal: Float32Array; surface: Float32Array; gloss: Float32Array;
  shaded: Map<string, HTMLCanvasElement>; last?: HTMLCanvasElement; output?: ImageData;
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

function shine(nh: number) {
  const a = nh * nh, b = a * a, c = b * b;
  return c * c * c; // Blinn-Phong exponent 24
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
  const step = scenery ? 0.08 : 0.04;
  const theta = q(Math.atan2(s.light[1], s.light[0]), scenery ? Math.PI / 12 : Math.PI / 36);
  const r = q(Math.hypot(s.light[0], s.light[1]), 0.05), z = s.light[2];
  const key = s.key.map(c => q(c, step)), amb = s.ambient.map(c => q(c, step));
  const lamp = s.lamp && { ...s.lamp, k: q(s.lamp.k, 0.1) };
  const bulb = s.bulb && { x: q(s.bulb.x, 8), y: q(s.bulb.y, 8), k: q(s.bulb.k, 0.1) };
  const id = [theta, r, z, ...key, ...amb, lamp?.k, lamp?.x, lamp?.y, bulb?.k, bulb?.x, bulb?.y].join();
  const hit = m.shaded.get(id);
  if (hit) { m.last = hit; return hit; }
  if (scenery) {
    if (budget <= 0 && m.last) return m.last;
    budget--;
  }
  // Reuse both canvas storage and the pixel buffer through the whole run.
  let c: HTMLCanvasElement;
  if (m.shaded.size >= (scenery ? 2 : 6)) {
    const oldest = m.shaded.keys().next().value!;
    c = m.shaded.get(oldest)!;
    m.shaded.delete(oldest);
  } else {
    c = document.createElement('canvas'); c.width = m.w; c.height = m.h;
  }
  const ctx = c.getContext('2d')!, img = m.output ??= ctx.createImageData(m.w, m.h);
  paint(m, img.data, theta, r, z, key, amb, bulb, lamp);
  ctx.putImageData(img, 0, 0);
  m.shaded.set(id, c); m.last = c;
  return c;
}

function paint(m: LitMap, o: Uint8ClampedArray, theta: number, r: number, z: number,
  key: number[], amb: number[], bulb?: PointLight, lamp?: PointLight) {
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
    const spec = shine(Math.max(0, (dot + nz) * half)) * gloss[i] * 135 * vis;
    let warm = 0, glint = 0;
    if (bulb) {
      // A street lamp or floodlight moves across the panels independently of
      // the sky. Its reflection is strongest on smooth glass and paint.
      const u = bulb.x - x, v = y - bulb.y, d = 80 - surface[i], d2 = u * u + v * v + d * d;
      const inv = 1 / Math.sqrt(d2), ndl = (nx * u + ny * v + nz * d) * inv;
      const power = bulb.k * 1.1 / (1 + d2 / 30000);
      warm = power * (0.1 + Math.max(0, ndl));
      glint = power * gloss[i] * 135 * shine(Math.max(0, (ndl + nz) / Math.sqrt(2 + 2 * d * inv)));
    }
    if (lamp) {
      const u = lamp.x - x, v = y - lamp.y, d2 = u * u + v * v + 144;
      warm += lamp.k * Math.max(0, nx * u + ny * v + nz * 12) / Math.sqrt(d2) * 1.4 / (1 + d2 / 180);
    }
    o[p] = albedo[p] * (amb[0] + key[0] * diff + warm) + spec * key[0] + glint;
    o[p + 1] = albedo[p + 1] * (amb[1] + key[1] * diff + warm * 0.79) + spec * key[1] + glint * 0.85;
    o[p + 2] = albedo[p + 2] * (amb[2] + key[2] * diff + warm * 0.47) + spec * key[2] + glint * 0.58;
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
