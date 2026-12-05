import { describe, expect, it } from 'vitest';
import { setHandoff, takeHandoff, moonArrival, returnSpeed } from './worldHandoff';
import { orbitElements, setPlanetRadius, ORBIT, G0, MOON_GRAVITY, setBody } from './orbit';
import { MOON_SOI, MOON_DIST } from './celestial';

describe('the handoff between the planet and its moon', () => {
  it('is kept under the id of the world being opened and taken once', () => {
    setHandoff('moon1', { days: 3, fuel: 2, h: 5000, speed: 80, heading: 1, from: 'p' });
    expect(takeHandoff('moon1')?.fuel).toBe(2); expect(takeHandoff('moon1')).toBeNull(); expect(takeHandoff('other')).toBeNull();
  });
  it('captures the plane in a bound lunar ellipse whose low point clears the ground', () => {
    const R = 2139; setBody(R, { g: G0 * MOON_GRAVITY, airless: true });
    const a = moonArrival(R, G0 * MOON_GRAVITY, MOON_SOI), el = orbitElements(a.h, a.speed, 0);
    expect(el.bound).toBe(true); expect(el.peri).toBeGreaterThan(300); expect(el.apo).toBeCloseTo(a.h, 0);
    setPlanetRadius(null);
  });
  it('sends the plane home on a free return that dips into the air', () => {
    const R = 2139; setPlanetRadius(R);
    const r0 = (MOON_DIST - MOON_SOI) * R, v = returnSpeed(R, G0, r0, 600), el = orbitElements(r0 - R, v, 0);
    expect(el.bound).toBe(true); expect(el.peri).toBeCloseTo(600, 0); expect(el.peri).toBeLessThan(ORBIT.TOP);
    setPlanetRadius(null);
  });
});
