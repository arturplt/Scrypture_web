import { describe, expect, it } from 'vitest';
import { BIRDS, GROUPS } from './birds';
import { byGroup, catchBird, caughtCount, mergeBirds, missing, pickSpecies, sanitizeBirds, spawnWeight } from './birdCollection';

describe('bird book', () => {
  it('counts catches, and ignores species that do not exist', () => {
    let b = catchBird({}, 'b01');
    b = catchBird(b, 'b01'); b = catchBird(b, 'b02');
    expect(b).toEqual({ b01: 2, b02: 1 });
    expect(caughtCount(b)).toBe(2);
    expect(missing(b)).toHaveLength(118);
    expect(catchBird(b, 'nope')).toBe(b);
  });
  it('makes a caught species less likely, but never impossible', () => {
    const none = spawnWeight({}, 'b01'), once = spawnWeight({ b01: 1 }, 'b01'), lots = spawnWeight({ b01: 50 }, 'b01');
    expect(once).toBeCloseTo(none / 4);
    expect(lots).toBeLessThan(once);
    expect(lots).toBeGreaterThan(0);
  });
  it('picks missing birds far more often once most are caught', () => {
    const book = Object.fromEntries(BIRDS.slice(0, 119).map(b => [b.id, 3]));
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    let last = 0; for (let i = 0; i < 2000; i++) if (pickSpecies(book, rnd).id === BIRDS[119].id) last++;
    expect(last).toBeGreaterThan(2000 * 0.05);   // (1 in 120 by chance would be 17)
  });
  it('can leave out those already in the pen, but still picks when it is every one', () => {
    expect(pickSpecies({}, () => 0.5, ['b01']).id).not.toBe('b01');
    expect(pickSpecies({}, () => 0.5, BIRDS.map(b => b.id))).toBeTruthy();
  });
  it('counts each group', () => {
    const g = byGroup({ b01: 1, b02: 4 });
    expect(g).toHaveLength(GROUPS.length);
    expect(g.find(x => x.group === 'garden')).toMatchObject({ caught: 2, total: 9 });
    expect(g.reduce((n, x) => n + x.total, 0)).toBe(120);
  });
  it('is made safe on load and merged as the higher count', () => {
    expect(sanitizeBirds({ b01: 2.9, b02: -1, b03: 'x', zz: 4 })).toEqual({ b01: 2 });
    expect(sanitizeBirds(null)).toEqual({});
    expect(sanitizeBirds([1, 2])).toEqual({});
    expect(mergeBirds({ b01: 2, b02: 1 }, { b01: 1, b03: 5 })).toEqual({ b01: 2, b02: 1, b03: 5 });
  });
});
