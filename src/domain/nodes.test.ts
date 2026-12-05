import { describe, expect, it } from 'vitest';
import { newGlider, stepGlider, type GlideEnv } from './glider';
import { ORBIT, MU, circularSpeed, orbitElements, setPlanetRadius } from './orbit';
import { kepOf, stateOf, stateAfter, afterBurn, elementsOfState, predictNode, burnSeconds, burnAngle, orbitPoints, newNode } from './nodes';

const still: GlideEnv = { windX: 0, windY: 0, air: () => 0 };

describe('manoeuvre nodes', () => {
  it('a circular orbit stays at its radius, and comes back to the same state after a period', () => {
    const h = ORBIT.TOP + 5000, s = stateOf(h, circularSpeed(h), 0), k = kepOf(s)!;
    expect(k).not.toBeNull();
    for (const t of [0, 10, 100, 1000]) expect(stateAfter(k, t).r).toBeCloseTo(s.r, 3);
    const per = orbitElements(h, circularSpeed(h), 0).period, back = stateAfter(k, per);
    expect(back.r).toBeCloseTo(s.r, 3); expect(back.vt).toBeCloseTo(s.vt, 3);
  });
  it('an ellipse: periapsis and apoapsis come at the times the elements give, and the state returns after a period', () => {
    const h = ORBIT.TOP + 3000, v = circularSpeed(h) * 1.15, s = stateOf(h, v, 0), el = orbitElements(h, v, 0), k = kepOf(s)!;
    // started at periapsis (no climb, faster than circular): half a period later it is at the apoapsis
    const top = stateAfter(k, el.period / 2);
    expect(top.r - ORBIT.R).toBeCloseTo(el.apo, 0); expect(Math.abs(top.vr)).toBeLessThan(0.05);
    const back = stateAfter(k, el.period);
    expect(back.r).toBeCloseTo(s.r, 2); expect(back.vt).toBeCloseTo(s.vt, 2);
    // and the time to the apoapsis agrees with orbitElements
    const t = el.tApo, at = stateAfter(k, t); expect(at.r - ORBIT.R).toBeCloseTo(el.apo, 0);
  });
  it('a prograde burn at periapsis raises the apoapsis exactly as vis-viva says; retrograde lowers the periapsis', () => {
    const h = ORBIT.TOP + 4000, vc = circularSpeed(h), s = stateOf(h, vc, 0);
    const up = elementsOfState(afterBurn(s, 20, 0)), r = ORBIT.R + h, v2 = vc + 20, a = 1 / (2 / r - (v2 * v2) / MU);
    expect(up.apo + ORBIT.R).toBeCloseTo(2 * a - r, 1); expect(up.peri).toBeCloseTo(h, 1);
    const down = elementsOfState(afterBurn(s, -20, 0)); expect(down.peri).toBeLessThan(h - 10); expect(down.apo).toBeCloseTo(h, 1);
  });
  it('a radial burn changes the shape without changing the speed along the ground', () => {
    const h = ORBIT.TOP + 4000, s = stateOf(h, circularSpeed(h), 0), b = afterBurn(s, 0, 15);
    expect(b.vt).toBeCloseTo(s.vt, 9); expect(b.vr).toBeCloseTo(15, 9); expect(elementsOfState(b).apo).toBeGreaterThan(h);
  });
  it('predicts a node: the state there, the burn time against the fuel, the orbit after', () => {
    const h = ORBIT.TOP + 4000, s = stateOf(h, circularSpeed(h), 0), n = { t: 30, pro: 24, rad: 0 }, p = predictNode(s, n, 2);
    expect(p.at!.r).toBeCloseTo(s.r, 3); expect(p.burn).toBeCloseTo(burnSeconds(24), 9); expect(p.enough).toBe(burnSeconds(24) <= 2);
    expect(p.after!.apo).toBeGreaterThan(h + 100); expect(predictNode(s, { ...n, pro: 400 }, 2).enough).toBe(false);
    expect(burnAngle({ t: 0, pro: 10, rad: 0 })).toBe(0); expect(burnAngle({ t: 0, pro: -10, rad: 0 })).toBeCloseTo(Math.PI, 9); expect(burnAngle({ t: 0, pro: 0, rad: 5 })).toBeCloseTo(Math.PI / 2, 9);
    expect(newNode().t).toBeGreaterThan(0);
  });
  it('follows the real physics: an ellipse coasted for a minute in vacuum ends where the Kepler state says', () => {
    const h = ORBIT.TOP + 6000, v = circularSpeed(h) * 1.1, g = newGlider(0, 0, 0.3, h);
    g.vx = Math.cos(0.3) * v; g.vy = Math.sin(0.3) * v; g.vz = 0;
    const k = kepOf(stateOf(h, v, 0))!;
    for (let i = 0; i < 60 * 60; i++) stepGlider(g, { pitch: 0, roll: 0, yaw: 0 }, still, 1 / 60);
    const want = stateAfter(k, 60);
    expect(ORBIT.R + g.z + (g.gnd ?? 0)).toBeCloseTo(want.r, -1);   // (within about 5 m of 2000)
    expect(Math.hypot(g.vx, g.vy)).toBeCloseTo(want.vt, 0);
  });
  it('draws an orbit: periapsis at the near end, apoapsis at the far one', () => {
    const h = ORBIT.TOP + 3000, k = kepOf(stateOf(h, circularSpeed(h) * 1.15, 0))!, pts = orbitPoints(k, 64);
    const rs = pts.map(([x, y]) => Math.hypot(x, y)); expect(Math.min(...rs)).toBeCloseTo(k.a * (1 - k.e), 0); expect(Math.max(...rs)).toBeCloseTo(k.a * (1 + k.e), 0);
  });
});
setPlanetRadius(null);

