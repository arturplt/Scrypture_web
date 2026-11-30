import { rightAnswer } from './check';
import type { Answer, Question } from './types';

/** Name Them All: type the answers to a prompt one by one; the prompt is done when enough are found. */
export const LIVES = 3;
export type Named = 'new' | 'again' | 'wrong';

/** Questions that can be asked this way: every right answer is listed (or any dictionary word that fits the rule counts), and there are several. */
export const nameable = (q: Question): boolean => (q.answer.kind === 'set' && !!q.answer.closed && q.answer.valid.length >= 4) || q.answer.kind === 'word';

/** How many answers to find: all of a short list, or a share of a long one; words are open-ended, so a fixed number. */
export function targetFor(a: Answer, difficulty: number): number {
  if (a.kind === 'word') return 4 + Math.min(3, Math.floor(difficulty / 3));
  if (a.kind === 'set') return Math.min(a.valid.length, a.valid.length <= 7 ? a.valid.length : 5 + Math.min(4, difficulty));
  return 1;
}
/** Judge one typed answer against what is already named. */
export function name(a: Answer, input: string, got: ReadonlySet<string>): { result: Named; key?: string } {
  const k = rightAnswer(a, input);
  if (k === null) return { result: 'wrong' };
  return got.has(k) ? { result: 'again', key: k } : { result: 'new', key: k };
}
