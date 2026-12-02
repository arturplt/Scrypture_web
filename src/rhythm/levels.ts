/** Rhythm & Reflex: the 12-level table shared by Rounds, Survival and Reflex, the timing windows, and the Reflex rules. Pure numbers, no audio. */
export interface Level { bpm: number; grid: 'Q' | 'E' | 'S'; min: number; max: number; shown: boolean; bias: 'start' | 'off' | 'even' | 'sync' }
export const LEVELS: readonly Level[] = [
  { bpm: 80, grid: 'Q', min: 3, max: 4, shown: true, bias: 'start' },
  { bpm: 88, grid: 'Q', min: 3, max: 4, shown: true, bias: 'start' },
  { bpm: 90, grid: 'E', min: 4, max: 5, shown: true, bias: 'start' },
  { bpm: 96, grid: 'E', min: 4, max: 6, shown: true, bias: 'start' },
  { bpm: 100, grid: 'E', min: 4, max: 6, shown: false, bias: 'off' },
  { bpm: 106, grid: 'E', min: 5, max: 6, shown: false, bias: 'off' },
  { bpm: 110, grid: 'S', min: 5, max: 7, shown: true, bias: 'even' },
  { bpm: 116, grid: 'S', min: 5, max: 7, shown: false, bias: 'even' },
  { bpm: 122, grid: 'S', min: 6, max: 8, shown: false, bias: 'sync' },
  { bpm: 128, grid: 'S', min: 6, max: 8, shown: false, bias: 'sync' },
  { bpm: 136, grid: 'S', min: 7, max: 9, shown: false, bias: 'sync' },
  { bpm: 144, grid: 'S', min: 7, max: 10, shown: false, bias: 'sync' },
];
export const MAX_LEVEL = LEVELS.length;
export const clampLevel = (n: number) => Math.max(1, Math.min(MAX_LEVEL, Math.trunc(n) || 1));
export const levelOf = (n: number): Level => LEVELS[clampLevel(n) - 1];

export const PERFECT_MS = 30, GREAT_MS = 60;
/** The hit window: half the shortest gap between two notes, kept between 60 and 140 ms (one note: 140). `timesMs` are the note times. */
export function hitWindowMs(timesMs: readonly number[]): number {
  let gap = Infinity;
  const t = [...timesMs].sort((a, b) => a - b);
  for (let i = 1; i < t.length; i++) gap = Math.min(gap, t[i] - t[i - 1]);
  return Math.max(60, Math.min(140, Number.isFinite(gap) ? gap / 2 : 140));
}

/** Rounds: 80 % or more goes up a level, under 50 % down. */
export const nextRoundsLevel = (level: number, accuracyPct: number) => clampLevel(level + (accuracyPct >= 80 ? 1 : accuracyPct < 50 ? -1 : 0));
/** Survival: the level of the nth pair (0-based): up every two pairs. Every other pair is 3 BPM faster. */
export const survivalLevel = (pair: number) => clampLevel(1 + Math.floor(pair / 2));
export const survivalBpmBonus = (pair: number) => (pair % 2) * 3;

// ---- Reflex (go / no-go)
export const BLOCK_TRIALS = 20;
export const reflexWindowMs = (level: number) => 700 - 30 * (clampLevel(level) - 1);
export const stopChance = (level: number) => 0.2 + 0.015 * clampLevel(level);
export const waitRangeMs = (level: number): [number, number] => (clampLevel(level) < 6 ? [800, 2200] : [600, 2900]);
export type StopShape = 'red' | 'blue' | 'cross';
export const stopShape = (level: number): StopShape => (clampLevel(level) <= 4 ? 'red' : clampLevel(level) <= 8 ? 'blue' : 'cross');
/** In Hear mode the hold sound is a low buzz up to level 6 and a middle bip from level 7. */
export const holdSoundMid = (level: number) => clampLevel(level) >= 7;
export const GUESS_MS = 100;
export const reflexHitPoints = (rtMs: number, level: number) => 50 + Math.round(100 * Math.max(0, Math.min(1, 1 - rtMs / reflexWindowMs(level))));
export const POINTS = { hold: 20, tappedOnHold: -40, early: -30, guess: -20 } as const;
export function nextReflexLevel(level: number, accuracy: number, medianRtMs: number): number {
  if (accuracy >= 0.9 && medianRtMs < 0.8 * reflexWindowMs(level)) return clampLevel(level + 1);
  if (accuracy < 0.75) return clampLevel(level - 1);
  return clampLevel(level);
}
export const median = (a: readonly number[]) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const sd = (a: readonly number[]) => { if (a.length < 2) return 0; const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };

/** The Italian tempo marking for a BPM (Largo, Andante, Allegro...). */
export function tempoName(bpm: number): string {
  const n = Math.round(bpm);
  return n < 60 ? 'Largo' : n < 66 ? 'Larghetto' : n < 76 ? 'Adagio' : n < 108 ? 'Andante' : n < 120 ? 'Moderato' : n < 156 ? 'Allegro' : n < 176 ? 'Vivace' : 'Presto';
}
