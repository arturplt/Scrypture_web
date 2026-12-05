import { describe, it, expect } from 'vitest';
import { afterBurn3, burnVector3, node3Dv, predictPath, transferWindow, newNode3 } from './nodes3';
import { newSpace, coast } from './space';
import { PLANET } from './bodies';
import { moonState } from './ephemeris';
import { elements, len, sub } from './kepler';

const circ = (h: number, t = 0) => { const r = PLANET.R + h, v = Math.sqrt(PLANET.mu / r); return newSpace('planet', [r, 0, 0], [0, v, 0], t); };

describe('3D nodes', () => {
  it('prograde adds speed, normal tilts the orbit, radial turns the velocity', () => {
    const s = circ(12000), p = afterBurn3(s, { pro: 20, normal: 0, radial: 0 }), n = afterBurn3(s, { pro: 0, normal: 30, radial: 0 });
    expect(len(p.v)).toBeCloseTo(len(s.v) + 20, 6);
    expect(elements(n, PLANET.mu).inc).toBeCloseTo(Math.atan2(30, len(s.v)), 6);
    expect(len(burnVector3(s, { pro: 3, normal: 4, radial: 0 }))).toBeCloseTo(5, 9);
    expect(node3Dv({ t: 0, pro: 3, normal: 4, radial: 12 })).toBeCloseTo(13, 9);
  });
  it('a prograde burn at periapsis raises the apoapsis there', () => {
    const s = circ(12000), at = predictPath(s, { ...newNode3(30), pro: 25 }, 600);
    expect(elements(at.after, PLANET.mu).apo).toBeGreaterThan(elements(s, PLANET.mu).apo + 1000);
    expect(at.at.t).toBeCloseTo(30, 9);
  });
});
describe('transfer window', () => {
  it('finds a burn from a low circular orbit that reaches the moon, and flying it really enters the sphere', () => {
    const s = circ(12000, 0), w = transferWindow(s, 3000, 4000);
    expect(w).not.toBeNull();
    if (!w) return;
    expect(w.node.pro).toBeGreaterThan(0);
    const p = predictPath(s, w.node, 4000);
    expect(p.event.kind).toBe('soi-in');
    const c = coast(p.after, p.event.dt), m = moonState(c.t);
    expect(len(sub(c.r, m.r))).toBeLessThan(5000);
  });
  it('has no window from an orbit about the moon', () => {
    expect(transferWindow(newSpace('moon', [800, 0, 0], [0, 20, 0], 0))).toBeNull();
  });
});
