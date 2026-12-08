import { describe, expect, it } from 'vitest';
import { isConditionMet, type AchievementContext } from './achievements';
import { initialStats } from './progress';
import { emptyDraft } from '../maluch/editor';
import { MALUCH_REV, saveMaluchCustom, deleteMaluchCustom, applyMaluchCustom, applyMaluch, applyMaluchPipe, applyMaluchFar, buyMaluchPart, earnMaluch, maluchCoins, pickMaluchWheel, emptyMaluchSave, maluchOpen, mergeMaluchSave, sanitizeMaluchSave } from './maluchsave';

describe('maluch save', () => {
  it('keeps a drawn level, its time while the map stays, and syncs it', () => {
    const map = emptyDraft(), other = { ...map, cones: [[5, -0.5] as const] };
    let s = saveMaluchCustom(emptyMaluchSave(), 'a', ' Mine ', map, 1);
    s = applyMaluchCustom(s, 'a', 4000, '1a');
    expect(applyMaluchCustom(s, 'a', 5000, '1b')).toBe(s);
    expect(saveMaluchCustom(s, 'a', 'Renamed', map, 2).custom[0]).toMatchObject({ name: 'Renamed', ms: 4000, run: '1a' });
    expect(saveMaluchCustom(s, 'a', 'Mine', other, 2).custom[0].ms).toBeUndefined();
    expect(sanitizeMaluchSave(JSON.parse(JSON.stringify(s))).custom).toEqual(s.custom);
    const newer = saveMaluchCustom(s, 'a', 'Mine', other, 3);
    expect(mergeMaluchSave(newer, s).custom).toEqual(newer.custom);
    expect(mergeMaluchSave(s, newer).custom).toEqual(newer.custom);
    const renamed = saveMaluchCustom(saveMaluchCustom(emptyMaluchSave(), 'a', 'Mine', map, 1), 'a', 'B', map, 9);
    expect(mergeMaluchSave(renamed, s).custom[0]).toMatchObject({ name: 'B', ms: 4000 });
    expect(mergeMaluchSave(s, deleteMaluchCustom(s, 'a')).custom).toEqual([]);
    expect(sanitizeMaluchSave({ custom: [{ id: 'x', name: 'y', map: 3 }] }).custom).toEqual([]);
  });
  it('keeps the faster time and opens the next level', () => {
    let s = applyMaluch(emptyMaluchSave(), 1, 9000);
    s = applyMaluch(s, 1, 12000);
    expect(s.best[1]).toBe(9000);
    expect(maluchOpen(s)).toBe(2);
  });
  it('keeps the fastest recording, even one slower than an unrecorded best', () => {
    let s = applyMaluch(emptyMaluchSave(), 1, 5000);
    s = applyMaluch(s, 1, 9000, '1a');
    s = applyMaluch(s, 1, 9500, '1b');
    expect(s).toMatchObject({ best: { 1: 5000 }, ghost: { 1: { ms: 9000, run: '1a' } } });
    expect(sanitizeMaluchSave(JSON.parse(JSON.stringify(s))).ghost).toEqual(s.ghost);
    expect(applyMaluch(s, 1, 8000, '<bad>').ghost[1].ms).toBe(9000);
    expect(mergeMaluchSave(emptyMaluchSave(), s).ghost).toEqual(s.ghost);
  });
  it('merges two devices and drops junk', () => {
    expect(mergeMaluchSave({ ...emptyMaluchSave(), best: { 1: 9000, 2: 8000 } }, { ...emptyMaluchSave(), best: { 1: 7000, 3: 100 } }).best).toEqual({ 1: 7000, 2: 8000, 3: 100 });
    expect(sanitizeMaluchSave({ rev: MALUCH_REV, best: { 1: -4, 2: 'x', 99: 5, 3: 10 } }).best).toEqual({ 3: 10 });
    expect(sanitizeMaluchSave(undefined)).toEqual(emptyMaluchSave());
  });
  it('keeps the furthest hill run', () => {
    const s = applyMaluchFar(applyMaluchFar(emptyMaluchSave(), 300), 200);
    expect(s.far).toBe(300);
    expect(mergeMaluchSave(emptyMaluchSave(), s).far).toBe(300);
    expect(sanitizeMaluchSave(s).far).toBe(300);
  });
  it('earns its achievements from the save alone', () => {
    const met = (id: string, maluch = emptyMaluchSave()) => isConditionMet(id, { stats: initialStats(), maxHabitStreak: 0, maluch } as AchievementContext);
    let s = emptyMaluchSave();
    expect(met('ml_first', s)).toBe(false);
    for (let n = 1; n <= 10; n++) s = applyMaluch(s, n, 13000);
    expect([met('ml_first', s), met('ml_all', s), met('ml_rally', s), met('ml_hill_300', s)]).toEqual([true, true, false, false]);
    for (let n = 1; n <= 10; n++) s = applyMaluch(s, n, 9000);
    expect([met('ml_rally', s), met('ml_hill_300', applyMaluchFar(s, 300))]).toEqual([true, true]);
  });
  it('sells parts and wheels for coins, once, and keeps them through a sync', () => {
    let s = earnMaluch(emptyMaluchSave(), 200);
    s = buyMaluchPart(s, 'engine');
    s = pickMaluchWheel(s, 'silver_multispoke');
    expect([s.build.engine, s.wheel, maluchCoins(s)]).toEqual([1, 'silver_multispoke', 60]);
    expect(buyMaluchPart(s, 'boost')).toBe(s);
    s = pickMaluchWheel(s, 'silver_steel');
    expect(maluchCoins(pickMaluchWheel(s, 'silver_multispoke'))).toBe(60);
    expect(sanitizeMaluchSave(JSON.parse(JSON.stringify(s)))).toEqual(s);
    const other = buyMaluchPart(earnMaluch(emptyMaluchSave(), 200), 'tyres'), both = mergeMaluchSave(s, other);
    expect([both.build.engine, both.build.tyres, maluchCoins(both)]).toEqual([1, 1, 0]);
    expect(sanitizeMaluchSave({ rev: MALUCH_REV, best: { 1: 5000, 2: 6000 } }).earned).toBe(100);
  });
  it('drops times set on older roads but keeps the levels open and the coins', () => {
    const s = sanitizeMaluchSave({ best: { 1: 5000, 2: 6000 }, ghost: { 1: { ms: 5000, run: '1a' } }, earned: 300 });
    expect([s.best, s.ghost, s.earned, maluchOpen(s)]).toEqual([{}, {}, 300, 3]);
    expect(sanitizeMaluchSave(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  it('keeps the greatest height in the pipe', () => {
    const s = applyMaluchPipe(applyMaluchPipe(emptyMaluchSave(), 9.96), 7);
    expect([s.pipe, mergeMaluchSave(emptyMaluchSave(), s).pipe, sanitizeMaluchSave(s).pipe]).toEqual([10, 10, 10]);
  });
});
