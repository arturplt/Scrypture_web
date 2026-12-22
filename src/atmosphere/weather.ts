/**
 * The air above a place and time: the shared environmental parameters every cloud rule reads. A pure function of (seed, weather time, position),
 * so the same sky comes back whenever you return to a region, and nothing is stored.
 *
 * The air has a frame that moves with the wind: `drift(t)` is how far it has travelled (m), exactly, as a closed form (a steady mean wind plus
 * bounded slow wobbles, so the wind is its derivative and the position never needs integrating). Clouds and weather patterns sit still in that
 * frame; the ground sees them drift. Regional scale is ~60 km and hours; formations (generator.ts) work at a few km and minutes.
 */
import { clamp, fbm2, lerp, noise1, noise2, smooth } from './rng';
import type { Biome } from './defs';

/** What the host scene tells the atmosphere about its world. All optional: a flat world with no water is a fine default. */
export interface Env {
  seed: number;
  /** local solar hour (0..24) at weather time `t` (the scene owns its clock: the pen uses the real one, the world a 60 s day) */ hourAt(t: number): number;
  /** 0 deep winter .. 1 midsummer */ season: number;
  /** terrain height (m) and how near open water is (0 none .. 1 on it), at a world position */ terrain?(x: number, y: number): number; water?(x: number, y: number): number;
  /** 0 flat .. 1 a ridge just upwind: the mountain-wave source, for a wind blowing towards `windDir` */ ridge?(x: number, y: number, windDir: number): number;
  biome?(x: number, y: number): Biome;
  /** the weather controller's pull towards a preset (see weatherController.ts): applied last, so natural weather and a forced one blend smoothly */ bias?(t: number): AtmosBias | null;
  /** added to the air last, after any preset's pull (the inspector's manual sliders; all zero normally) */ offset?: { humidity: number; instability: number; temperature: number; front: number };
  /** multiplies how many formations the air grows (1 = as the weather says); the inspector's coverage slider */ coverage?: number;
  /** multiplies how fast everything drifts (a scene may want clouds to move visibly faster than real wind); default 1 */ windGain?: number;
}

export interface Atmos {
  temperature: number; humidity: number; humidityHigh: number; instability: number;
  /** -1 falling .. +1 rising */ pressureTendency: number;
  /** 0 .. 1: how much of a frontal system is overhead */ front: number;
  /** radians, the way the wind blows towards (0 = +x) */ windDir: number; /** m/s at ~3 km */ windSpeed: number;
  hour: number; season: number;
}
/** A pull of the air towards target values: `w` 0 (natural) .. 1 (fully the target). */
export interface AtmosBias { w: number; humidity: number; humidityHigh: number; instability: number; front: number; temperature: number }
export const newAtmos = (): Atmos => ({ temperature: 15, humidity: 0.5, humidityHigh: 0.3, instability: 0.3, pressureTendency: 0, front: 0, windDir: 0, windSpeed: 5, hour: 12, season: 0.5 });

/** Heating of the ground by the sun: 0 at night .. 1 in the early afternoon. */
export const heating = (hour: number) => (hour <= 6 || hour >= 21 ? 0 : Math.sin(((hour - 6) / 15) * Math.PI));

// ---- the wind: mean vector plus bounded wobbles, so position and velocity are both closed forms --------------------------------------------
const WOB = [[5400, 0.0], [13000, 1.7], [31000, 4.1]] as const;   // periods (s) and phases
function wobbleAmp(seed: number, i: number) { return 0.18 + 0.2 * noise1(i * 3.1, seed + 40); }
/** Development only: turns and scales the mean wind (moving every cloud, since positions are the wind's integral). Neutral unless the inspector changes it. */
export const windTweak = { rot: 0, scale: 1 };
const mean = { seed: NaN, rot: 0, scale: 1, wind: [0, 0] as [number, number], amp: [0, 0, 0] };
/** the mean wind and the size of its wobbles, worked out once per seed (they are asked for several times by every cloud planned) */
function meanOf(seed: number) {
  if (mean.seed !== seed || mean.rot !== windTweak.rot || mean.scale !== windTweak.scale) {
    mean.seed = seed; mean.rot = windTweak.rot; mean.scale = windTweak.scale;
    mean.wind = meanWind(seed); for (let i = 0; i < WOB.length; i++) mean.amp[i] = wobbleAmp(seed, i);
  }
  return mean;
}
function meanWind(seed: number): [number, number] {
  const dir = noise1(11.3, seed + 31) * Math.PI * 2 + windTweak.rot, sp = (4 + 7 * noise1(5.7, seed + 32)) * windTweak.scale;
  return [Math.cos(dir) * sp, Math.sin(dir) * sp];
}
/** How far the air has travelled by weather time `t` (m), in `out`. */
export function drift(seed: number, t: number, out: [number, number] = [0, 0]): [number, number] {
  const { wind: [mx, my], amp } = meanOf(seed); let dx = mx * t, dy = my * t;
  for (let i = 0; i < WOB.length; i++) {
    const w = (Math.PI * 2) / WOB[i][0], a = amp[i], ph = WOB[i][1], rot = (i + 1) * 1.1;
    const s = Math.sin(w * t + ph) / w * a;   // bounded: amplitude a * period / 2π  (the wind varies by a fraction a of its mean)
    dx += s * (mx * Math.cos(rot) - my * Math.sin(rot)); dy += s * (mx * Math.sin(rot) + my * Math.cos(rot));
  }
  out[0] = dx; out[1] = dy; return out;
}
/** The wind (m/s) at 3 km at weather time `t`: the derivative of `drift`. */
export function steer(seed: number, t: number, out: [number, number] = [0, 0]): [number, number] {
  const { wind: [mx, my], amp } = meanOf(seed); let vx = mx, vy = my;
  for (let i = 0; i < WOB.length; i++) {
    const w = (Math.PI * 2) / WOB[i][0], a = amp[i], ph = WOB[i][1], rot = (i + 1) * 1.1, c = Math.cos(w * t + ph) * a;
    vx += c * (mx * Math.cos(rot) - my * Math.sin(rot)); vy += c * (mx * Math.sin(rot) + my * Math.cos(rot));
  }
  out[0] = vx; out[1] = vy; return out;
}
/** How much of the 3 km wind an altitude feels: slower near the ground, faster aloft (a jet near 10 km). */
export const windFactor = (alt: number) => (alt < 3000 ? 0.35 + 0.65 * (alt / 3000) : 1 + 1.4 * smooth(3000, 10000, alt));

