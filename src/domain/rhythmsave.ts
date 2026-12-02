import { cleanCount } from './progress';

/** Rhythm & Reflex save: levels, the latency offset (it follows the player across devices), cue choice and bests. Small: it rides along in the synced profile. */
export type RhythmCue = 'see' | 'hear' | 'both';
export interface RhythmSave {
  played: number;
  /** the level to start the next Rounds game and Reflex block at (1..12) */
  rounds: number; reflex: number;
  /** highest level reached, per mode */
  bestLevel: { rounds: number; survival: number; reflex: number };
  /** longest Survival run: listen-and-play pairs, and notes hit in it */
  bestPairs: number; bestNotes: number;
  /** One pattern: the most repeats in a row without a mistake */
  bestRepeats: number;
  /** best Rounds accuracy (percent) per groove id */
  best: Record<string, number>;
  /** most Perfect taps in one round; fastest Reflex block median in ms (0 = none yet) */
  maxPerfects: number; bestReflexMs: number;
  offsetMs: number; cue: RhythmCue;
  /** the day (YYYY-MM-DD, local) the XP below was paid on, and how much */
  day: string; xpToday: number;
}
export const emptyRhythmSave = (): RhythmSave => ({ played: 0, rounds: 1, reflex: 1, bestLevel: { rounds: 1, survival: 1, reflex: 1 }, bestPairs: 0, bestNotes: 0, bestRepeats: 0, best: {}, maxPerfects: 0, bestReflexMs: 0, offsetMs: 0, cue: 'both', day: '', xpToday: 0 });

const MAX_KEYS = 40, KEY_RE = /^[a-z0-9._-]{1,40}$/, DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const RHYTHM_DAILY_XP = 150;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const lvl = (v: unknown) => Math.max(1, Math.min(12, cleanCount(v) || 1));

export function sanitizeRhythmSave(raw: unknown): RhythmSave {
  const s = emptyRhythmSave();
  if (!isObj(raw)) return s;
  const bl = isObj(raw.bestLevel) ? raw.bestLevel : {};
  const out: RhythmSave = { ...s, played: cleanCount(raw.played), rounds: lvl(raw.rounds), reflex: lvl(raw.reflex),
    bestLevel: { rounds: lvl(bl.rounds), survival: lvl(bl.survival), reflex: lvl(bl.reflex) },
    bestPairs: Math.min(100000, cleanCount(raw.bestPairs)), bestNotes: Math.min(1e6, cleanCount(raw.bestNotes)), bestRepeats: Math.min(100000, cleanCount(raw.bestRepeats)), maxPerfects: Math.min(20, cleanCount(raw.maxPerfects)), bestReflexMs: Math.min(5000, cleanCount(raw.bestReflexMs)),
    offsetMs: typeof raw.offsetMs === 'number' && Number.isFinite(raw.offsetMs) ? Math.max(-200, Math.min(200, Math.round(raw.offsetMs))) : 0,
    cue: raw.cue === 'see' || raw.cue === 'hear' ? raw.cue : 'both',
    day: typeof raw.day === 'string' && DAY_RE.test(raw.day) ? raw.day : '', xpToday: cleanCount(raw.xpToday) };
  if (isObj(raw.best)) for (const [k, v] of Object.entries(raw.best).slice(0, MAX_KEYS)) if (KEY_RE.test(k)) out.best[k] = Math.min(100, cleanCount(v));
  return out;
}

/** Two devices' saves: every best is the larger one; the settings follow the device that played more. */
export function mergeRhythmSave(a: RhythmSave, b: RhythmSave): RhythmSave {
  const lead = a.played >= b.played ? a : b, day = a.day >= b.day ? a.day : b.day;
  const best: Record<string, number> = { ...a.best };
  for (const [k, v] of Object.entries(b.best)) best[k] = Math.max(best[k] ?? 0, v);
  return { played: Math.max(a.played, b.played), rounds: lead.rounds, reflex: lead.reflex, offsetMs: lead.offsetMs, cue: lead.cue,
    bestLevel: { rounds: Math.max(a.bestLevel.rounds, b.bestLevel.rounds), survival: Math.max(a.bestLevel.survival, b.bestLevel.survival), reflex: Math.max(a.bestLevel.reflex, b.bestLevel.reflex) },
    bestPairs: Math.max(a.bestPairs, b.bestPairs), bestNotes: Math.max(a.bestNotes, b.bestNotes), bestRepeats: Math.max(a.bestRepeats, b.bestRepeats), best, maxPerfects: Math.max(a.maxPerfects, b.maxPerfects),
    bestReflexMs: a.bestReflexMs && b.bestReflexMs ? Math.min(a.bestReflexMs, b.bestReflexMs) : a.bestReflexMs || b.bestReflexMs,
    day, xpToday: Math.max(a.day === day ? a.xpToday : 0, b.day === day ? b.xpToday : 0) };
}

