import { rightAnswer } from './check';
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

export interface Session {
  mode: ModeId; seed: string; base: number;
  /** the questions this session draws from (a topic) */
  templates: readonly Template[];
  /** kinds you miss are chosen more often (see masteryWeights); none for the Daily Challenge, which is the same for everyone */
  weights?: Record<string, number>;
  /** questions asked so far (the current one included) */
  index: number;
  q: Question | null;
  /** Don't Match Bóbr: the answer he committed to before you typed yours */
  bobrPick: string | null;
  score: number; streak: number; bestStreak: number; correct: number; answered: number; lives: number;
  recent: string[];
  /** keys of the questions already asked: none is asked again while others are left */
  seen: number[];
  /** per template: [asked, right], for the mastery save */
  tally: Record<string, [number, number]>;
  over: boolean;
}
export type Verdict = 'right' | 'wrong' | 'matched';

export function startSession(mode: ModeId, seed: string, base: number, templates: readonly Template[] = TEMPLATES, seen: number[] = [], weights?: Record<string, number>): Session {
  return next({ mode, seed, base: Math.max(0, Math.min(9, base)), templates, weights, index: 0, q: null, bobrPick: null, score: 0, streak: 0, bestStreak: 0, correct: 0, answered: 0, lives: modeOf(mode).lives, recent: [], seen: seen.slice(-SEEN_MAX), tally: {}, over: false });
}

/** Deal the next question (the difficulty creeps up every few questions; the same kind never comes twice in a row). */
export function next(s: Session): Session {
  const m = modeOf(s.mode), d = Math.min(9, s.base + Math.floor(s.index / 4)), seed = `${s.seed}#${s.index}`;
  const fits = (x: Question) => !m.dont || (candidates(x.answer)?.length ?? 0) >= 2;
  let q: Question, seen = s.seen;
  try { q = generate(seed, d, { templates: s.templates, weights: s.weights, avoid: s.recent.slice(-3), need: x => fits(x) && !seen.includes(questionKey(x)) }); }
  catch { seen = []; q = generate(seed, d, { templates: s.templates, weights: s.weights, avoid: s.recent.slice(-3), need: fits }); }   // everything on offer has been asked: start the pool over
  // committed before any answer is typed: a pure function of the seed and the question
  const cands = m.dont ? candidates(q.answer) : null, pick = cands ? cands[hashSeed(`${seed}|bobr`) % cands.length] : null;
  return { ...s, index: s.index + 1, q, bobrPick: pick, recent: [...s.recent, q.templateId].slice(-6), seen: [...seen, questionKey(q)].slice(-SEEN_MAX) };
}

/** Points: more for harder questions, and a bonus for a streak (at most 5 extra). */
export const pointsFor = (difficulty: number, streak: number) => 10 + difficulty * 2 + Math.min(5, streak);

export function submit(s: Session, input: string): { s: Session; verdict: Verdict } {
  if (!s.q || s.over) return { s, verdict: 'wrong' };
  const m = modeOf(s.mode), q = s.q;
  const mine = rightAnswer(q.answer, input), valid = mine !== null;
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
/** Time ran out (Quickfire) or the player stopped. */
export const finish = (s: Session): Session => ({ ...s, over: true });

/** What the player answered, as text (the same shape as the right answer's text). */
export function mineText(a: Answer, input: string): string {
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
  if (a.kind === 'multi') return a.correct.map(i => a.options[i]).join(', ');
  if (a.kind === 'order') return a.correct.map(i => a.items[i]).join(' > ');
  if (a.kind === 'match') return a.left.map((l, i) => `${l} = ${a.right[a.pairs[i]]}`).join('; ');
  return a.kind === 'choice' ? a.options[a.correct] : a.kind === 'number' ? String(a.value) : a.kind === 'word' ? a.sample.slice(0, 4).join(', ') : a.valid.slice(0, 4).map(v => a.show?.[v] ?? v).join(', ');
}
