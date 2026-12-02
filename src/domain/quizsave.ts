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
  /** Questions the player has challenged (newest first), and answers accepted from now on ("my answer is also right"), by question key */
  flags: Challenge[]; accept: Record<string, string[]>;
  /** Answers corrected on this device after a contest was confirmed, by prompt key: the answer to count as right for that question */
  fixes: Record<string, string>;
  /** The thinking course, per unit id: [lessons read, best unit quiz result in percent] */
  course: Record<string, [number, number]>;
  /** Word & Number: the level (1-12) reached in each game, by game id */
  wn: Record<string, number>;
}

/** A challenge: the question it is about (key, kind, text), what the quiz said, what the player answered, why it is disputed, and where it stands. */
export interface Challenge { /** key of the question's wording (not its options), under which a local fix is kept */ f?: number; k: number; t: string; p: string; a: string; m: string; v: 'also' | 'wrong' | 'unclear'; n: string; d: string; s: 'open' | 'checked' }
export const MAX_CHALLENGES = 40, MAX_ACCEPT = 60, MAX_FIXES = 40;
const VERDICTS = ['also', 'wrong', 'unclear'];
export const emptyQuizSave = (): QuizSave => ({ played: 0, answered: 0, correct: 0, bestStreak: 0, best: {}, mastery: {}, day: '', xpToday: 0, climb: 0, dayDone: '', dayScore: 0, streak: 0, flags: [], accept: {}, fixes: {}, course: {}, wn: {} });

const MAX_KEYS = 160, MAX_UNITS = 140, KEY_RE = /^[a-z0-9._-]{1,40}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function sanitizeQuizSave(raw: unknown): QuizSave {
  const s = emptyQuizSave();
  if (!isObj(raw)) return s;
  const out: QuizSave = { ...s, played: cleanCount(raw.played), answered: cleanCount(raw.answered), correct: cleanCount(raw.correct), bestStreak: cleanCount(raw.bestStreak),
    day: typeof raw.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.day) ? raw.day : '', xpToday: cleanCount(raw.xpToday), climb: Math.min(10, cleanCount(raw.climb)),
    dayDone: typeof raw.dayDone === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.dayDone) ? raw.dayDone : '', dayScore: cleanCount(raw.dayScore), streak: Math.min(36500, cleanCount(raw.streak)), flags: [], accept: {}, fixes: {}, course: {}, wn: {} };
  const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  if (Array.isArray(raw.flags)) for (const c of raw.flags.slice(0, MAX_CHALLENGES)) {
    if (!isObj(c) || !Number.isInteger(c.k) || !VERDICTS.includes(c.v as string) || !/^[a-z0-9._-]{1,60}$/.test(String(c.t))) continue;
    out.flags.push({ ...(Number.isInteger(c.f) ? { f: c.f as number } : {}), k: c.k as number, t: String(c.t), p: str(c.p, 140), a: str(c.a, 100), m: str(c.m, 80), v: c.v as Challenge['v'], n: str(c.n, 120), d: typeof c.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.d) ? c.d : '', s: c.s === 'checked' ? 'checked' : 'open' });
  }
  if (isObj(raw.accept)) for (const [k, v] of Object.entries(raw.accept).slice(0, MAX_ACCEPT)) if (/^\d{1,12}$/.test(k) && Array.isArray(v)) out.accept[k] = v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length < 60).slice(0, 4);
  if (isObj(raw.fixes)) for (const [k, v] of Object.entries(raw.fixes).slice(0, MAX_FIXES)) if (/^\d{1,12}$/.test(k) && typeof v === 'string' && v.trim() && v.length <= 80) out.fixes[k] = v.trim();
  if (isObj(raw.best)) for (const [k, v] of Object.entries(raw.best).slice(0, MAX_KEYS)) if (KEY_RE.test(k)) out.best[k] = cleanCount(v);
  if (isObj(raw.mastery)) for (const [k, v] of Object.entries(raw.mastery).slice(0, MAX_KEYS)) {
    if (!KEY_RE.test(k) || !Array.isArray(v)) continue;
    const a = cleanCount(v[0]), c = Math.min(a, cleanCount(v[1]));
    out.mastery[k] = [a, c];
  }
  if (isObj(raw.course)) for (const [k, v] of Object.entries(raw.course).slice(0, MAX_UNITS)) if (KEY_RE.test(k) && Array.isArray(v)) out.course[k] = [Math.min(30, cleanCount(v[0])), Math.min(100, cleanCount(v[1]))];
  if (isObj(raw.wn)) for (const [k, v] of Object.entries(raw.wn).slice(0, 16)) if (KEY_RE.test(k)) out.wn[k] = Math.max(1, Math.min(WN_MAX_LEVEL, cleanCount(v)));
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
  return r.answered > 0 && (r.correct >= 3 || !(['quick', 'last', 'nameall', 'chain'].includes(r.mode) || r.mode.startsWith('wn-'))) ? 1 : 0;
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
  const xp = Math.max(0, roundXp(r));   // (no daily cap: every finished round pays in full)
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
  return { xp, save: { played: save.played + 1, answered: cleanCount(save.answered + r.answered), correct: cleanCount(save.correct + r.correct), bestStreak: Math.max(save.bestStreak, r.bestStreak), best, mastery, day: today, xpToday: fresh + xp, climb: Math.max(save.climb, Math.min(10, cleanCount(r.longest ?? 0))), flags: save.flags, accept: save.accept, fixes: save.fixes, course: save.course, wn: save.wn, ...daily } };
}

