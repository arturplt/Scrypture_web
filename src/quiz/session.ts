import { canon, rightAnswer } from './check';
import { distKm } from './geomath';
import { nameOf } from './geo';
import { generate } from './generate';
import { hashSeed } from './rng';
import { TEMPLATES } from './generate';
import type { Answer, Question, Template } from './types';

export type ModeId = 'classic' | 'last' | 'quick' | 'dont' | 'daily' | 'review';
export interface Mode { id: ModeId; rounds: number | null; lives: number; /** time limit in ms, null = untimed (timers are an option, never needed to learn) */ timeMs: number | null; dont: boolean }
/** The answers Bóbr can commit to: every right answer of a set, or the common examples of a word rule. */
export const candidates = (a: Answer): string[] | null => (a.kind === 'set' ? a.valid : a.kind === 'word' ? a.sample : null);
export const MODES: Mode[] = [
  { id: 'classic', rounds: 10, lives: 99, timeMs: null, dont: false },
  { id: 'last', rounds: null, lives: 1, timeMs: null, dont: false },
  { id: 'quick', rounds: null, lives: 99, timeMs: 60_000, dont: false },
  { id: 'dont', rounds: null, lives: 1, timeMs: null, dont: true },
  { id: 'daily', rounds: 10, lives: 99, timeMs: null, dont: false },
  { id: 'review', rounds: 10, lives: 99, timeMs: null, dont: false },
];
export const modeOf = (id: ModeId): Mode => MODES.find(m => m.id === id) ?? MODES[0];

/** What makes two questions the same: the words asked, the picture shown and (for a choice) the options on offer. */
export const questionKey = (q: Question): number => hashSeed(`${q.prompt}|${q.stimulus?.id ?? ''}|${q.answer.kind === 'choice' ? [...q.answer.options].sort().join(',') : ''}`);
/** How many asked questions are remembered (in a session, and across rounds). */
export const SEEN_MAX = 400;
/** How many asked subjects are remembered across rounds, and how many different questions are looked at to deal one that has not been asked for longest. */
export const SUBJECTS_MAX = 1500, CANDIDATES = 5;
/** What a question is about: the template's own subject, or else its right answer (or its wording). Asking about the same thing in another form counts. */
export function subjectOf(q: Question): number {
  const a = q.answer;
  const text = q.subject ?? (a.kind === 'choice' ? a.options[a.correct] : a.kind === 'set' ? a.valid[0] : a.kind === 'country' ? a.target : a.kind === 'pin' ? a.label : a.kind === 'match' ? [...a.left].sort().join(',') : a.kind === 'multi' ? a.correct.map(i => a.options[i]).sort().join(',') : q.prompt);
  return hashSeed(`s|${canon(text)}`);
}
/** The key of a question's wording (and picture), without its options: a local fix is kept under it. */
export const promptKey = (q: Question): number => hashSeed(`${q.prompt}|${q.stimulus?.id ?? ''}`);

/**
 * A fix the player made after a contest was confirmed: the question's answer becomes the corrected one, if this kind of question can take it
 * (a choice needs the corrected answer among its options; a single typed answer is replaced; a list of answers gets one more; a number is replaced).
 */
export function applyFix(q: Question, fixes: Readonly<Record<string, string>> | undefined): Question {
  const fix = fixes?.[String(promptKey(q))];
  if (!fix) return q;
  const a = q.answer, note = `Corrected on this device: ${fix}.`;
  if (a.kind === 'choice') { const i = a.options.findIndex(o => canon(o) === canon(fix)); return i < 0 ? q : { ...q, answer: { ...a, correct: i }, explanation: note }; }
  if (a.kind === 'number') { const n = Number(canon(fix)); return Number.isFinite(n) ? { ...q, answer: { ...a, value: n }, explanation: note } : q; }
  if (a.kind === 'set') {
    const c = canon(fix);
    return a.valid.length === 1 ? { ...q, answer: { ...a, valid: [c], show: { [c]: fix }, alias: {}, closed: false }, explanation: note } : { ...q, answer: { ...a, valid: a.valid.includes(c) ? a.valid : [...a.valid, c], show: { ...a.show, [c]: fix }, closed: false }, explanation: q.explanation };
  }
  return q;
}

