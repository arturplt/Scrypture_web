import { describe, expect, it } from 'vitest';
import { barOf, makeDictation, makeSpot, pulseBar, scoreDictation, twoHands } from './ear';
import { GROOVES, grooveById } from './patterns';
import { barProblem } from './bars';

const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };

describe('dictation', () => {
  it('a bar sits on the answer grid and scores right, missed and extra', () => {
    for (const lv of [1, 4, 9]) {
      const d = makeDictation(grooveById('rock'), lv, seq(0.2, 0.7, 0.4, 0.9));
      expect(d.cells).toBe(16 / d.grid); expect(d.onsets.every(s => s % d.grid === 0)).toBe(true);
    }
    const d = makeDictation(grooveById('rock'), 1, seq(0.5, 0.3));
    const cells = d.onsets.map(s => s / d.grid);
    expect(scoreDictation(d, new Set(cells)).pct).toBe(100);
    expect(scoreDictation(d, new Set()).pct).toBe(0);
    const wrong = scoreDictation(d, new Set([...cells.slice(1), (cells[cells.length - 1] + 1) % d.cells === cells[0] ? 3 : 15]));
    expect(wrong.missed).toEqual([cells[0]]); expect(wrong.pct).toBeLessThan(100);
  });
});

describe('spot the difference', () => {
  it('is the same half the time, and otherwise differs by exactly one note', () => {
    const g = grooveById('rock');
    let same = 0, diff = 0;
    for (let i = 0; i < 200; i++) {
      const s = makeSpot(g, 1 + (i % 12), Math.random);
      if (s.same) { same++; expect(s.b).toEqual(s.a); }
      else { diff++; expect(s.b).not.toEqual(s.a); expect(s.change).toBeTruthy(); expect(Math.abs(s.b.length - s.a.length)).toBeLessThanOrEqual(1); expect(new Set(s.b).size).toBe(s.b.length); }
    }
    expect(same).toBeGreaterThan(50); expect(diff).toBeGreaterThan(50);
  });
});

describe('bars made from grooves', () => {
  it('pulse bars and two-hand bars are well formed for every groove', () => {
    for (const g of GROOVES) {
      expect(barProblem(pulseBar(g), g.steps), g.id).toBe('');
      const t = twoHands(g);
      if (t) { expect(barProblem(t.left, g.steps), g.id).toBe(''); expect(barProblem(t.right, g.steps), g.id).toBe(''); }
      expect(barProblem(barOf(g, 5, [0]), g.steps), g.id).toBe('');
    }
    expect(pulseBar(grooveById('rock'))).toBe('x---x---x---x---');
    expect(pulseBar(grooveById('jig'))).toBe('x-----x-----');
  });
});
