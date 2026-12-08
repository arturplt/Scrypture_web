import { describe, expect, it } from 'vitest';
import { applyBreakrite, BREAKRITE_BALLS, BREAKRITE_PADDLES, emptyBreakriteSave, mergeBreakriteSave, sanitizeBreakriteSave, type BreakriteReport } from './breakritesave';

const report: BreakriteReport = { mode: 'classic', level: 1, score: 500, end: 'cleared', lives: 3, lost: false, maxChain: 4, maxBalls: 3, broken: 26 };
const rows = ['111111111111'];

describe('breakrite save', () => {
  it('cleans rubbish', () => {
    expect(sanitizeBreakriteSave(null)).toEqual(emptyBreakriteSave());
    const s = sanitizeBreakriteSave({ unlocked: 999, highScore: -5, run: { level: 2, lives: 2, board: '<x>' }, custom: [{ id: 'a', rows }, { id: 'b', rows: ['zz'] }], won: ['zen', 'zen', 'x'] });
    expect([s.unlocked, s.highScore, s.run, s.custom.length, s.won]).toEqual([70, 0, null, 1, ['zen']]);
    const run = { mode: 'endless' as const, level: 90, lives: 2, score: 10, lost: true, board: '0120', seed: 'q' };
    expect(sanitizeBreakriteSave({ run }).run).toEqual(run);
  });
  it('opens the next level and counts feats', () => {
    const s = applyBreakrite(emptyBreakriteSave(), report);
    expect([s.unlocked, s.cleared, s.perfect, s.highScore, s.bricks]).toEqual([2, 1, 1, 500, 26]);
    expect(applyBreakrite(s, { ...report, lost: true, lives: 1 }).lastLife).toBe(1);
    expect(applyBreakrite(emptyBreakriteSave(), { ...report, end: 'over' }).unlocked).toBe(1);
    expect(applyBreakrite(emptyBreakriteSave(), { ...report, level: 70 }).unlocked).toBe(70);
  });
  it('gives nothing for custom boards, only the win for zen, and one daily a day', () => {
    const s = emptyBreakriteSave();
    expect(applyBreakrite(s, { ...report, mode: 'custom' })).toBe(s);
    const z = applyBreakrite(s, { ...report, mode: 'zen' });
    expect([z.won, z.highScore, z.perfect]).toEqual([['zen'], 0, 0]);
    let d = applyBreakrite(s, { ...report, mode: 'daily', day: '2026-12-08' });
    d = applyBreakrite(d, { ...report, mode: 'daily', day: '2026-12-08' });
    expect(d.daily).toBe(1);
  });
  it('merges bests and custom levels; removals and a finished game stay', () => {
    const old = { ...emptyBreakriteSave(), highScore: 900, runAt: 1, run: { mode: 'classic' as const, level: 1, lives: 1, score: 0, lost: false, board: '1', seed: '' }, custom: [{ id: 'a', name: 'old', rows, at: 1 }, { id: 'b', name: 'b', rows, at: 1 }] };
    const newer = { ...emptyBreakriteSave(), unlocked: 4, runAt: 2, custom: [{ id: 'a', name: 'new', rows, at: 2 }], removed: ['b'] };
    const m = mergeBreakriteSave(old, newer);
    expect([m.highScore, m.unlocked, m.run, m.custom.map(c => c.name)]).toEqual([900, 4, null, ['new']]);
  });
  it('opens skins by progress', () => {
    const s = emptyBreakriteSave();
    expect([...BREAKRITE_PADDLES, ...BREAKRITE_BALLS].filter(k => k.unlocked(s)).map(k => k.id)).toEqual(['wood', 'pearl']);
  });
});