export interface Session {
  mode: ModeId; seed: string; base: number;
  /** the questions this session draws from (a topic) */
  templates: readonly Template[];
  /** kinds you miss are chosen more often (see masteryWeights); none for the Daily Challenge, which is the same for everyone */
  weights?: Record<string, number>;
  /** answers the player corrected on this device (see applyFix) */
  fixes?: Record<string, string>;
  /** questions asked so far (the current one included) */
  index: number;
  q: Question | null;
  /** Don't Match Bóbr: the answer he committed to before you typed yours */
  bobrPick: string | null;
  score: number; streak: number; bestStreak: number; correct: number; answered: number; lives: number;
  recent: string[];
  /** the question whose miss was taken back (see forgive) */
  forgave?: number;
  /** keys of the questions already asked: none is asked again while others are left */
  seen: number[];
  /** the subjects asked so far, oldest first (kept across rounds, not in the Daily Challenge, which is the same for everyone): a new question is chosen from a few for the subject asked longest ago */
  subjects: number[];
  /** per template: [asked, right], for the mastery save */
  tally: Record<string, [number, number]>;
  over: boolean;
}
export type Verdict = 'right' | 'wrong' | 'matched';

export function startSession(mode: ModeId, seed: string, base: number, templates: readonly Template[] = TEMPLATES, seen: number[] = [], weights?: Record<string, number>, fixes?: Record<string, string>, subjects: number[] = []): Session {
  return next({ mode, seed, base: Math.max(0, Math.min(9, base)), templates, weights, fixes, index: 0, q: null, bobrPick: null, score: 0, streak: 0, bestStreak: 0, correct: 0, answered: 0, lives: modeOf(mode).lives, recent: [], seen: seen.slice(-SEEN_MAX), subjects: mode === 'daily' ? [] : subjects.slice(-SUBJECTS_MAX), tally: {}, over: false });
}

/** Deal the next question (the difficulty creeps up every few questions; the same kind never comes twice in a row). */
export function next(s: Session): Session {
  const m = modeOf(s.mode), d = Math.min(9, s.base + Math.floor(s.index / 4)), seed = `${s.seed}#${s.index}`;
  // what is not dealt again right away: the last three kinds; in the Daily Challenge no kind twice, and no topic twice running, so the ten questions of the day are all different
  const domain = new Map(s.templates.map(t => [t.id, t.domain])), lastTopics = new Set(s.recent.slice(-1).map(id => domain.get(id)));
  const avoid = s.mode === 'daily' ? s.templates.filter(t => s.recent.includes(t.id) || lastTopics.has(t.domain)).map(t => t.id) : s.recent.slice(-3);
  const fits = (x: Question) => !m.dont || (candidates(x.answer)?.length ?? 0) >= 2;
  let seen = s.seen;
  const deal = (sd: string): Question => {
    try { return applyFix(generate(sd, d, { templates: s.templates, weights: s.weights, avoid, need: x => fits(x) && !seen.includes(questionKey(x)) }), s.fixes); }
    catch { seen = []; return applyFix(generate(sd, d, { templates: s.templates, weights: s.weights, avoid, need: fits }), s.fixes); }   // everything on offer has been asked: start the pool over
  };
  // a few questions are dealt and the one whose subject was asked longest ago (or never) is kept: what you have answered comes up less often
  let q = deal(seed), rank = s.subjects.lastIndexOf(subjectOf(q));
  for (let k = 1; k < CANDIDATES && rank >= 0 && s.mode !== 'daily'; k++) {
    const c = deal(`${seed}~${k}`), cr = s.subjects.lastIndexOf(subjectOf(c));
    if (cr < rank) { q = c; rank = cr; }
  }
  // committed before any answer is typed: a pure function of the seed and the question
  const cands = m.dont ? candidates(q.answer) : null, pick = cands ? cands[hashSeed(`${seed}|bobr`) % cands.length] : null;
  return { ...s, index: s.index + 1, q, bobrPick: pick, recent: [...s.recent, q.templateId].slice(s.mode === 'daily' ? -12 : -6), seen: [...seen, questionKey(q)].slice(-SEEN_MAX), subjects: s.mode === 'daily' ? s.subjects : [...s.subjects, subjectOf(q)].slice(-SUBJECTS_MAX) };
}

