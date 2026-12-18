/**
 * Cloud shadows and sun cover. One low-resolution mask around the focus point, redrawn from the cloud records a few times a second; ground,
 * trees, water and animals all sample that one mask instead of each rendering their own shadow pass. The same footprint function answers
 * "how much of the sun is hidden here" with no GPU readback.
 *
 * A cloud sprite's alpha is read as its plan-view footprint: the sprite's width is the footprint's width and its height (stretched, since a cloud
 * is deeper than it looks) is the footprint's depth, so the shadow has the cloud's own silhouette.
 */
import type { CloudManifest } from './atlas';
import { FAMILIES, FAMILY_IDS } from './defs';
import type { CloudSim } from './simulation';
import { clamp } from './rng';

/** Per-frame alpha (0/255), row-major, from the colour atlas. In the browser `alphaFromImage` builds it; tests use `alphaSynthetic`. */
export interface FrameAlpha { w: number; h: number; data: Uint8Array }
export function alphaFromImage(m: CloudManifest, img: CanvasImageSource & { width: number; height: number }): FrameAlpha[] {
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(m.width, m.height) : Object.assign(document.createElement('canvas'), { width: m.width, height: m.height });
  const g = cv.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D; g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, m.width, m.height).data;
  return m.frames.map(f => {
    const [x0, y0, w, h] = f.rect, data = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = px[((y0 + y) * m.width + x0 + x) * 4 + 3];
    return { w, h, data };
  });
}
export function alphaSynthetic(m: CloudManifest): FrameAlpha[] {
  return m.frames.map(f => { const data = new Uint8Array(f.w * f.h); for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const dx = (x - f.w / 2) / (f.w / 2), dy = (y - f.h) / f.h; data[y * f.w + x] = dx * dx + dy * dy * 1.2 < 1 ? 255 : 0; } return { w: f.w, h: f.h, data }; });
}

/** How much deeper than it looks a cloud's footprint is. */
const DEPTH = 2.2;
const FAM_PM = FAMILY_IDS.map(f => FAMILIES[f].pixelMetres), FAM_SHADOW = FAMILY_IDS.map(f => FAMILIES[f].shadow);

/** The sun's direction on the world's ground plane: x east, y north, z up (unit). Shadows are cast along -(x, y) / z. */
export type SunVec = readonly [number, number, number];
const MIN_Z = 0.12;   // (a sun lower than this casts shadows that would be absurdly long)

export class ShadowMask {
  readonly size: number; data: Uint8Array;
  /** the world window the mask covers: centre and half-width (m) */ cx = 0; cy = 0; half = 12000;
  /** bumps whenever the mask is redrawn: a texture upload checks it */ version = 0;
  constructor(size: number) { this.size = size; this.data = new Uint8Array(size * size); }
  resize(size: number) { if (size !== this.size) { (this as { size: number }).size = size; this.data = new Uint8Array(size * size); } }

  /** Redraws the mask from the sim's cloud records. `strength` (0..1) is how much direct light there is to cast shadows with. */
  update(sim: CloudSim, alphas: readonly FrameAlpha[], sun: SunVec, strength: number, cx: number, cy: number, half = this.half) {
    const N = this.size, d = this.data; d.fill(0);
    this.cx = cx; this.cy = cy; this.half = half; this.version++;
    if (strength <= 0.01 || sun[2] < 0.01) return;
    const R = sim.records, z = Math.max(MIN_Z, sun[2]), px = (2 * half) / N;
    for (let i = 0; i < R.n; i++) {
      const fr = sim.manifest.frames[R.frame[i]], a = alphas[R.frame[i]]; if (!a) continue;
      const alt = R.alt[i], pm = FAM_PM[R.fam[i]], wide = 1 + alt / 12000;   // (higher clouds cast broader, weaker shadows)
      const W = fr.w * pm * wide, D = fr.h * pm * DEPTH * wide;
      const gx = R.x[i] - alt * sun[0] / z, gy = R.y[i] - alt * sun[1] / z;
      const k = Math.round(255 * clamp(R.reveal[i] * R.density[i] * FAM_SHADOW[R.fam[i]] * strength / wide / (1 + alt / 6000)));
      if (k <= 0) continue;
      const x0 = Math.max(0, Math.floor((gx - W / 2 - (cx - half)) / px)), x1 = Math.min(N - 1, Math.ceil((gx + W / 2 - (cx - half)) / px));
      const y0 = Math.max(0, Math.floor((gy - D / 2 - (cy - half)) / px)), y1 = Math.min(N - 1, Math.ceil((gy + D / 2 - (cy - half)) / px));
      for (let y = y0; y <= y1; y++) {
        const wy = cy - half + (y + 0.5) * px, v = clamp((wy - (gy - D / 2)) / D, 0, 0.9999), row = Math.floor((1 - v) * a.h) * a.w;
        for (let x = x0; x <= x1; x++) {
          const wx = cx - half + (x + 0.5) * px, u = (wx - (gx - W / 2)) / W;
          if (u < 0 || u >= 1) continue;
          if (a.data[row + Math.floor((R.flip[i] ? 1 - u : u) * a.w)] === 0) continue;
          const o = d[y * N + x]; d[y * N + x] = Math.min(255, o + k - Math.floor(o * k / 255));   // (two clouds darken more, never past full)
        }
      }
    }
  }

