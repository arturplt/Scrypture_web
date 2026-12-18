import { describe, expect, it } from 'vitest';
import { PLANT_NAMES } from './generate';
import { GROWTH, ageAt, calendarDay, growSpec, harvest, harvestReady, mergeGrowth, plant, poseAt, sanitizeGrowth, seasonOf, settleGrowth, stageOf } from './growth';
import { sanitizePen } from '../penSettings';

describe('plant growth', () => {
  it('has the 16 pack species, in order, with rising day thresholds and known generator species', () => {
    expect(GROWTH.length).toBe(16);
    GROWTH.forEach((s, i) => {
      expect(s.id).toBe(`GROW-${String(i + 1).padStart(3, '0')}`);
      expect(s.days[0]).toBeLessThan(s.days[1]); expect(s.days[1]).toBeLessThan(s.days[2]);
      if (s.species) expect(PLANT_NAMES).toContain(s.species);
      expect((s.species === undefined)).toBe(s.stages === undefined);
    });
  });
  it('moves through the poses by age and keeps the table, not frame numbers, for the generator look', () => {
    const bell = growSpec('GROW-013')!, s = plant(0);
    expect([0, 7, 18, 30].map(d => poseAt(bell, s, d))).toEqual([0, 1, 2, 3]);
    expect(stageOf(bell, 2)).toBe(0); expect(stageOf(bell, 3)).toBe(1); expect(stageOf(bell, 0)).toBeNull();
  });
  it('stops growing out of season (age and season are separate)', () => {
    const pine = growSpec('GROW-004')!, oak = growSpec('GROW-001')!;
    const winter = 273;   // day 273 is the first of winter
    expect(seasonOf(winter)).toBe(3); expect(seasonOf(0)).toBe(0);
    expect(ageAt(oak, plant(winter), winter + 91)).toBe(0);          // an oak sleeps all winter
    expect(ageAt(pine, plant(winter), winter + 91)).toBe(91);        // a pine does not
    expect(ageAt(oak, plant(0), 364)).toBe(273);
    expect(ageAt(oak, plant(0), 364 * 3)).toBe(273 * 3);
  });
  it('picks a harvest once, however often it is asked, and again only after it regrows', () => {
    const bram = growSpec('GROW-006')!, s = plant(0), ripe = 60;
    expect(harvestReady(bram, s, 30)).toBe(false);
    const a = harvest(bram, s, ripe); expect(a.got).toBe(true);
    const again = harvest(bram, a.state, ripe); expect(again.got).toBe(false); expect(again.state).toBe(a.state);
    const reloaded = JSON.parse(JSON.stringify(a.state)); expect(harvest(bram, reloaded, ripe + 1).got).toBe(false);
    expect(harvest(bram, a.state, ripe + 30).got).toBe(true);
    expect(harvest(growSpec('GROW-001')!, s, 400).got).toBe(false);   // an oak is not a harvest plant
  });
  it('gives the same answer from a state settled part-way as from the plain count', () => {
    const oak = growSpec('GROW-001')!, s = plant(10);
    const mid = { ...s, age: ageAt(oak, s, 100), settled: 100 };
    for (const d of [100, 250, 400, 900]) expect(ageAt(oak, mid, d)).toBe(ageAt(oak, s, d));
  });
  it('sanitises what is saved: unknown species, bad numbers and a settled day before planting are dropped', () => {
    const g = sanitizeGrowth({ 'GROW-006': { planted: 5.4, age: 3, settled: 9, picked: 8 }, 'GROW-999': { planted: 1, age: 1, settled: 1 }, 'GROW-001': { planted: 9, age: 0, settled: 2 }, 'GROW-002': { planted: 'x' }, 'GROW-003': null });
    expect(g).toEqual({ 'GROW-006': { planted: 5, age: 3, settled: 9, picked: 8 } });
    expect(sanitizeGrowth(undefined)).toEqual({});
    expect(sanitizePen({ growth: g }).growth).toEqual(g);
    expect(sanitizePen({ growth: { nope: 1 } }).growth).toBeUndefined();
    expect(sanitizePen({}).growth).toBeUndefined();
  });
  it('settles on opening: ages move on, and the same object comes back when nothing changed', () => {
    const g = { 'GROW-001': plant(0), 'GROW-006': plant(0) };
    const s = settleGrowth(g, 100);
    expect(s['GROW-006'].age).toBe(100); expect(s['GROW-001'].settled).toBe(100);
    expect(settleGrowth(s, 100)).toBe(s); expect(settleGrowth(s, 50)).toBe(s);
    // settling in two steps equals settling at once
    expect(settleGrowth(settleGrowth(g, 40), 400)['GROW-001'].age).toBe(settleGrowth(g, 400)['GROW-001'].age);
  });
  it('finds the calendar day in the player\'s own timezone', () => {
    const t = Date.UTC(2026, 11, 17, 23, 30);
    expect(calendarDay(t, 0)).toBe(calendarDay(t - 1000, 0));
    expect(calendarDay(t, -120)).toBe(calendarDay(t, 0) + 1);   // two hours east of UTC: already the next day
  });
  it('merges two devices without undoing or repeating a harvest', () => {
    const bram = growSpec('GROW-006')!, a = harvest(bram, plant(0), 60).state;
    const other = { ...plant(0), age: 60, settled: 61 };
    const m = mergeGrowth({ 'GROW-006': a }, { 'GROW-006': other });
    expect(m['GROW-006'].picked).toBe(60); expect(m['GROW-006'].settled).toBe(61);
    expect(mergeGrowth({ 'GROW-006': other }, { 'GROW-006': a })['GROW-006']).toEqual(m['GROW-006']);
  });
});
