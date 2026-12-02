import { describe, expect, it } from 'vitest';
import { applyRhythm, emptyRhythmSave, mergeRhythmSave, nextRhythmLevel, RHYTHM_DAILY_XP, rhythmXp, sanitizeRhythmSave, type RhythmRoundResult, type RhythmSurvivalRun, type RhythmReflexBlock } from './rhythmsave';

const round = (o: Partial<RhythmRoundResult> = {}): RhythmRoundResult => ({ mode: 'rounds', pattern: 'rock', level: 3, bpm: 90, accuracyPct: 85, notes: 4, hits: 4, extras: 0, meanErrorMs: 20, biasMs: -5, perfects: 3, at: 1, ...o });
describe('rhythm save', () => {
  it('sanitizes junk', () => {
    expect(sanitizeRhythmSave(null)).toEqual(emptyRhythmSave());
    const s = sanitizeRhythmSave({ played: -4, rounds: 99, offsetMs: 9999, cue: 'x', best: { 'a b': 5, ok: 500 }, bestLevel: { rounds: 7 } });
    expect(s).toMatchObject({ played: 0, rounds: 12, offsetMs: 200, cue: 'both', best: { ok: 100 } }); expect(s.bestLevel.rounds).toBe(7);
  });
  it('folds rounds, survival and reflex into bests and levels', () => {
    let s = emptyRhythmSave();
    s = applyRhythm(s, round(), '2026-12-01', nextRhythmLevel(round())).save;
    expect(s).toMatchObject({ played: 1, rounds: 4, maxPerfects: 3 }); expect(s.best.rock).toBe(85); expect(s.bestLevel.rounds).toBe(3);
    const run: RhythmSurvivalRun = { mode: 'survival', pattern: 'rock', pairs: 7, notes: 30, peakLevel: 4, peakBpm: 100, endReason: 'miss', at: 1 };
    s = applyRhythm(s, run, '2026-12-01').save; expect(s).toMatchObject({ bestPairs: 7, bestNotes: 30 });
    const blk: RhythmReflexBlock = { mode: 'reflex', level: 2, cue: 'see', trials: 20, hits: 14, correctHolds: 5, misses: 1, tappedOnHold: 0, early: 0, guesses: 0, medianRtMs: 240, sdRtMs: 30, points: 1000, accuracyPct: 95, at: 1 };
    s = applyRhythm(s, blk, '2026-12-01', nextRhythmLevel(blk)).save; expect(s).toMatchObject({ reflex: 3, bestReflexMs: 240 });
  });
  it('caps XP per day', () => {
    const big = round({ accuracyPct: 100, level: 12 });
    expect(rhythmXp(big)).toBe(22);
    let s = { ...emptyRhythmSave(), day: '2026-12-01', xpToday: RHYTHM_DAILY_XP - 5 };
    expect(applyRhythm(s, big, '2026-12-01').xp).toBe(5);
    expect(applyRhythm(s, big, '2026-12-02').xp).toBe(22);
    s = applyRhythm(s, round({ accuracyPct: 30 }), '2026-12-01').save; expect(s.xpToday).toBe(RHYTHM_DAILY_XP - 5);
  });
  it('merges by taking the larger best', () => {
    const a = { ...emptyRhythmSave(), played: 5, bestPairs: 4, bestReflexMs: 300, offsetMs: 50, best: { rock: 70 } }, b = { ...emptyRhythmSave(), played: 2, bestPairs: 9, bestReflexMs: 250, offsetMs: 10, best: { rock: 90, ska: 40 } };
    expect(mergeRhythmSave(a, b)).toMatchObject({ played: 5, bestPairs: 9, bestReflexMs: 250, offsetMs: 50, best: { rock: 90, ska: 40 } });
  });
});
