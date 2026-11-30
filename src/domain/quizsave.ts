import { cleanCount } from './progress';

/** Mind Arcade save: lifetime counters, the best score per mode, a tiny mastery table, and the XP paid today. Small on purpose: it rides along in the synced profile. */
export interface QuizSave {
  played: number; answered: number; correct: number; bestStreak: number;
  /** best score per mode id */
  best: Record<string, number>;
  /** per question kind: [asked, right] */
  mastery: Record<string, [number, number]>;
  /** the day (YYYY-MM-DD, local) the XP below was paid on, and how much */
  day: string; xpToday: number;
  /** Word Climb: the longest word solved so far (0 = none). Solving a word of N letters unlocks starting at N letters. */
  climb: number;
}
export const emptyQuizSave = (): QuizSave => ({ played: 0, answered: 0, correct: 0, bestStreak: 0, best: {}, mastery: {}, day: '', xpToday: 0, climb: 0 });

/** Most XP a round of questions can pay in a day: asking the same sums over and over is not a way to level up. */
export const QUIZ_XP_DAY_CAP = 30;
const MAX_KEYS = 60, KEY_RE = /^[a-z0-9._-]{1,40}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function sanitizeQuizSave(raw: unknown): QuizSave {
  const s = emptyQuizSave();
  if (!isObj(raw)) return s;
  const out: QuizSave = { ...s, played: cleanCount(raw.played), answered: cleanCount(raw.answered), correct: cleanCount(raw.correct), bestStreak: cleanCount(raw.bestStreak),
    day: typeof raw.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.day) ? raw.day : '', xpToday: Math.min(QUIZ_XP_DAY_CAP, cleanCount(raw.xpToday)), climb: Math.min(10, cleanCount(raw.climb)) };
  if (isObj(raw.best)) for (const [k, v] of Object.entries(raw.best).slice(0, MAX_KEYS)) if (KEY_RE.test(k)) out.best[k] = cleanCount(v);
  if (isObj(raw.mastery)) for (const [k, v] of Object.entries(raw.mastery).slice(0, MAX_KEYS)) {
    if (!KEY_RE.test(k) || !Array.isArray(v)) continue;
    const a = cleanCount(v[0]), c = Math.min(a, cleanCount(v[1]));
    out.mastery[k] = [a, c];
  }
  out.correct = Math.min(out.correct, out.answered);
  return out;
}

export interface RoundResult { /** Word Climb: the longest word solved in this game */ longest?: number; mode: string; score: number; answered: number; correct: number; bestStreak: number; tally: Record<string, [number, number]> }

/** XP a round is worth before the daily cap: one per right answer, a little extra for a clean run. */
export const roundXp = (r: Pick<RoundResult, 'answered' | 'correct'>) => (r.answered > 0 ? r.correct + (r.correct === r.answered && r.answered >= 5 ? 3 : 0) : 0);

/**
 * Mind points for finishing a game. Word Climb gives 1 for every word solved. Quickfire and Last Stand end easily (time, or one mistake), so
 * they give their 1 only from 3 right answers; the other modes give 1 for any finished game.
 */
export const finishMind = (r: Pick<RoundResult, 'mode' | 'answered' | 'correct'>): number => {
  if (r.mode === 'wordle') return Math.max(0, r.correct);
  return r.answered > 0 && (r.correct >= 3 || (r.mode !== 'quick' && r.mode !== 'last')) ? 1 : 0;
};

/** Fold a finished round into the save; returns the new save and the XP that is paid (after the daily cap). */
export function applyRound(save: QuizSave, r: RoundResult, today: string): { save: QuizSave; xp: number } {
  const fresh = save.day === today ? save.xpToday : 0;
  const xp = Math.max(0, Math.min(roundXp(r), QUIZ_XP_DAY_CAP - fresh));
  const mastery = { ...save.mastery };
  for (const [k, [a, c]] of Object.entries(r.tally)) {
    if (!KEY_RE.test(k) || (!(k in mastery) && Object.keys(mastery).length >= MAX_KEYS)) continue;
    const [pa, pc] = mastery[k] ?? [0, 0];
    mastery[k] = [cleanCount(pa + a), cleanCount(pc + c)];
  }
  const best = { ...save.best };
  if (KEY_RE.test(r.mode) && r.score > (best[r.mode] ?? 0)) best[r.mode] = cleanCount(r.score);
  return { xp, save: { played: save.played + 1, answered: cleanCount(save.answered + r.answered), correct: cleanCount(save.correct + r.correct), bestStreak: Math.max(save.bestStreak, r.bestStreak), best, mastery, day: today, xpToday: fresh + xp, climb: Math.max(save.climb, Math.min(10, cleanCount(r.longest ?? 0))) } };
}

/** Two devices' saves: every counter and score is the larger one (nothing is lost, nothing is added twice); the XP paid today follows the later day. */
export function mergeQuizSave(a: QuizSave, b: QuizSave): QuizSave {
  const best: Record<string, number> = { ...a.best };
  for (const [k, v] of Object.entries(b.best)) best[k] = Math.max(best[k] ?? 0, v);
  const mastery: Record<string, [number, number]> = { ...a.mastery };
  for (const [k, v] of Object.entries(b.mastery)) { const p = mastery[k]; mastery[k] = !p ? v : p[0] > v[0] ? p : v[0] > p[0] ? v : [p[0], Math.max(p[1], v[1])]; }
  const day = a.day >= b.day ? a.day : b.day;
  const xpToday = Math.max(a.day === day ? a.xpToday : 0, b.day === day ? b.xpToday : 0);
  return { played: Math.max(a.played, b.played), answered: Math.max(a.answered, b.answered), correct: Math.max(a.correct, b.correct), bestStreak: Math.max(a.bestStreak, b.bestStreak), best, mastery, day, xpToday, climb: Math.max(a.climb, b.climb) };
}
