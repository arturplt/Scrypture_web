import { describe, it, expect } from 'vitest';
import { propagate, elements, len, dot, cross, sub, type State3, type V3 } from './kepler';

const MU = 1e6;
/** Reference: velocity-Verlet with tiny steps. */
function verlet(st: State3, mu: number, T: number, h = 1e-4): State3 {
  let r = [...st.r] as V3, v = [...st.v] as V3; const acc = (p: V3): V3 => { const d = len(p); return [-mu * p[0] / d ** 3, -mu * p[1] / d ** 3, -mu * p[2] / d ** 3]; };
  let a = acc(r); const n = Math.round(Math.abs(T) / h), hs = Math.sign(T) * h;
  for (let i = 0; i < n; i++) { r = [r[0] + v[0] * hs + 0.5 * a[0] * hs * hs, r[1] + v[1] * hs + 0.5 * a[1] * hs * hs, r[2] + v[2] * hs + 0.5 * a[2] * hs * hs]; const a2 = acc(r); v = [v[0] + 0.5 * (a[0] + a2[0]) * hs, v[1] + 0.5 * (a[1] + a2[1]) * hs, v[2] + 0.5 * (a[2] + a2[2]) * hs]; a = a2; }
  return { r, v };
}
const close = (p: State3, q: State3, rel = 1e-5) => { expect(len(sub(p.r, q.r)) / len(q.r)).toBeLessThan(rel); expect(len(sub(p.v, q.v)) / len(q.v)).toBeLessThan(rel); };
const cases: [string, State3][] = [
  ['circular', { r: [100, 0, 0], v: [0, 100, 0] }],
  ['eccentric inclined', { r: [100, 20, 30], v: [-30, 70, 40] }],
  ['retrograde', { r: [120, 0, 0], v: [0, -90, 20] }],
  ['hyperbola', { r: [100, 0, 0], v: [30, 160, 20] }],
  ['near parabolic', { r: [100, 0, 0], v: [0, Math.sqrt(2 * MU / 100) * 0.9999, 0] }],
  ['falling', { r: [100, 0, 0], v: [-20, 40, 0] }],
];
describe('kepler: propagate', () => {
  for (const [name, st] of cases) it(`matches a fine integration (${name})`, () => {
    for (const T of [0.3, 1.7, -1.2]) close(propagate(st, MU, T), verlet(st, MU, T));
  });
  it('closes an ellipse after one period and goes back by minus the time', () => {
    const st = cases[1][1], el = elements(st, MU);
    close(propagate(st, MU, el.period), st, 1e-8);
    close(propagate(propagate(st, MU, 3.3), MU, -3.3), st, 1e-8);
  });
  it('keeps energy and angular momentum over a long hop', () => {
    for (const [, st] of cases) {
      const p = propagate(st, MU, 25), en = (s: State3) => dot(s.v, s.v) / 2 - MU / len(s.r);
      expect(Math.abs(en(p) - en(st)) / Math.abs(en(st))).toBeLessThan(1e-7);
      expect(len(sub(cross(p.r, p.v), cross(st.r, st.v))) / len(cross(st.r, st.v))).toBeLessThan(1e-7);
    }
  });
});
describe('kepler: elements', () => {
  it('reads a circular inclined orbit', () => {
    const el = elements({ r: [100, 0, 0], v: [0, 100 * Math.cos(0.2), 100 * Math.sin(0.2)] }, MU);
    expect(el.e).toBeLessThan(1e-9); expect(el.inc).toBeCloseTo(0.2, 9); expect(el.peri).toBeCloseTo(100, 6); expect(el.apo).toBeCloseTo(100, 6);
  });
  it('gives apsis distances and times that the propagation agrees with', () => {
    const st = cases[1][1], el = elements(st, MU);
    const atPeri = propagate(st, MU, el.tPeri), atApo = propagate(st, MU, el.tApo);
    expect(len(atPeri.r)).toBeCloseTo(el.peri, 5); expect(len(atApo.r)).toBeCloseTo(el.apo, 5);
    expect(dot(atPeri.r, atPeri.v)).toBeCloseTo(0, 3);
  });
  it('says unbound paths have no apoapsis or period', () => {
    const el = elements(cases[3][1], MU); expect(el.bound).toBe(false); expect(el.apo).toBe(Infinity); expect(el.e).toBeGreaterThan(1);
  });
});

describe('kepler: a fast hyperbola in small hops (a rocket leaving the moon)', () => {
  it('stays on its path: the speed far out matches energy, and nothing runs away', () => {
    const mu = 0.3 * 9.81 * 713 * 713;
    let s: State3 = { r: [228.7, -688.2, 362.2], v: [22.4, -71.8, 37.9] };
    const e0 = dot(s.v, s.v) / 2 - mu / len(s.r);
    for (let i = 0; i < 1200; i++) { s = propagate(s, mu, 0.05); expect(Number.isFinite(len(s.r))).toBe(true); }
    expect(len(s.r)).toBeGreaterThan(3000); expect(len(s.r)).toBeLessThan(10000);
    expect(Math.abs(dot(s.v, s.v) / 2 - mu / len(s.r) - e0)).toBeLessThan(1e-6 * Math.abs(e0));
    for (const dt of [1e-4, 0.05, 3, 50, -0.05, -20]) { const p = propagate({ r: [813, 0, 0], v: [0, 84, 0] }, mu, dt); expect(Number.isFinite(len(p.r))).toBe(true); }
  });
});