/** What finishes a game, as the engines report it (fields as in the spec). */
export interface RhythmRoundResult { mode: 'rounds'; pattern: string; level: number; bpm: number; accuracyPct: number; notes: number; hits: number; extras: number; meanErrorMs: number; biasMs: number; perfects: number; at: number }
export interface RhythmSurvivalRun { mode: 'survival'; pattern: string; pairs: number; notes: number; peakLevel: number; peakBpm: number; endReason: 'miss' | 'extra'; at: number }
export interface RhythmReflexBlock { mode: 'reflex'; level: number; cue: RhythmCue; trials: number; hits: number; correctHolds: number; misses: number; tappedOnHold: number; early: number; guesses: number; medianRtMs: number; sdRtMs: number; points: number; accuracyPct: number; at: number }
export interface RhythmMemoryRun { mode: 'memory'; pattern: string; repeats: number; notes: number; level: number; bpm: number; endReason: 'miss' | 'extra'; at: number }
export type RhythmResult = RhythmRoundResult | RhythmSurvivalRun | RhythmMemoryRun | RhythmReflexBlock;

/** XP a finished game is worth before the daily cap. */
export function rhythmXp(r: RhythmResult): number {
  if (r.mode === 'rounds') return r.accuracyPct >= 50 ? Math.round(r.accuracyPct / 10) + r.level : 0;
  if (r.mode === 'memory') return Math.min(30, r.repeats * 2);
  if (r.mode === 'survival') return Math.min(40, r.pairs * 2 + Math.floor(r.notes / 5));
  return r.trials >= 10 ? Math.round(r.accuracyPct / 10) + r.level : 0;
}

/** Fold a finished game into the save; returns the new save and the XP paid (after the daily cap). `nextLevel` is the level to start the next game at. */
export function applyRhythm(save: RhythmSave, r: RhythmResult, today: string, nextLevel?: number): { save: RhythmSave; xp: number } {
  if (r.mode === 'rounds' && r.hits === 0) return { save, xp: 0 };   // a round with no tap at all is not a game played
  const fresh = save.day === today ? save.xpToday : 0, xp = Math.max(0, Math.min(rhythmXp(r), RHYTHM_DAILY_XP - fresh));
  const s: RhythmSave = { ...save, played: save.played + 1, bestLevel: { ...save.bestLevel }, best: { ...save.best }, day: today, xpToday: fresh + xp };
  if (r.mode === 'rounds') {
    s.bestLevel.rounds = Math.max(s.bestLevel.rounds, lvl(r.level)); if (nextLevel) s.rounds = lvl(nextLevel);
    s.maxPerfects = Math.min(20, Math.max(s.maxPerfects, cleanCount(r.perfects)));
    if (KEY_RE.test(r.pattern) && (r.pattern in s.best || Object.keys(s.best).length < MAX_KEYS)) s.best[r.pattern] = Math.max(s.best[r.pattern] ?? 0, Math.min(100, cleanCount(r.accuracyPct)));
  } else if (r.mode === 'memory') {
    s.bestRepeats = Math.max(s.bestRepeats, Math.min(100000, cleanCount(r.repeats)));
  } else if (r.mode === 'survival') {
    s.bestLevel.survival = Math.max(s.bestLevel.survival, lvl(r.peakLevel));
    if (r.pairs > s.bestPairs || (r.pairs === s.bestPairs && r.notes > s.bestNotes)) { s.bestPairs = Math.min(100000, cleanCount(r.pairs)); s.bestNotes = Math.min(1e6, cleanCount(r.notes)); }
  } else {
    s.bestLevel.reflex = Math.max(s.bestLevel.reflex, lvl(r.level)); if (nextLevel) s.reflex = lvl(nextLevel);
    if (r.hits >= 5 && r.medianRtMs > 0 && (!s.bestReflexMs || r.medianRtMs < s.bestReflexMs)) s.bestReflexMs = Math.min(5000, cleanCount(r.medianRtMs));
  }
  return { save: s, xp };
}

/** The level to start the next game at, after this one: Rounds goes up at 80 % and down under 50 %; a Reflex block by accuracy and speed (the same rules as the engines use). */
export function nextRhythmLevel(r: RhythmResult): number | undefined {
  if (r.mode === 'rounds') return r.accuracyPct >= 80 ? r.level + 1 : r.accuracyPct < 50 ? r.level - 1 : r.level;
  if (r.mode === 'reflex') {
    const win = 700 - 30 * (lvl(r.level) - 1), acc = r.trials ? (r.hits + r.correctHolds) / r.trials : 0;
    return acc >= 0.9 && r.medianRtMs < 0.8 * win ? r.level + 1 : acc < 0.75 ? r.level - 1 : r.level;
  }
  return undefined;
}
