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

describe('the moon world frame', () => {
  it('maps a state to the moon frame and back unchanged, and puts the planet on its +x', async () => {
    const { toMoonFrame, fromMoonFrame } = await import('./ephemeris');
    const t0 = 1234, t = 1300, m = moonState(t);
    const s = { r: [m.r[0] + 1000, m.r[1] - 500, m.r[2] + 800] as [number, number, number], v: [m.v[0] + 3, m.v[1] + 4, m.v[2] - 2] as [number, number, number] };
    const f = toMoonFrame(t0, t, s), b = fromMoonFrame(t0, t, f);
    expect(len(f.r)).toBeCloseTo(Math.hypot(1000, 500, 800), 6); expect(len(f.v)).toBeCloseTo(Math.hypot(3, 4, 2), 6);
    expect(len([b.r[0] - s.r[0], b.r[1] - s.r[1], b.r[2] - s.r[2]])).toBeLessThan(1e-6);
    const p = toMoonFrame(t0, t0, { r: [0, 0, 0], v: moonState(t0).v });   // the planet's centre seen from the moon at t0
    expect(p.r[0]).toBeGreaterThan(0.99 * MOON_ORBIT.a * 0.98); expect(Math.abs(p.r[1]) + Math.abs(p.r[2])).toBeLessThan(1e-6 * MOON_ORBIT.a);
  });
});
