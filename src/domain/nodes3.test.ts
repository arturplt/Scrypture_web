import { describe, it, expect } from 'vitest';
import { deorbitNode3, circulariseNode3, MOON_AIM, afterBurn3, burnVector3, node3Dv, predictPath, previewPath, transferWindow, newNode3, node3Of } from './nodes3';
import { newSpace, coast } from './space';
import { PLANET, BODIES } from './bodies';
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
  it('aims the pass low over the moon', () => {
    const w = transferWindow(circ(12000, 0), 3000, 5000)!;
    expect(Math.abs(w.peri - MOON_AIM)).toBeLessThan(600);
  });
  it('has no window from an orbit about the moon', () => {
    expect(transferWindow(newSpace('moon', [800, 0, 0], [0, 20, 0], 0))).toBeNull();
  });
});

describe('path preview', () => {
  it('draws the orbit as a closed ring and the burn\'s plane change', () => {
    const s = circ(12000), pv = previewPath(s, { ...newNode3(30), normal: 30 }, 4000);
    expect(pv.cur.length).toBe(161);
    expect(Math.hypot(...pv.cur[0]) / (PLANET.R + 12000)).toBeCloseTo(1, 3);
    expect(pv.tilt).toBeCloseTo(Math.atan2(30, len(s.v)), 5);
    expect(pv.moon).not.toBeNull();
  });
  it('shows where the moon will be when the transfer arrives', () => {
    const s = circ(12000), w = transferWindow(s, 3000, 4000)!, pv = previewPath(s, w.node, 4000);
    expect(pv.event.kind).toBe('soi-in');
    expect(pv.eventAt).toBeCloseTo(w.arrive, 3);
    const end = pv.post[pv.post.length - 1], m = pv.moonAt!;
    expect(Math.hypot(end[0] - m[0], end[1] - m[1])).toBeLessThan(6000);
  });
  it('a planar node maps to the 3D one', () => {
    expect(node3Of({ t: 5, pro: 1, rad: 2, nrm: 3 })).toEqual({ t: 5, pro: 1, normal: 3, radial: 2 });
  });
});

describe('circularise (3D)', () => {
  it('turns an eccentric orbit circular at periapsis, retrograde on a hyperbola too', () => {
    const s = newSpace('planet', [PLANET.R + 12000, 0, 0], [0, 80, 0], 0);   // above circular speed: periapsis now
    const n = circulariseNode3(s, 0), c = afterBurn3(s, n), e = elements(c, PLANET.mu);
    expect(e.e).toBeLessThan(1e-6);
    const moon = newSpace('moon', [2300, 0, 0], [0, 90, 0], 0), nm = circulariseNode3(moon, 0), em = elements(afterBurn3(moon, nm), BODIES.moon.mu);
    expect(nm.pro).toBeLessThan(0);
    expect(em.e).toBeLessThan(1e-6);
  });
});

describe('deorbit', () => {
  it('lowers the far side of a circular orbit to the target radius', () => {
    const moon = newSpace('moon', [4000, 0, 0], [0, Math.sqrt(BODIES.moon.mu / 4000), 0], 0), n = deorbitNode3(moon, 0, 800), e = elements(afterBurn3(moon, n), BODIES.moon.mu);
    expect(n.pro).toBeLessThan(0);
    expect(e.peri).toBeCloseTo(800, 3);
    expect(e.apo).toBeCloseTo(4000, 3);
  });
});