/** Two devices' saves: every counter and score is the larger one (nothing is lost, nothing is added twice); the XP paid today follows the later day. */
export function mergeQuizSave(a: QuizSave, b: QuizSave): QuizSave {
  const best: Record<string, number> = { ...a.best };
  for (const [k, v] of Object.entries(b.best)) best[k] = Math.max(best[k] ?? 0, v);
  const mastery: Record<string, [number, number]> = { ...a.mastery };
  for (const [k, v] of Object.entries(b.mastery)) { const p = mastery[k]; mastery[k] = !p ? v : p[0] > v[0] ? p : v[0] > p[0] ? v : [p[0], Math.max(p[1], v[1])]; }
  const day = a.day >= b.day ? a.day : b.day;
  const xpToday = Math.max(a.day === day ? a.xpToday : 0, b.day === day ? b.xpToday : 0);
  return { played: Math.max(a.played, b.played), answered: Math.max(a.answered, b.answered), correct: Math.max(a.correct, b.correct), bestStreak: Math.max(a.bestStreak, b.bestStreak), best, mastery, day, xpToday, climb: Math.max(a.climb, b.climb), flags: mergeFlags(a.flags, b.flags), accept: mergeAccept(a.accept, b.accept), fixes: Object.fromEntries(Object.entries({ ...a.fixes, ...b.fixes }).slice(0, MAX_FIXES)), course: mergeCourse(a.course, b.course), wn: mergeWn(a.wn, b.wn), ...(a.dayDone > b.dayDone ? { dayDone: a.dayDone, dayScore: a.dayScore, streak: a.streak } : b.dayDone > a.dayDone ? { dayDone: b.dayDone, dayScore: b.dayScore, streak: b.streak } : { dayDone: a.dayDone, dayScore: Math.max(a.dayScore, b.dayScore), streak: Math.max(a.streak, b.streak) }) };
}

/** Word & Number levels of two devices: the higher one for each game. */
export function mergeWn(a: QuizSave['wn'], b: QuizSave['wn']): QuizSave['wn'] {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(out[k] ?? 1, v);
  return out;
}
/** Word & Number: the highest level reached in a game (it never goes down; where you start is your choice, see the start card). */
export const WN_MAX_LEVEL = 12;
export function setWnLevel(save: QuizSave, game: string, level: number): QuizSave {
  if (!KEY_RE.test(game) || (!(game in save.wn) && Object.keys(save.wn).length >= 16)) return save;
  const lv = Math.max(1, Math.min(WN_MAX_LEVEL, Math.floor(level)));
  const top = save.wn[game];
  if (top !== undefined ? top >= lv : lv <= 1) return save;
  return { ...save, wn: { ...save.wn, [game]: lv } };
}

/** Course progress of two devices: per unit, the most lessons read and the best result. */
export function mergeCourse(a: QuizSave['course'], b: QuizSave['course']): QuizSave['course'] {
  const out: QuizSave['course'] = { ...a };
  for (const [k, v] of Object.entries(b)) { const p = out[k]; out[k] = p ? [Math.max(p[0], v[0]), Math.max(p[1], v[1])] : v; }
  return out;
}
/** Units in the thinking course, and the pass mark for a unit quiz (percent). The course itself is in src/quiz/lore/curriculum.ts, whose test keeps these in step. */
export const COURSE_UNITS = 87, COURSE_PASS_PCT = 70;
/** How many course units have been passed. */
/** Units passed in the Thinking course (the Math course's units, `ma-...`, are counted apart). */
export const unitsPassed = (q?: Pick<QuizSave, 'course'>): number => Object.entries(q?.course ?? {}).filter(([k, c]) => !k.startsWith('ma-') && !k.startsWith('rh-') && c[1] >= COURSE_PASS_PCT).length;
/** Units passed in the Rhythm course (ids `rh-...`, see src/rhythm/course.ts). */
export const RHYTHM_UNITS = 12;
export const rhythmUnitsPassed = (q?: Pick<QuizSave, 'course'>): number => Object.entries(q?.course ?? {}).filter(([k, c]) => k.startsWith('rh-') && c[1] >= COURSE_PASS_PCT).length;
export const mathUnitsPassed = (q?: Pick<QuizSave, 'course'>): number => Object.entries(q?.course ?? {}).filter(([k, c]) => k.startsWith('ma-') && c[1] >= COURSE_PASS_PCT).length;
/** A lesson read: the unit's lessons-read count only goes up. `total` is how many lessons the unit has. */
export function readLesson(save: QuizSave, unit: string, index: number, total: number): QuizSave {
  if (!KEY_RE.test(unit) || (!(unit in save.course) && Object.keys(save.course).length >= MAX_UNITS)) return save;
  const [done, pct] = save.course[unit] ?? [0, 0];
  return { ...save, course: { ...save.course, [unit]: [Math.min(total, Math.max(done, index + 1)), pct] } };
}
/** A unit quiz finished: keeps the best result (percent). */
export function unitResult(save: QuizSave, unit: string, answered: number, correct: number): QuizSave {
  if (!KEY_RE.test(unit) || answered <= 0) return save;
  const [done, pct] = save.course[unit] ?? [0, 0];
  return { ...save, course: { ...save.course, [unit]: [done, Math.max(pct, Math.round((100 * Math.min(correct, answered)) / answered))] } };
}

