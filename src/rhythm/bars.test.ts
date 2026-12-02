import { describe, expect, it } from 'vitest';
import { barFromOnsets, barProblem, parseBar, restsOf } from './bars';

describe('bars', () => {
  it('parses onsets and durations', () => {
    expect(parseBar('x---x-------....')).toEqual({ steps: 16, onsets: [0, 4], durs: [4, 8] });
    expect(parseBar('xx-.x')).toEqual({ steps: 5, onsets: [0, 1, 4], durs: [1, 2, 1] });
  });
  it('finds rests', () => { expect(restsOf('x---....x-..')).toEqual([[4, 4], [10, 2]]); });
  it('reports problems', () => {
    expect(barProblem('x---x---x---x---', 16)).toBe('');
    expect(barProblem('x---', 16)).toMatch(/length/);
    expect(barProblem('x.-', 3)).toMatch(/dangling/);
    expect(barProblem('-x', 2)).toMatch(/dangling/);
    expect(barProblem('xa', 2)).toMatch(/only/);
  });
  it('makes a bar from note starts, with rests in the unhit slots', () => {
    expect(barFromOnsets([0, 8], 16, 4)).toBe('x---....x---....');
    expect(barFromOnsets([0, 2], 16, 4)).toBe('x-x---..........');
  });
});
