import { describe, expect, it } from 'vitest';
import { applyBreakrite, emptyBreakriteSave, mergeBreakriteSave, sanitizeBreakriteSave } from './breakritesave';

const report = { level: 1, score: 500, end: 'cleared' as const, lives: 3, lost: false, maxChain: 4, maxBalls: 3 };

describe('breakrite save', () => {
  it('cleans rubbish', () => {
    expect(sanitizeBreakriteSave(null)).toEqual(emptyBreakriteSave());
    const s = sanitizeBreakriteSave({ unlocked: 99, highScore: -5, run: { level: 2, lives: 2, score: 10, board: '<x>' } });
    expect([s.unlocked, s.highScore, s.run]).toEqual([10, 0, null]);
    const run = { level: 2, lives: 2, score: 10, lost: true, board: '0120' };
    expect(sanitizeBreakriteSave({ run }).run).toEqual(run);
  });
  it('opens the next level and counts feats', () => {
    const s = applyBreakrite(emptyBreakriteSave(), report);
    expect([s.unlocked, s.cleared, s.perfect, s.highScore]).toEqual([2, 1, 1, 500]);
    expect(applyBreakrite(s, { ...report, lost: true, lives: 1 }).lastLife).toBe(1);
    expect(applyBreakrite(emptyBreakriteSave(), { ...report, end: 'over' }).unlocked).toBe(1);
    expect(applyBreakrite(emptyBreakriteSave(), { ...report, level: 10 }).unlocked).toBe(10);
  });
  it('merges bests, and a finished game stays finished', () => {
    const old = { ...emptyBreakriteSave(), highScore: 900, runAt: 1, run: { level: 1, lives: 1, score: 0, lost: false, board: '1' } };
    const newer = { ...emptyBreakriteSave(), unlocked: 4, runAt: 2 };
    const m = mergeBreakriteSave(old, newer);
    expect([m.highScore, m.unlocked, m.run]).toEqual([900, 4, null]);
  });
});
