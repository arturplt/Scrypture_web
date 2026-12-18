/**
 * Cloud lighting as a handful of numbers a shader (or the 2D fallback) can apply cheaply. The colour sprites already carry upper-left shading, so
 * lighting here is a *change* from that baked light, not a second full shading: `relight` is the difference between how the normal faces the real
 * lights and how it faces the baked one. Everything is quantised into a few tonal bands so the clouds keep their pixel-art look.
 */
import { clamp, lerp, smooth } from './rng';

/** A body in the sky: x 0 (left edge) .. 1 (right edge), up 0 (horizon) .. 1 (overhead), negative below the horizon. The same shape as domain/skybodies.ts `Body`. */
export interface SkyBody { x: number; up: number }
export type Vec3 = [number, number, number];

/** The direction the art was lit from (upper left, towards the viewer), in the normal map's frame: +X right, +Y up, +Z towards the viewer. */
export const BAKED: Vec3 = [-0.5, 0.62, 0.6];

export interface LightState {
  /** unit vectors towards the sun and the moon, in the normal map's frame */ sunDir: Vec3; moonDir: Vec3;
  /** colours (linear-ish 0..1) and strengths (0..1): direct sun, moon, ambient sky */ sunCol: Vec3; sunK: number; moonCol: Vec3; moonK: number; ambCol: Vec3; ambK: number;
  /** the warm or golden rim at sunrise and sunset (0..1 strength) and its colour */ rimCol: Vec3; rimK: number;
  /** 0..1: how much the clouds are darkened and cooled by overcast and storm light */ storm: number;
  /** a lightning flash 0..1, and where on the sky (0..1 across) */ flash: number; flashX: number;
  /** tonal bands (2..8): the lit amount is rounded to this many steps */ bands: number;
  /** 0..1 night */ night: number;
  /** the host darkens the whole scene at night itself (the pen's CSS filter): the clouds then keep a day-like exposure so they are not dimmed twice */ hostDims: boolean;
}
export const newLight = (): LightState => ({ sunDir: [0, 0.5, 0.5], moonDir: [0, 0.5, 0.5], sunCol: [1, 1, 1], sunK: 1, moonCol: [0.5, 0.6, 1], moonK: 0, ambCol: [0.6, 0.7, 1], ambK: 0.5, rimCol: [1, 0.7, 0.4], rimK: 0, storm: 0, flash: 0, flashX: 0.5, bands: 5, night: 0, hostDims: false });

const norm = (v: Vec3): Vec3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };

/** A body's direction in the normal map's frame. Low in the sky it sits behind the clouds (light comes through and round them: negative Z); high up it is in front. */
export function bodyDir(b: SkyBody, out: Vec3 = [0, 0, 0]): Vec3 {
  const up = clamp(b.up, -0.2, 1);
  out[0] = (b.x - 0.5) * 2 * 0.9; out[1] = clamp(0.1 + up * 0.9, 0, 1);
  out[2] = clamp(-0.65 + 1.5 * smooth(0.02, 0.5, up), -0.65, 0.85);
  return norm(out);
}

const lerp3 = (a: Vec3, b: Vec3, t: number, o: Vec3): Vec3 => { o[0] = lerp(a[0], b[0], t); o[1] = lerp(a[1], b[1], t); o[2] = lerp(a[2], b[2], t); return o; };
const SUN_LOW: Vec3 = [1, 0.62, 0.38], SUN_MID: Vec3 = [1, 0.92, 0.78], SUN_HIGH: Vec3 = [1, 0.99, 0.95];
const AMB_DAY: Vec3 = [0.62, 0.74, 1], AMB_DUSK: Vec3 = [0.6, 0.5, 0.78], AMB_NIGHT: Vec3 = [0.16, 0.22, 0.42], AMB_STORM: Vec3 = [0.4, 0.46, 0.56];
const RIM_GOLD: Vec3 = [1, 0.72, 0.32];
const T: Vec3 = [0, 0, 0];

