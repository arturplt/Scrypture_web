import { sanitizeTrees, type TreeDesign } from './trees/design';
import { sanitizePlants } from './flora/penPlants';
import type { PlantDesign } from './flora/generate';
import { sanitizeGrowth, type GrowState } from './flora/growth';

/** What the player chooses about Bóbr's pen (Settings > Bóbr's pen): the sky's clock, and which scenery shows. Pure, so it can be validated and tested. */

/** `real`: the sky follows the clock; `fixed`: it stays at the time set (`minutes`); `fast`: a whole day passes in two minutes, starting from now. */
export const PEN_CLOCKS = ['real', 'fixed', 'fast'] as const;
export type PenClock = (typeof PEN_CLOCKS)[number];

export interface PenSettings {
  clock: PenClock;
  /** the time of day the sky stays at when the clock is `fixed`, in minutes after midnight (0..1439, in steps of 5) */ minutes: number;
  /** the Milky Way and its stars in the night sky */ milkyway: boolean;
  /** the Start Here sign on the ground */ sign: boolean;
  /** grass and clouds swaying in the wind */ wind: boolean;
  /** pollen drifting up and leaves falling */ particles: boolean;
  /** fireflies at night */ fireflies: boolean;
  /** birds wandering the meadow by day (Faunarite's) */ birds: boolean;
  /** the four oaks as shaped in Floralite (unset: the ones it came with) */ trees?: TreeDesign[];
  /** the wild plants as shaped in Floralite, one for each plant spot (unset: the ones it came with) */ plants?: PlantDesign[];
  /** how far each growth-stage plant has grown (domain/flora/growth.ts), by the pack's id; unset: none planted */ growth?: Record<string, GrowState>;
  /** the valley's landscape with its villages, towers and boats (false: the land alone; domain/valley.ts) */ valeBuildings?: boolean;
}

export const DEFAULT_PEN: PenSettings = { clock: 'real', minutes: 12 * 60, milkyway: true, sign: true, wind: true, particles: true, fireflies: true, birds: true };

/** A whole day passes in this many seconds when the clock is `fast`. */
export const FAST_DAY_SECONDS = 120;

/** Quick times for the set-time picker: name key, minutes after midnight. */
export const PEN_TIME_PRESETS: readonly (readonly [key: 'penDawn' | 'penNoon' | 'penDusk' | 'penMidnight', minutes: number])[] = [['penDawn', 5 * 60], ['penNoon', 12 * 60], ['penDusk', 19 * 60 + 30], ['penMidnight', 0]];

const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);

/** Valid pen settings from anything saved (missing or wrong fields take their defaults). */
export function sanitizePen(raw: unknown): PenSettings {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const m = typeof o.minutes === 'number' && Number.isFinite(o.minutes) ? Math.min(1439, Math.max(0, Math.round(o.minutes / 5) * 5)) : DEFAULT_PEN.minutes;
  return {
    clock: (PEN_CLOCKS as readonly unknown[]).includes(o.clock) ? (o.clock as PenClock) : DEFAULT_PEN.clock,
    minutes: Math.min(1439, m),
    milkyway: bool(o.milkyway, DEFAULT_PEN.milkyway), sign: bool(o.sign, DEFAULT_PEN.sign), wind: bool(o.wind, DEFAULT_PEN.wind),
    particles: bool(o.particles, DEFAULT_PEN.particles), fireflies: bool(o.fireflies, DEFAULT_PEN.fireflies), birds: bool(o.birds, DEFAULT_PEN.birds),
    ...(Array.isArray(o.trees) ? { trees: sanitizeTrees(o.trees) } : {}),
    ...(Array.isArray(o.plants) ? { plants: sanitizePlants(o.plants) } : {}),
    ...(o.growth && typeof o.growth === 'object' && Object.keys(sanitizeGrowth(o.growth)).length ? { growth: sanitizeGrowth(o.growth) } : {}),
    ...(typeof o.valeBuildings === 'boolean' ? { valeBuildings: o.valeBuildings } : {}),
  };
}

/** "07:05" from minutes after midnight. */
export const penClockText = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/**
 * The moment the pen's sky shows. `real`: now. `fixed`: today at the set time. `fast`: the day runs `FAST_DAY_SECONDS` long from `start` (the moment
 * the pen opened), beginning at the real time of day then. `now` and `start` are epoch milliseconds.
 */
export function penSkyTime(p: Pick<PenSettings, 'clock' | 'minutes'>, now: number, start: number): Date {
  if (p.clock === 'fixed') { const d = new Date(now); d.setHours(Math.floor(p.minutes / 60), p.minutes % 60, 0, 0); return d; }
  if (p.clock === 'fast') return new Date(start + ((now - start) / (FAST_DAY_SECONDS * 1000)) * 86400000);
  return new Date(now);
}