import { nodeAtApsis, circulariseNode, circulariseAt, moonTransferNode } from './nodes';
describe('the planner helpers', () => {
  const ellipse = () => { setPlanetRadius(2139); const h = ORBIT.TOP + 3000, v = circularSpeed(h) * 1.12; return { h, v, s: stateOf(h, v, 0) }; };
  it('puts a node at the next apsis, and circularising there makes the orbit round', () => {
    const { s } = ellipse(), el = elementsOfState(s);
    for (const which of ['ap', 'pe'] as const) {
      expect(nodeAtApsis(el, which)).toBeGreaterThanOrEqual(5);
      const n = circulariseAt(s, which)!, p = predictNode(s, n, 99);
      expect(p.after!.apo - p.after!.peri, which).toBeLessThan(Math.max(30, 0.01 * (p.after!.apo + ORBIT.R)));
    }
    setPlanetRadius(null);
  });
  it('circularising from any state (climbing too) gives zero climb and the circular speed', () => {
    setPlanetRadius(2139);
    const s = stateOf(ORBIT.TOP + 4000, circularSpeed(ORBIT.TOP + 4000) * 0.9, 12), n = circulariseNode(s), post = afterBurn(s, n.pro, n.rad);
    expect(post.vr).toBeCloseTo(0, 6); expect(post.vt).toBeCloseTo(Math.sqrt(MU / s.r), 6); setPlanetRadius(null);
  });
  it('the moon transfer is a prograde burn at periapsis that lifts the apoapsis to the moon', () => {
    const { s } = ellipse(), moonAlt = 20 * ORBIT.R - ORBIT.R, tr = moonTransferNode(s, moonAlt)!;
    expect(tr.node.pro).toBeGreaterThan(0); expect(tr.coast).toBeGreaterThan(300);
    const p = predictNode(s, tr.node, 99); expect(p.after!.apo).toBeGreaterThan(moonAlt * 0.9); expect(p.after!.apo).toBeLessThan(moonAlt);
    expect(moonTransferNode(stateOf(moonAlt, circularSpeed(moonAlt), 0), moonAlt)).toBeNull();   // (already out there) setPlanetRadius(null);
  });
});
