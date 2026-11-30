import { describe, expect, it } from 'vitest';
import { currentWord, parseWordList, suggest } from './predict';

const l = parseWordList(['cat', 'catch', 'category', 'cattle', 'dog', 'program', 'programme', 'progress', 'project'].join('\n') + '\n\ncatalyst\ncatamaran\nprogrammer\n');

describe('word prediction', () => {
  it('finds the current word before the caret', () => {
    expect(currentWord('buy mil', 7)).toBe('mil'); expect(currentWord('buy milk', 4)).toBe(''); expect(currentWord('ab-cd', 5)).toBe('cd'); expect(currentWord('', 0)).toBe('');
  });
  it('offers shorter well-known words first, then the rest, never the word itself', () => {
    expect(suggest('ca', 3, l)).toEqual(['cat', 'catch', 'cattle']);
    expect(suggest('cat', 3, l)).toEqual(['catch', 'cattle', 'category']);
    expect(suggest('prog', 4, l)).toEqual(['program', 'progress', 'programme', 'programmer']);
    expect(suggest('catal', 3, l)).toEqual(['catalyst']);
  });
  it('needs two letters, copes with no list and no match, and keeps capitals', () => {
    expect(suggest('c', 3, l)).toEqual([]); expect(suggest('zz', 3, l)).toEqual([]); expect(suggest('ca', 3, null)).toEqual([]);
    expect(suggest('Ca', 2, l)).toEqual(['Cat', 'Catch']); expect(suggest('CA', 1, l)).toEqual(['CAT']);
  });
});
