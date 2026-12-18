import { describe, expect, it } from 'vitest';
import { ANIMAL_SPEED, newWalker, stepWalker } from './animals';

const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

describe('ambient animals', () => {
  it('stay in the room, walk and run at their own speeds, and rest between', () => {
    for (const kind of ['hare', 'fox', 'frog'] as const) {
      const r = rng(7), w = newWalker(95, r), speeds = new Set<number>();
      let moved = 0, idle = 0;
      for (let i = 0; i < 6000; i++) {   // 10 minutes at 10 Hz
        const was = w.x;
        stepWalker(w, kind, 0.1, 190, r);
        expect(w.x).toBeGreaterThanOrEqual(14 - 1e-9); expect(w.x).toBeLessThanOrEqual(190 - 14 + 1e-9);
        expect(Math.abs(w.x - was)).toBeLessThanOrEqual(ANIMAL_SPEED[kind].run * 0.1 + 1e-9);
        if (w.moving) { speeds.add(w.speed); moved++; } else idle++;
      }
      expect([...speeds].sort()).toEqual([ANIMAL_SPEED[kind].walk, ANIMAL_SPEED[kind].run].sort((a, b) => a - b).map(Number).sort());
      expect(moved).toBeGreaterThan(300); expect(idle).toBeGreaterThan(1000);
    }
  });
  it('faces the way it is going', () => {
    const r = rng(3), w = newWalker(95, r);
    for (let i = 0; i < 3000; i++) {
      const was = w.x; stepWalker(w, 'fox', 0.1, 190, r);
      if (w.x !== was) expect(Math.sign(w.x - was)).toBe(w.dir);
    }
  });
  it('is the same run for the same seed', () => {
    const run = () => { const r = rng(11), w = newWalker(50, r); for (let i = 0; i < 500; i++) stepWalker(w, 'hare', 0.1, 190, r); return w.x; };
    expect(run()).toBe(run());
  });
});
