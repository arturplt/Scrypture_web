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
  /** Daily Challenge: the last UTC day it was finished (YYYY-MM-DD), the score that day, and how many days in a row */
  dayDone: string; dayScore: number; streak: number;
}
export const emptyQuizSave = (): QuizSave => ({ played: 0, answered: 0, correct: 0, bestStreak: 0, best: {}, mastery: {}, day: '', xpToday: 0, climb: 0, dayDone: '', dayScore: 0, streak: 0 });

/** Most XP a round of questions can pay in a day: asking the same sums over and over is not a way to level up. */
export const QUIZ_XP_DAY_CAP = 30;
const MAX_KEYS = 60, KEY_RE = /^[a-z0-9._-]{1,40}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function sanitizeQuizSave(raw: unknown): QuizSave {
  const s = emptyQuizSave();
  if (!isObj(raw)) return s;
  const out: QuizSave = { ...s, played: cleanCount(raw.played), answered: cleanCount(raw.answered), correct: cleanCount(raw.correct), bestStreak: cleanCount(raw.bestStreak),
    day: typeof raw.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.day) ? raw.day : '', xpToday: Math.min(QUIZ_XP_DAY_CAP, cleanCount(raw.xpToday)), climb: Math.min(10, cleanCount(raw.climb)),
    dayDone: typeof raw.dayDone === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.dayDone) ? raw.dayDone : '', dayScore: cleanCount(raw.dayScore), streak: Math.min(36500, cleanCount(raw.streak)) };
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
 * Mind points for finishing a game. Word Climb gives 1 for every word solved. Quickfire, Last Stand, Name Them All and Category Chain end easily
 * (time, or a few misses), so they give their 1 only from 3 right answers; the other modes give 1 for any finished game.
 */
export const finishMind = (r: Pick<RoundResult, 'mode' | 'answered' | 'correct'>): number => {
  if (r.mode === 'wordle') return Math.max(0, r.correct);
  return r.answered > 0 && (r.correct >= 3 || !['quick', 'last', 'nameall', 'chain'].includes(r.mode)) ? 1 : 0;
};

/** Fold a finished round into the save; returns the new save and the XP that is paid (after the daily cap). */
export const DAILY_QUESTIONS = 10;
const DAY_MS = 86_400_000;
/** The UTC day before this one. */
export const dayBefore = (utc: string) => new Date(Date.parse(`${utc}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);

/**
 * Weights for choosing the next kind of question: kinds you miss come up more often. A kind with fewer than 2 answers has no say yet.
 * `strength` 0 = no preference; 1 = up to twice as likely for a kind that is always missed; 4 = up to five times (Practise mistakes).
 */
export function masteryWeights(mastery: QuizSave['mastery'], strength: number): Record<string, number> {
  const w: Record<string, number> = {};
  for (const [k, [asked, right]] of Object.entries(mastery)) if (asked >= 2) w[k] = 1 + strength * (1 - right / asked);
  return w;
}

/** Fold a finished round into the save, `utc` being the UTC day for the Daily Challenge (a full 10 questions finishes it for the day). */
export function applyRound(save: QuizSave, r: RoundResult, today: string, utc: string = today): { save: QuizSave; xp: number } {
  const fresh = save.day === today ? save.xpToday : 0;
  const xp = Math.max(0, Math.min(roundXp(r), QUIZ_XP_DAY_CAP - fresh));
  const mastery = { ...save.mastery };
  for (const [k, [a, c]] of Object.entries(r.tally)) {
    if (!KEY_RE.test(k) || (!(k in mastery) && Object.keys(mastery).length >= MAX_KEYS)) continue;
    const [pa, pc] = mastery[k] ?? [0, 0];
    mastery[k] = [cleanCount(pa + a), cleanCount(pc + c)];
  }
  // the Daily Challenge: once a day counts toward the streak (a day missed starts it over); playing it again that day only improves the day's score
  let daily: Pick<QuizSave, 'dayDone' | 'dayScore' | 'streak'> = { dayDone: save.dayDone, dayScore: save.dayScore, streak: save.streak };
  if (r.mode === 'daily' && r.answered >= DAILY_QUESTIONS) {
    daily = save.dayDone === utc ? { dayDone: utc, dayScore: Math.max(save.dayScore, r.score), streak: save.streak }
      : { dayDone: utc, dayScore: r.score, streak: save.dayDone === dayBefore(utc) ? Math.min(36500, save.streak + 1) : 1 };
  }
  const best = { ...save.best };
  if (KEY_RE.test(r.mode) && r.score > (best[r.mode] ?? 0)) best[r.mode] = cleanCount(r.score);
  return { xp, save: { played: save.played + 1, answered: cleanCount(save.answered + r.answered), correct: cleanCount(save.correct + r.correct), bestStreak: Math.max(save.bestStreak, r.bestStreak), best, mastery, day: today, xpToday: fresh + xp, climb: Math.max(save.climb, Math.min(10, cleanCount(r.longest ?? 0))), ...daily } };
}

/** Two devices' saves: every counter and score is the larger one (nothing is lost, nothing is added twice); the XP paid today follows the later day. */
export function mergeQuizSave(a: QuizSave, b: QuizSave): QuizSave {
  const best: Record<string, number> = { ...a.best };
  for (const [k, v] of Object.entries(b.best)) best[k] = Math.max(best[k] ?? 0, v);
  const mastery: Record<string, [number, number]> = { ...a.mastery };
  for (const [k, v] of Object.entries(b.mastery)) { const p = mastery[k]; mastery[k] = !p ? v : p[0] > v[0] ? p : v[0] > p[0] ? v : [p[0], Math.max(p[1], v[1])]; }
  const day = a.day >= b.day ? a.day : b.day;
  const xpToday = Math.max(a.day === day ? a.xpToday : 0, b.day === day ? b.xpToday : 0);
  return { played: Math.max(a.played, b.played), answered: Math.max(a.answered, b.answered), correct: Math.max(a.correct, b.correct), bestStreak: Math.max(a.bestStreak, b.bestStreak), best, mastery, day, xpToday, climb: Math.max(a.climb, b.climb), ...(a.dayDone > b.dayDone ? { dayDone: a.dayDone, dayScore: a.dayScore, streak: a.streak } : b.dayDone > a.dayDone ? { dayDone: b.dayDone, dayScore: b.dayScore, streak: b.streak } : { dayDone: a.dayDone, dayScore: Math.max(a.dayScore, b.dayScore), streak: Math.max(a.streak, b.streak) }) };
}
