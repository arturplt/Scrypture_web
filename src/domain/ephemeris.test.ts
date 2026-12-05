import { describe, it, expect } from 'vitest';
import { moonState } from './ephemeris';
import { MOON_ORBIT, MOON_SOI_R, MOON, PLANET } from './bodies';
import { elements, len, dot, unit } from './kepler';
import { POLE } from './celestial';

describe('the little solar system', () => {
  it('has a moon much smaller than the planet, gravity 0.3 g, a lap of about 2500 s, and an SOI of 4-6 km', () => {
    expect(MOON.R / PLANET.R).toBeCloseTo(1 / 3, 2);
    expect(MOON.g0).toBeCloseTo(0.3 * 9.81, 6);
    const el = elements(moonState(0), PLANET.mu);
    expect(el.period).toBeGreaterThan(2300); expect(el.period).toBeLessThan(2700);
    expect(MOON_SOI_R).toBeGreaterThan(4000); expect(MOON_SOI_R).toBeLessThan(6000);
    expect(MOON_SOI_R).toBeGreaterThan(MOON.R * 4);
  });
  it('flies a tilted ellipse of the declared size', () => {
    for (const t of [0, 500, 12345, 1e6]) {
      const el = elements(moonState(t), PLANET.mu);
      expect(el.a).toBeCloseTo(MOON_ORBIT.a, 3); expect(el.e).toBeCloseTo(MOON_ORBIT.e, 6); expect(Math.acos(dot(unit(el.h), POLE))).toBeCloseTo(MOON_ORBIT.inc, 6);   // (tilted from the ecliptic: the plane at right angles to the pole)
      expect(len(moonState(t).r)).toBeGreaterThan(MOON_ORBIT.a * 0.97);
    }
  });
});