// ---- challenges: disputing a question, and what comes of it

/** Two lists of challenges: one per question and verdict, a checked one stays checked, the newest first, at most MAX_CHALLENGES. */
function mergeFlags(a: Challenge[], b: Challenge[]): Challenge[] {
  const by = new Map<string, Challenge>();
  for (const c of [...a, ...b]) { const key = `${c.k}/${c.v}`, old = by.get(key); by.set(key, !old ? c : { ...(c.d >= old.d ? c : old), s: c.s === 'checked' || old.s === 'checked' ? 'checked' : 'open' }); }
  return [...by.values()].sort((x, y) => (x.d < y.d ? 1 : x.d > y.d ? -1 : 0)).slice(0, MAX_CHALLENGES);
}
function mergeAccept(a: QuizSave['accept'], b: QuizSave['accept']): QuizSave['accept'] {
  const out: QuizSave['accept'] = {};
  for (const [k, v] of [...Object.entries(a), ...Object.entries(b)].slice(0, MAX_ACCEPT * 2)) if (Object.keys(out).length < MAX_ACCEPT || k in out) out[k] = [...new Set([...(out[k] ?? []), ...v])].slice(0, 4);
  return out;
}

/** Record a challenge (a repeat on the same question and verdict replaces the old one); `accept` is an answer to count as right from now on. */
export function addChallenge(save: QuizSave, c: Omit<Challenge, 'd' | 's'>, today: string, accept?: string): QuizSave {
  const flags = [{ ...c, d: today, s: 'open' as const }, ...save.flags.filter(x => !(x.k === c.k && x.v === c.v))].slice(0, MAX_CHALLENGES);
  const cur = save.accept[String(c.k)] ?? [], hasRoom = String(c.k) in save.accept || Object.keys(save.accept).length < MAX_ACCEPT;
  return { ...save, flags, accept: accept && hasRoom && accept.length < 60 ? { ...save.accept, [String(c.k)]: [...new Set([...cur, accept])].slice(0, 4) } : save.accept };
}
/** Mark a challenge checked (researched), reopen it, or delete it (`null`); `key` is the question key and verdict. */
export function setChallenge(save: QuizSave, k: number, v: Challenge['v'], to: 'checked' | 'open' | null): QuizSave {
  return { ...save, flags: to === null ? save.flags.filter(x => !(x.k === k && x.v === v)) : save.flags.map(x => (x.k === k && x.v === v ? { ...x, s: to } : x)) };
}
export const clearChecked = (save: QuizSave): QuizSave => ({ ...save, flags: save.flags.filter(x => x.s !== 'checked') });
/** The text of the open challenges, one line each, for pasting into a note or a message about what to fix. */
export const challengeReport = (flags: readonly Challenge[]): string =>
  flags.filter(c => c.s === 'open').map(c => `[${c.v}] ${c.t} | ${c.p} | quiz: ${c.a} | me: ${c.m || '-'}${c.n ? ` | ${c.n}` : ''}`).join('\n');

/** Keep (or, with null, take back) a local fix: the corrected answer for the question with this wording. The contest it came from is marked checked. */
export function setFix(save: QuizSave, f: number, answer: string | null): QuizSave {
  const key = String(f), fixes = { ...save.fixes };
  if (answer === null || !answer.trim()) delete fixes[key];
  else if (key in fixes || Object.keys(fixes).length < MAX_FIXES) fixes[key] = answer.trim().slice(0, 80);
  else return save;
  const flags = answer === null ? save.flags : save.flags.map(c => (c.f === f && c.v !== 'also' ? { ...c, s: 'checked' as const } : c));
  return { ...save, fixes, flags };
}
