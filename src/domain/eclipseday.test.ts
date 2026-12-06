import { describe, it, expect } from 'vitest';
import { nextEclipseDay, eclipseCoverReal, sunInPlanetFrame } from './celestial';
import { moonState } from './ephemeris';
import { DAY_SECONDS } from './sky';
import { MOON, PLANET } from './bodies';

const moonAt = (d: number) => { const r = moonState(d * DAY_SECONDS).r; return [r[0] / PLANET.R, r[1] / PLANET.R, r[2] / PLANET.R]; };
const rad = MOON.R / PLANET.R, ups: [number, number, number][] = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]];

describe('the next eclipse', () => {
  it('finds a moment of real cover for an observer somewhere, and never one with the sun covered less than asked', () => {
    let found = 0;
    for (const up of ups) {
      const d = nextEclipseDay(0, up, 0, moonAt, rad, 0.6, 330);
      if (d === null) continue; found++;
      expect(d).toBeGreaterThan(0); expect(d).toBeLessThan(331);
      expect(eclipseCoverReal(sunInPlanetFrame(d, d), moonAt(d), rad, up)).toBeGreaterThan(0.6);
    }
    expect(found).toBeGreaterThan(0);
  }, 60000);
  it('is later than where it starts and null when nothing is in reach', () => {
    const d1 = nextEclipseDay(0, ups[0], 0, moonAt, rad, 0.6, 330);
    if (d1 !== null) { const d2 = nextEclipseDay(d1 + 0.5, ups[0], 0, moonAt, rad, 0.6, 330); expect(d2 === null || d2 > d1).toBe(true); }
    expect(nextEclipseDay(0, ups[0], 0, moonAt, rad, 2, 5)).toBeNull();   // (cover never reaches 2)
  }, 60000);
});
