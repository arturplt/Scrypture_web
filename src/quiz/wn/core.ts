import type { Rng } from '../types';

/** Word & Number: seven short adaptive games (levels 1-12). This file is the part they share: levels, outcomes and the session tally. */
export type GameId = 'anagram' | 'allana' | 'ladder' | 'grid' | 'marathon' | 'builder' | 'maths' | 'sprint' | 'target' | 'estimate' | 'pattern';
export const WORD_GAMES: GameId[] = ['anagram', 'allana', 'ladder', 'grid', 'marathon', 'builder'];
export const NUMBER_GAMES: GameId[] = ['maths', 'sprint', 'target', 'estimate', 'pattern'];
export const WN_GAMES: GameId[] = [...WORD_GAMES, ...NUMBER_GAMES];
export const MAX_LEVEL = 12;
export const clampLevel = (n: number) => Math.max(1, Math.min(MAX_LEVEL, Math.floor(n) || 1));

/** What a finished item or round tells the shell: how it went, the points, and how this game moves you up or down. */
export interface Outcome {
  ok: boolean; pts: number;
  /** short text for the result line (already a plain string: it may hold a word or a sum) */
  msg: string; note: string;
  /** time taken in ms (null when it does not count, e.g. a miss) */
  ms: number | null;
  /** right answers in a row that move you up; and whether a miss moves you down */
  upN: number; down: boolean;
}
export interface Tally { n: number; ok: number; pts: number; ms: number[]; streak: number; best: number; ups: number; rec: { ok: boolean; note: string; L: number }[] }
export const newTally = (): Tally => ({ n: 0, ok: 0, pts: 0, ms: [], streak: 0, best: 0, ups: 0, rec: [] });

/** Fold one outcome into the tally and say how the level changes (+1, -1, 0). */
export function adapt(level: number, t: Tally, o: Outcome): { level: number; tally: Tally; change: -1 | 0 | 1 } {
  let { streak, best, ups } = t, lv = level, change: -1 | 0 | 1 = 0;
  if (o.ok) {
    streak++; best = Math.max(best, streak);
    if (++ups >= o.upN) { ups = 0; if (lv < MAX_LEVEL) { lv++; change = 1; } }
  } else {
    streak = 0; ups = 0;
    if (o.down && lv > 1) { lv--; change = -1; }
  }
  const tally: Tally = { n: t.n + 1, ok: t.ok + (o.ok ? 1 : 0), pts: t.pts + o.pts, ms: o.ms != null ? [...t.ms, o.ms] : t.ms, streak, best, ups, rec: [...t.rec, { ok: o.ok, note: o.note.slice(0, 40), L: level }].slice(-30) };
  return { level: lv, tally, change };
}
export const median = (a: number[]) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

/** Small helpers over a seeded generator. */
export const rn = (r: Rng, n: number) => Math.floor(r() * n);
export const pickOf = <T,>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length)];
export const mix = <T,>(r: Rng, a: readonly T[]): T[] => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
