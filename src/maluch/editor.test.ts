import { describe, expect, it } from 'vitest';
import { cleanDraft, drag, emptyDraft, gripAt, makeLevel, problems, readDraft, stamp, tap, LIMITS, STAMPS, type Stamp } from './editor';
import { newGame, tick } from './game';
import { DT } from './tuning';

const gas = { gas: true, brake: false, tilt: 0 as const };

describe('maluch map editor', () => {
  it('starts with a map that can be finished', () => {
    expect(problems(emptyDraft())).toEqual([]);
    const g = newGame(makeLevel(emptyDraft()));
    for (let t = 0; t < 15 && g.status === 'riding'; t += DT) tick(g, gas);
    expect(g.status).toBe('won');
  });
  it('keeps the ground running left to right', () => {
    let d = tap(emptyDraft(), 'ground', [10.1, -2], 0.5);
    expect(d.ground).toEqual([[-8, 0], [10, -2], [30, 0]]);
    d = drag(d, { kind: 'ground', i: 1 }, [10, -2], [50, -3]);
    expect(d.ground[1]).toEqual([30, -3]);
  });
  it('places, grips, moves and erases platforms', () => {
    let d = tap(emptyDraft(), 'platform', [5, -3], 0.5);
    expect(gripAt(d, [5, -3], 0.2)).toEqual({ kind: 'platform', i: 0, j: -1 });
    expect(gripAt(d, [6.5, -3.25], 0.2)).toEqual({ kind: 'platform', i: 0, j: 1 });
    d = drag(d, { kind: 'platform', i: 0, j: -1 }, [5, -3], [7, -4]);
    expect(d.platforms[0][0]).toEqual([5.5, -4.25]);
    expect(tap(d, 'erase', [7, -4], 0.5).platforms).toEqual([]);
  });
  it('a car rests on a platform, and a spot inside one counts as buried', () => {
    const d = { ...tap(emptyDraft(), 'platform', [0, -3], 0.5), start: [0, -4] as const };
    const g = newGame(makeLevel(d));
    for (let t = 0; t < 2; t += DT) tick(g, { gas: false, brake: false, tilt: 0 });
    expect(g.car.chassis.y).toBeLessThan(-3.5);
    expect(problems({ ...d, start: [0, -3] })).toEqual(['buried']);
    expect(problems({ ...d, cones: [] })).toEqual(['cones']);
  });
  it('stamps pieces onto the end, taking the target along, and each can be driven flat out', () => {
    for (const kind of ['hill', 'ramp', 'pit', 'bumps'] as Stamp[]) {
      const d = stamp(emptyDraft(), kind);
      expect(d.target[0]).toBeGreaterThan(30);
      expect(problems(d)).toEqual([]);
      const g = newGame(makeLevel(d));
      for (let t = 0; t < 25 && g.status === 'riding'; t += DT) tick(g, gas);
      expect([kind, g.status]).toEqual([kind, 'won']);
    }
    expect(problems(stamp(emptyDraft(), 'wall'))).toEqual([]);
    let d = emptyDraft();
    for (let i = 0; i < 60; i++) d = stamp(d, 'hill');
    expect(d.ground[d.ground.length - 1][0]).toBeLessThanOrEqual(LIMITS.reach);
    expect(stamp(d, 'hill')).toBe(d);
  });
  it('reads back what it stored and shrugs off junk', () => {
    const d = tap(emptyDraft(), 'platform', [5, -3], 0.5);
    expect(readDraft(JSON.stringify(d))).toEqual(d);
    expect(readDraft('{')).toEqual(emptyDraft());
    expect(readDraft('{"ground":[[0,"a"]]}')).toEqual(emptyDraft());
  });
});

describe('stamps', () => {
  it('every piece runs left to right, adds a drivable slope, and survives clean-up', () => {
    for (const k of Object.keys(STAMPS) as Stamp[]) {
      const d = stamp(emptyDraft(), k);
      expect(d.ground.length, k).toBeGreaterThan(emptyDraft().ground.length);
      d.ground.slice(1).forEach((p, i) => expect(p[0], k).toBeGreaterThanOrEqual(d.ground[i][0]));
      expect(cleanDraft(JSON.parse(JSON.stringify(d))), k).not.toBeNull();
    }
  });
});