const ST: [number, number] = [0, 0];
const DR: [number, number] = [0, 0];
/** Where the air frame is relative to the ground for a layer that follows the wind by `k` (1 = the 3 km flow): world = frame + this. */
export function frameShift(env: Env, t: number, k: number, out: [number, number] = [0, 0]): [number, number] {
  drift(env.seed, t, DR); const g = (env.windGain ?? 1) * k; out[0] = DR[0] * g; out[1] = DR[1] * g; return out;
}

/** The air at world position (x, y) and time t. The patterns (humidity, fronts…) live in the moving frame; ground-bound things (terrain, water) are looked up where the point really is. */
export function atmosAt(env: Env, t: number, x: number, y: number, out: Atmos = newAtmos()): Atmos {
  const s = env.seed | 0, hour = env.hourAt(t), tH = t / 3600, REG = 60000;
  frameShift(env, t, 1, DR);
  const fx = x - DR[0] / (env.windGain ?? 1), fy = y - DR[1] / (env.windGain ?? 1);   // (patterns advect at the true wind; the gain only speeds up the picture)
  const st = steer(s, t, ST), speed = Math.hypot(st[0], st[1]), dir = Math.atan2(st[1], st[0]);
  const along = fx * Math.cos(dir) + fy * Math.sin(dir);
  const fr = ((along / 180000 + noise1(tH / 60, s + 5) * 3) % 1 + 1) % 1;
  const front = smooth(0.5, 0.9, 1 - Math.abs(fr * 2 - 1)) * smooth(0.12, 0.42, noise2(fx / 400000, fy / 400000 + tH / 70, s + 6));
  const warm = env.season, diurnal = heating(hour);
  const alt = env.terrain?.(x, y) ?? 0, water = env.water?.(x, y) ?? 0;
  const synoptic = fbm2(fx / REG, fy / REG, s + 7) * 0.7 + 0.3 * noise1(tH / 36, s + 12);
  out.temperature = -4 + 24 * warm + 8 * diurnal - 4 * (1 - diurnal) - alt * 0.0065 + (synoptic - 0.5) * 8 - front * 3;
  const dew = 0.16 * (1 - diurnal) * (hour < 10 || hour > 20 ? 1 : 0.3);
  out.humidity = clamp(0.34 + 0.46 * synoptic + 0.25 * front + 0.18 * water + dew - 0.25 * diurnal * (1 - water) + 0.06 * (1 - warm));
  out.humidityHigh = clamp(0.1 + 0.62 * noise2(fx / (REG * 1.6), fy / (REG * 1.6) + tH * 0.05, s + 8) + 0.4 * smooth(0.05, 0.5, front) - 0.1);
  out.instability = clamp(0.08 + 0.6 * diurnal * (0.3 + 0.7 * warm) + 0.4 * (noise2(fx / REG * 1.3, fy / REG * 1.3, s + 9) - 0.5) + (out.temperature > 20 ? 0.1 : 0) - 0.3 * front);
  out.pressureTendency = clamp((noise1(tH / 10, s + 10) - 0.5) * 2 - front * 0.6, -1, 1);
  out.front = front;
  const b = env.bias?.(t);
  if (b && b.w > 0) { const w = b.w; out.humidity = lerp(out.humidity, b.humidity, w); out.humidityHigh = lerp(out.humidityHigh, b.humidityHigh, w); out.instability = lerp(out.instability, b.instability, w); out.front = lerp(out.front, b.front, w); out.temperature = lerp(out.temperature, b.temperature + 8 * (diurnal - 0.4), w); }
  const o = env.offset;
  if (o) { out.humidity = clamp(out.humidity + o.humidity); out.humidityHigh = clamp(out.humidityHigh + o.humidity * 0.6); out.instability = clamp(out.instability + o.instability); out.front = clamp(out.front + o.front); out.temperature += o.temperature; }
  out.windDir = dir; out.windSpeed = speed; out.hour = hour; out.season = warm;
  return out;
}