/** Points: more for harder questions, and a bonus for a streak (at most 5 extra). */
export const pointsFor = (difficulty: number, streak: number) => 10 + difficulty * 2 + Math.min(5, streak);

export function submit(s: Session, input: string, accepted: readonly string[] = []): { s: Session; verdict: Verdict } {
  if (!s.q || s.over) return { s, verdict: 'wrong' };
  const m = modeOf(s.mode), q = s.q;
  // an answer the player once challenged and had accepted counts too (for a question of the same kind of text answer)
  const mine = rightAnswer(q.answer, input) ?? (accepted.length && accepted.includes(canon(input)) ? canon(input) : null), valid = mine !== null;
  const matched = valid && m.dont && s.bobrPick !== null && mine === s.bobrPick;   // the same answer as Bóbr loses (however it is spelled)
  const ok = valid && !matched;
  const streak = ok ? s.streak + 1 : 0, t = s.tally[q.templateId] ?? [0, 0];
  const lives = ok ? s.lives : s.lives - 1, answered = s.answered + 1;
  const done = lives <= 0 || (m.rounds !== null && answered >= m.rounds);
  return {
    verdict: ok ? 'right' : matched ? 'matched' : 'wrong',
    s: { ...s, streak, bestStreak: Math.max(s.bestStreak, streak), score: s.score + (ok ? pointsFor(q.difficulty, s.streak) : 0), correct: s.correct + (ok ? 1 : 0), answered, lives, tally: { ...s.tally, [q.templateId]: [t[0] + 1, t[1] + (ok ? 1 : 0)] }, over: done },
  };
}
/**
 * The player challenged the last answer and was right ("my answer is also right"): take the miss back. It counts as right (the life, the
 * streak and the points), once per question. A game that ended on that miss carries on.
 */
export function forgive(s: Session): Session {
  const q = s.q, m = modeOf(s.mode);
  if (!q || s.forgave === questionKey(q)) return s;
  const t = s.tally[q.templateId] ?? [0, 0];
  if (t[1] >= t[0]) return s;
  const lives = Math.min(m.lives, s.lives + 1), streak = s.streak + 1, answered = s.answered;
  const over = lives <= 0 || (m.rounds !== null && answered >= m.rounds);
  return { ...s, lives, streak, bestStreak: Math.max(s.bestStreak, streak), correct: s.correct + 1, score: s.score + pointsFor(q.difficulty, 0), tally: { ...s.tally, [q.templateId]: [t[0], t[1] + 1] }, forgave: questionKey(q), over };
}

/** Time ran out (Quickfire) or the player stopped. */
export const finish = (s: Session): Session => ({ ...s, over: true });

/** What the player answered, as text (the same shape as the right answer's text). */
export function mineText(a: Answer, input: string): string {
  if (a.kind === 'country') return nameOf(input.trim()) ?? input.trim();
  if (a.kind === 'pin') { const p = input.split(',').map(Number); return p.length === 2 && p.every(Number.isFinite) ? `${Math.round(distKm(p[0], p[1], a.lat, a.lon)).toLocaleString('en')} km away` : ''; }
  const n = input.split(',').map(x => Number(x.trim()));
  if (a.kind === 'choice') return a.options[Number(input)] ?? '';
  if (a.kind === 'multi') return n.map(i => a.options[i]).filter(Boolean).join(', ');
  if (a.kind === 'order') return n.map(i => a.items[i]).filter(Boolean).join(' > ');
  if (a.kind === 'match') return a.left.map((l, i) => `${l} = ${a.right[n[i]] ?? '?'}`).join('; ');
  return input.trim();
}

/** The text to show as the right answer. */
export function answerText(q: Question): string {
  const a = q.answer;
  if (a.kind === 'country') return a.name;
  if (a.kind === 'pin') return a.label;
  if (a.kind === 'multi') return a.correct.map(i => a.options[i]).join(', ');
  if (a.kind === 'order') return a.correct.map(i => a.items[i]).join(' > ');
  if (a.kind === 'match') return a.left.map((l, i) => `${l} = ${a.right[a.pairs[i]]}`).join('; ');
  return a.kind === 'choice' ? a.options[a.correct] : a.kind === 'number' ? String(a.value) : a.kind === 'word' ? a.sample.slice(0, 4).join(', ') : a.valid.slice(0, 4).map(v => a.show?.[v] ?? v).join(', ');
}
