import { describe, expect, it } from 'vitest';
import wordsRaw from '../../public/quiz/words/words.txt?raw';
import { CHANCES, keyMarks, lengthOf, markGuess, newRound, pickSecret, play, roundPoints, unlockedStart } from './wordclimb';
import { parseWords } from './words';

const s = (m: string[]) => m.map(x => x[0]).join('');

describe('marking a guess', () => {
  it('marks right place, wrong place and absent letters', () => { expect(s(markGuess('apple', 'paper'))).toBe('nnhnm'); });
  it('counts repeated letters properly', () => {
    expect(s(markGuess('abbey', 'babes'))).toBe('nnhhm');   // b b: first b near, second hit
    expect(s(markGuess('hello', 'llama'))).toBe('nnmmm');   // only two l in the guess, both in hello
    expect(s(markGuess('crane', 'crane'))).toBe('hhhhh');
    expect(s(markGuess('geese', 'eerie'))).toBe('nhmmh');   // the secret has three e: two of the three guessed e are hits, the third is near
    expect(s(markGuess('allow', 'llama'))).toBe('nhnmm');
  });
});

describe('a round', () => {
  const words = new Set(['crane', 'trace', 'react', 'slate', 'great']);
  const known = (w: string) => words.has(w);
  it('is won by the secret, lost after the last chance, and refuses bad guesses for free', () => {
    let r = newRound(5, 'react');
    expect(play(r, 'cat', known).error).toBe('short'); expect(play(r, 'zzzzz', known).error).toBe('unknown'); expect(play(r, 'zzzzz', known).round.guesses).toHaveLength(0);
    r = play(r, 'CRANE', known).round; expect(r.status).toBe('play'); expect(r.guesses).toEqual(['crane']);
    r = play(r, 'react', known).round; expect(r.status).toBe('won'); expect(play(r, 'crane', known).error).toBe('over');
    let l = newRound(5, 'react');
    for (let i = 0; i < CHANCES; i++) l = play(l, 'crane', known).round;
    expect(l.status).toBe('lost'); expect(l.guesses).toHaveLength(5);
  });
  it('shows what is known about each letter', () => {
    let r = newRound(5, 'react'); r = play(r, 'trace', known).round;
    expect(keyMarks(r)).toMatchObject({ t: 'near', r: 'near', a: 'hit', c: 'hit', e: 'near' });
    r = play(r, 'react', known).round; expect(keyMarks(r).r).toBe('hit');
  });
  it('pays more for longer words and quicker wins', () => { expect(roundPoints(5, 1)).toBeGreaterThan(roundPoints(5, 4)); expect(roundPoints(6, 3)).toBeGreaterThan(roundPoints(5, 3)); });
  it('grows one letter per round up to 10', () => { expect([0, 1, 2, 6, 7, 20].map(n => lengthOf(n))).toEqual([4, 5, 6, 10, 10, 10]); });
  it('can start higher, once you have solved a word that long', () => {
    expect([0, 1, 3, 4].map(n => lengthOf(n, 7))).toEqual([7, 8, 10, 10]); expect(lengthOf(0, 2)).toBe(4); expect(lengthOf(0, 99)).toBe(10);
    expect([0, 3, 4, 6, 9, 10].map(unlockedStart)).toEqual([4, 4, 4, 6, 9, 10]);
  });
});

describe('secrets', () => {
  const d = parseWords(wordsRaw);
  it('are common words of the right length, seeded, and not repeated', () => {
    for (let len = 4; len <= 10; len++) {
      const w = pickSecret(d.common, len, `s${len}`)!;
      expect(w).toHaveLength(len); expect(d.common).toContain(w); expect(pickSecret(d.common, len, `s${len}`)).toBe(w);
      expect(pickSecret(d.common, len, `s${len}`, new Set([w]))).not.toBe(w);
    }
    expect(pickSecret(['abcd'], 4, 'x', new Set(['abcd']))).toBeNull();
  });
});
