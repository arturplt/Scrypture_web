/**
 * Weather presets over continuous parameters. The weather is never "set"; a preset is a pull (AtmosBias) the air is eased towards over minutes, then
 * released back to natural weather. The pull is a list of keyframes, so the weather at any time (past or future) is a pure function of them: it
 * saves as a handful of numbers and replays exactly. `classify` goes the other way: it names the weather the air is actually producing.
 */
import { lerp, smooth } from './rng';
import type { Atmos, AtmosBias } from './weather';

export type Preset = 'clear' | 'fair' | 'partly_cloudy' | 'mostly_cloudy' | 'overcast' | 'mist' | 'fog' | 'drizzle' | 'rain' | 'heavy_rain' | 'showers' | 'thunderstorm' | 'snow' | 'clearing';
export const PRESETS: readonly Preset[] = ['clear', 'fair', 'partly_cloudy', 'mostly_cloudy', 'overcast', 'mist', 'fog', 'drizzle', 'rain', 'heavy_rain', 'showers', 'thunderstorm', 'snow', 'clearing'];

type T = [humidity: number, humidityHigh: number, instability: number, front: number, temperature: number];
const TARGET: Record<Preset, T> = {
  clear: [0.22, 0.08, 0.08, 0, 16], fair: [0.4, 0.22, 0.3, 0, 17], partly_cloudy: [0.5, 0.3, 0.52, 0, 18], mostly_cloudy: [0.66, 0.4, 0.42, 0.12, 15],
  overcast: [0.86, 0.5, 0.22, 0.6, 11], mist: [0.95, 0.1, 0.04, 0, 9], fog: [1, 0.08, 0.02, 0, 7],
  drizzle: [0.9, 0.5, 0.2, 0.7, 10], rain: [0.93, 0.6, 0.3, 0.85, 10], heavy_rain: [0.98, 0.7, 0.4, 1, 12],
  showers: [0.76, 0.4, 0.7, 0.18, 17], thunderstorm: [0.88, 0.5, 0.97, 0.15, 27], snow: [0.9, 0.5, 0.2, 0.8, -4], clearing: [0.55, 0.3, 0.3, 0.15, 14],
};

/** The named sequences from the brief: each step is a preset and how long to hold it (seconds of weather time). */
export const SEQUENCES: Record<string, readonly [Preset, number][]> = {
  'build-up and showers': [['clear', 900], ['fair', 900], ['partly_cloudy', 1200], ['showers', 1200], ['clearing', 900]],
  'front': [['fair', 900], ['mostly_cloudy', 1200], ['overcast', 1200], ['rain', 1800], ['clearing', 1200]],
  'morning mist': [['mist', 1200], ['fair', 1200], ['partly_cloudy', 1500], ['showers', 1200]],
  'thunderstorm': [['partly_cloudy', 900], ['thunderstorm', 1800], ['heavy_rain', 1200], ['clearing', 1200]],
};

export interface Keyframe { t: number; ramp: number; w0: number; w1: number; from: T; to: T; preset: Preset | null }
export interface ControllerState { keyframes: Keyframe[]; sequence: { name: string; step: number; since: number } | null }

const ZERO: T = [0.5, 0.3, 0.3, 0, 15];
const bias: AtmosBias = { w: 0, humidity: 0, humidityHigh: 0, instability: 0, front: 0, temperature: 15 };

export class WeatherController {
  state: ControllerState = { keyframes: [], sequence: null };

  /** The pull at weather time `t` (a shared object, overwritten by the next call). */
  biasAt(t: number): AtmosBias | null {
    const ks = this.state.keyframes;
    let i = ks.length - 1; while (i >= 0 && ks[i].t > t) i--;
    if (i < 0) return null;
    const k = ks[i], u = smooth(0, 1, k.ramp > 0 ? (t - k.t) / k.ramp : 1);
    const w = lerp(k.w0, k.w1, u);
    if (w <= 0.0005) return null;
    bias.w = w; bias.humidity = lerp(k.from[0], k.to[0], u); bias.humidityHigh = lerp(k.from[1], k.to[1], u); bias.instability = lerp(k.from[2], k.to[2], u); bias.front = lerp(k.from[3], k.to[3], u); bias.temperature = lerp(k.from[4], k.to[4], u);
    return bias;
  }

  /** Ease the air towards a preset from weather time `t`, over `ramp` seconds. `null` releases it back to natural weather. */
  set(preset: Preset | null, t: number, ramp = 600) {
    const b = this.biasAt(t), from: T = b ? [b.humidity, b.humidityHigh, b.instability, b.front, b.temperature] : ((this.state.keyframes[this.state.keyframes.length - 1]?.to ?? ZERO));
    const ks = this.state.keyframes;
    while (ks.length && ks[ks.length - 1].t >= t) ks.pop();   // (a new instruction replaces any later ones)
    ks.push({ t, ramp, w0: b ? b.w : 0, w1: preset ? 1 : 0, from, to: preset ? TARGET[preset] : from, preset });
    if (ks.length > 64) ks.splice(0, ks.length - 64);
  }

  /** Start a named sequence; `tick` moves it along. */
  runSequence(name: string, t: number) { const s = SEQUENCES[name]; if (!s) return; this.state.sequence = { name, step: 0, since: t }; this.set(s[0][0], t, 420); }
  stopSequence() { this.state.sequence = null; }
  /** Call once a second or so: moves a running sequence to its next step when its time is up. */
  tick(t: number) {
    const q = this.state.sequence; if (!q) return;
    const seq = SEQUENCES[q.name]; if (!seq) { this.state.sequence = null; return; }
    if (t - q.since < seq[q.step][1]) return;
    if (q.step + 1 >= seq.length) { this.set(null, t, 900); this.state.sequence = null; return; }
    q.step++; q.since = t; this.set(seq[q.step][0], t, 420);
  }
  get current(): Preset | null { return this.state.keyframes[this.state.keyframes.length - 1]?.preset ?? null; }
  load(s: ControllerState | undefined) { this.state = s && Array.isArray(s.keyframes) ? { keyframes: s.keyframes.slice(-64), sequence: s.sequence ?? null } : { keyframes: [], sequence: null }; }
}

/** Names the weather the air is making. `coverage` 0..1 (sky fraction), `rain` 0..1 at the spot, `storm` when a cumulonimbus is overhead. */
export function classify(a: Atmos, coverage: number, rain: number, storm: boolean): Preset {
  if (storm && rain > 0.2) return 'thunderstorm';
  if (rain > 0.05) {
    if (a.temperature < 1) return 'snow';
    if (a.instability > 0.55) return 'showers';
    return rain > 0.75 ? 'heavy_rain' : rain > 0.35 ? 'rain' : 'drizzle';
  }
  if (a.humidity > 0.97 && a.instability < 0.1) return 'fog';
  if (a.humidity > 0.9 && a.instability < 0.15 && a.hour < 11) return 'mist';
  if (coverage > 0.85) return 'overcast';
  if (coverage > 0.6) return a.pressureTendency > 0.3 && a.front < 0.3 ? 'clearing' : 'mostly_cloudy';
  if (coverage > 0.3) return 'partly_cloudy';
  if (coverage > 0.08) return 'fair';
  return 'clear';
}