  /** The cloud shadow at a world point, 0 (sun) .. 1 (darkest). Outside the mask: 0. Bilinear. */
  sample(x: number, y: number): number {
    const N = this.size, fx = (x - (this.cx - this.half)) / (2 * this.half) * N - 0.5, fy = (y - (this.cy - this.half)) / (2 * this.half) * N - 0.5;
    if (fx < -0.5 || fy < -0.5 || fx > N - 0.5 || fy > N - 0.5) return 0;
    const x0 = Math.max(0, Math.min(N - 2, Math.floor(fx))), y0 = Math.max(0, Math.min(N - 2, Math.floor(fy))), tx = clamp(fx - x0), ty = clamp(fy - y0), d = this.data;
    const a = d[y0 * N + x0], b = d[y0 * N + x0 + 1], c = d[(y0 + 1) * N + x0], e = d[(y0 + 1) * N + x0 + 1];
    return ((a + (b - a) * tx) * (1 - ty) + (c + (e - c) * tx) * ty) / 255;
  }
}

/** How much of the sun reaches a ground point: 1 clear .. 0 hidden. Walks the cloud records once (<= 512). */
export function sunVisibility(sim: CloudSim, alphas: readonly FrameAlpha[], x: number, y: number, sun: SunVec): number {
  if (sun[2] <= 0.01) return 0;
  const R = sim.records, z = Math.max(MIN_Z, sun[2]);
  let t = 1;
  for (let i = 0; i < R.n; i++) {
    const fr = sim.manifest.frames[R.frame[i]], a = alphas[R.frame[i]]; if (!a) continue;
    const alt = R.alt[i], pm = FAM_PM[R.fam[i]], W = fr.w * pm, D = fr.h * pm * DEPTH;
    const qx = x + alt * sun[0] / z, qy = y + alt * sun[1] / z;   // the cloud-plane point the ray passes through
    const u = (qx - (R.x[i] - W / 2)) / W, v = (qy - (R.y[i] - D / 2)) / D;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
    if (a.data[Math.floor((1 - v) * a.h) * a.w + Math.floor((R.flip[i] ? 1 - u : u) * a.w)] === 0) continue;
    t *= 1 - clamp(R.reveal[i] * R.density[i] * (1 - 0.6 * FAMILIES[FAMILY_IDS[R.fam[i]]].transmission));
  }
  return t;
}
/** The fraction of the sky overhead covered by cloud near a ground point (counting sprites within a radius), 0..1. */
export function coverageAt(sim: CloudSim, x: number, y: number, radius = 3000): number {
  const R = sim.records; let t = 1;
  for (let i = 0; i < R.n; i++) {
    const pm = FAM_PM[R.fam[i]], w = sim.manifest.frames[R.frame[i]].w * pm * 0.5, d = Math.hypot(R.x[i] - x, R.y[i] - y);
    if (d > w + radius) continue;
    const c = R.reveal[i] * R.density[i] * (1 - clamp((d - w * 0.4) / (w * 0.6 + radius)));
    if (c > 0) t *= 1 - clamp(c);
  }
  return 1 - t;
}
