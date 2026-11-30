import { expect } from 'vitest';
import { isRight } from './check';
import type { Answer } from './types';

const perm = (xs: number[], n: number) => xs.length === n && new Set(xs).size === n && xs.every(i => Number.isInteger(i) && i >= 0 && i < n);

/** Shared fairness checks for the tick-all, order and match answers. */
export function checkTapAnswer(a: Answer) {
  if (a.kind === 'multi') {
    expect(new Set(a.options).size).toBe(a.options.length); expect(a.options.length).toBeGreaterThanOrEqual(5);
    expect(new Set(a.correct).size).toBe(a.correct.length); expect(a.correct.length).toBeGreaterThanOrEqual(1); expect(a.correct.length).toBeLessThanOrEqual(a.options.length - 2);   // never all, never nearly all
    a.correct.forEach(i => expect(i >= 0 && i < a.options.length).toBe(true));
    expect(isRight(a, [...a.correct].reverse().join(','))).toBe(true);   // order of ticking does not matter
    expect(isRight(a, a.correct.slice(1).join(','))).toBe(false); expect(isRight(a, [...a.correct, ...a.options.map((_, i) => i).filter(i => !a.correct.includes(i)).slice(0, 1)].join(','))).toBe(false); expect(isRight(a, '')).toBe(false); expect(isRight(a, 'x')).toBe(false);
  } else if (a.kind === 'order') {
    expect(new Set(a.items).size).toBe(a.items.length); expect(perm(a.correct, a.items.length)).toBe(true);
    expect(isRight(a, a.correct.join(','))).toBe(true); expect(isRight(a, [...a.correct].reverse().join(','))).toBe(a.items.length < 2);   // (a reversed order of 4+ items is a different order)
    expect(isRight(a, a.correct.slice(0, -1).join(','))).toBe(false); expect(isRight(a, '9,9,9,9')).toBe(false);
  } else if (a.kind === 'match') {
    expect(new Set(a.left).size).toBe(a.left.length); expect(new Set(a.right).size).toBe(a.right.length); expect(a.left).toHaveLength(a.right.length);
    expect(perm(a.pairs, a.right.length)).toBe(true);
    expect(isRight(a, a.pairs.join(','))).toBe(true); expect(isRight(a, [...a.pairs].reverse().join(','))).toBe(a.pairs.every((p, i) => p === a.pairs[a.pairs.length - 1 - i]));
    if (a.leftFlags) expect(a.leftFlags).toHaveLength(a.left.length); if (a.rightFlags) expect(a.rightFlags).toHaveLength(a.right.length);
  }
}