export interface LightInput { sun: SkyBody; moon: SkyBody; /** 0..1 how lit the moon is */ moonLit: number; /** 0..1 */ night: number; /** how much of the sun the clouds let through (0 hidden .. 1 clear) */ sunVisibility: number; /** 0..1 how stormy the sky looks */ storm: number; flash?: number; flashX?: number; bands?: number; hostDims?: boolean }

/** Fills `out` for the current sky. Allocation-free. */
export function computeLight(i: LightInput, out: LightState = newLight()): LightState {
  bodyDir(i.sun, out.sunDir); bodyDir(i.moon, out.moonDir);
  const up = clamp(i.sun.up), low = 1 - smooth(0, 0.35, up);
  lerp3(SUN_HIGH, SUN_MID, smooth(0.5, 0.2, up), T); lerp3(T, SUN_LOW, smooth(0.2, 0.0, up), out.sunCol);
  out.sunK = smooth(-0.05, 0.12, i.sun.up) * (0.25 + 0.75 * i.sunVisibility) * (1 - 0.6 * i.storm);
  out.moonCol[0] = 0.62; out.moonCol[1] = 0.72; out.moonCol[2] = 1;
  out.moonK = smooth(-0.05, 0.1, i.moon.up) * i.moonLit * i.night * 0.7;
  lerp3(AMB_DAY, AMB_DUSK, low * (1 - i.night), T); lerp3(T, AMB_NIGHT, i.night, out.ambCol); lerp3(out.ambCol, AMB_STORM, i.storm * (1 - i.night * 0.6), out.ambCol);
  out.ambK = lerp(0.62, 0.3, i.night) * (1 - 0.2 * i.storm);
  out.rimCol = RIM_GOLD; out.rimK = low * (1 - i.night) * smooth(-0.05, 0.05, i.sun.up) * (0.4 + 0.6 * i.sunVisibility);
  out.storm = clamp(i.storm); out.flash = clamp(i.flash ?? 0); out.flashX = i.flashX ?? 0.5; out.bands = i.bands ?? 5; out.night = clamp(i.night); out.hostDims = !!i.hostDims;
  return out;
}

/** The same lighting as one flat colour multiplier for a sprite (no normals): the 2D fallback, and the Paperplane billboards. RGB 0..1+ into `out`. */
export function flatTint(l: LightState, density: number, out: Vec3 = [1, 1, 1]): Vec3 {
  const sun = l.sunK * (1 - density * 0.35), moon = l.moonK;
  for (let c = 0; c < 3; c++) {
    let lit = l.sunCol[c] * sun + l.moonCol[c] * moon + l.ambCol[c] * l.ambK * 0.6 + l.flash * 0.9;
    if (l.hostDims) lit = Math.max(lit, 0.5 * (1 - 0.5 * l.storm));
    const base = lerp(1, 0.55, l.storm * density) * (l.hostDims ? 1 : lerp(1, 0.72, l.night));
    out[c] = quant(clamp(base * (0.45 + 0.75 * lit), 0, 1.25), l.bands * 2);
  }
  return out;
}
/** Rounds to a number of steps (never fewer than 2): the tonal bands. */
export const quant = (v: number, steps: number) => Math.round(v * steps) / steps;
export const relightAmount = (n: Vec3, l: Vec3) => (n[0] * l[0] + n[1] * l[1] + n[2] * l[2]) - (n[0] * BAKED[0] + n[1] * BAKED[1] + n[2] * BAKED[2]);

/** The colour the far clouds fade towards: the horizon's: pale blue by day, peach at dawn and dusk, near-black blue at night. */
export function skyHaze(l: LightState, out: Vec3 = [0, 0, 0]): Vec3 {
  const low = l.rimK, day: Vec3 = [0.72, 0.84, 0.98], dusk: Vec3 = [0.98, 0.7, 0.55], night: Vec3 = [0.07, 0.1, 0.22];
  lerp3(day, dusk, clamp(low * 1.3), T); lerp3(T, night, l.night, out);
  const s = 1 - 0.35 * l.storm; out[0] *= s; out[1] *= s; out[2] *= s; return out;
}
