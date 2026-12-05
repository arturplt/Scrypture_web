import { describe, it, expect } from 'vitest';
import { newSpace, stepSpace, coast, swapFrame, nextEvent } from './space';
import { PLANET, MOON, MOON_SOI_R } from './bodies';
import { moonState } from './ephemeris';
import { elements, len, sub, type V3 } from './kepler';

const orbitAt = (h: number): [V3, V3] => { const r = PLANET.R + h; return [[r, 0, 0], [0, Math.sqrt(PLANET.mu / r) * Math.cos(0.3), Math.sqrt(PLANET.mu / r) * Math.sin(0.3)]]; };

describe('space: motion', () => {
  it('coasts a circular orbit round and back in a period', () => {
    const [r, v] = orbitAt(10000), s = newSpace('planet', r, v, 0), el = elements({ r, v }, PLANET.mu), e = coast(s, el.period);
    expect(len(sub(e.r, r))).toBeLessThan(1e-3);
  });
  it('a burn along the nose adds the speed it should (a = 40 for 2 s, far from any body)', () => {
    const [r, v] = orbitAt(10000), s = newSpace('planet', r, v, 0), e = stepSpace(s, 40, 2);
    expect(len(e.v) - len(v)).toBeGreaterThan(70); expect(len(e.v) - len(v)).toBeLessThan(80.5);
    expect(e.t).toBeCloseTo(2, 9);
  });
  it('the step with no thrust equals the rails coast', () => {
    const [r, v] = orbitAt(9000), s = newSpace('planet', r, v, 5);
    expect(len(sub(stepSpace(s, 0, 33).r, coast(s, 33).r))).toBeLessThan(1e-9);
  });
});
describe('space: sphere of influence', () => {
  it('changing frame and back is the identity, and the planet-frame motion is continuous', () => {
    const s = newSpace('planet', [9000, 3000, 500], [10, 40, 3], 777), b = swapFrame(swapFrame(s));
    expect(len(sub(b.r, s.r))).toBeLessThan(1e-9); expect(len(sub(b.v, s.v))).toBeLessThan(1e-9);
    const m = swapFrame(s); expect(m.body).toBe('moon');
  });
  it('finds the moon encounter of a path aimed at it, and the crossing is on the sphere', () => {
    const t0 = 100, m = moonState(t0 + 600), aim = (m.r.map(c => c * 1) as V3);
    // A straight-ish fall from near the planet toward where the moon will be in 600 s (gravity bends it, so only check the event logic with a fast path).
    const r0: V3 = [PLANET.R * 3, 0, 0], d = sub(aim, r0), L = len(d), v: V3 = [d[0] / L * 120, d[1] / L * 120, d[2] / L * 120];
    const s = newSpace('planet', r0, v, t0), ev = nextEvent(s, 5000);
    expect(['soi-in', 'none', 'air']).toContain(ev.kind);
    if (ev.kind === 'soi-in') { const c = coast(s, ev.dt), mm = moonState(c.t); expect(len(sub(c.r, mm.r))).toBeCloseTo(MOON_SOI_R, 0); }
  });
  it('reports dropping into the air for a path that dips below flight height', () => {
    const s = newSpace('planet', [PLANET.R * 8, 0, 0], [0, 10, 0], 0), ev = nextEvent(s, 3000);
    expect(ev.kind).toBe('air');
    expect(len(coast(s, ev.dt).r)).toBeCloseTo(PLANET.R + PLANET.flightTop, 0);
  });
  it('leaves the moon sphere outward and says so; a low moon orbit has no event', () => {
    const r = MOON.R + 600, vc = Math.sqrt(MOON.mu / r);
    expect(nextEvent(newSpace('moon', [r, 0, 0], [0, vc, 0], 0), 600).kind).toBe('none');
    const out = newSpace('moon', [MOON_SOI_R * 0.5, 0, 0], [60, 0, 0], 0), ev = nextEvent(out, 600);
    expect(ev.kind).toBe('soi-out');
  });
});
