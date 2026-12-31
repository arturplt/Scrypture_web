import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BODIES, MOON, PLANET } from './bodies';
import { toMoonFrame } from './ephemeris';
import { cross, elements, len, mul, unit, type V3 } from './kepler';
import { afterBurn3, node3Dv } from './nodes3';
import { coast, nextEvent, type SpaceState } from './space';
import { HOME_AIM, HOME_HIGH, homePeri, homeTrim, homeWindow, leaveMoon } from './homeward';
import { newGlider, stepGlider } from './glider';
import { newSas, stepSas } from './sas';
import { ORBIT, setPlanetRadius } from './orbit';

/** A round orbit about the moon at a height, its plane turned any way. */
function orbit(h: number, tilt: number, node: number, at: number, t: number): SpaceState {
  const n: V3 = [Math.sin(tilt) * Math.cos(node), Math.sin(tilt) * Math.sin(node), Math.cos(tilt)], a = unit(cross(n, Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), b = cross(n, a), r = MOON.R + h, v = Math.sqrt(MOON.mu / r);
  const dir = (p: number): V3 => [0, 1, 2].map(i => a[i] * Math.cos(p) + b[i] * Math.sin(p)) as V3;
  return { body: 'moon', r: mul(dir(at), r), v: mul(dir(at + Math.PI / 2), v), t, nose: dir(at + Math.PI / 2), thrust: 0 };
}

describe('the way home from the moon', () => {
  it('finds a small burn from round orbits of any height, tilt and time', () => {
    let one = 0, two = 0;
    for (const h of [1300, 2000, 3000]) for (const [tilt, node] of [[0, 0], [0.4, 1], [1.2, 2.5], [2.8, 4], [Math.PI, 0]]) for (const t of [0, 77777]) {
      const s = orbit(h, tilt, node, 1.3, t), w = homeWindow(s, t - 300), at = `h ${h} tilt ${tilt} t ${t}`;
      expect(w, at).not.toBeNull(); if (!w || w === 'fuel') throw new Error(at);
      expect(node3Dv(w.node) + w.push, at).toBeLessThan(45); if (w.push) two++; else one++;
      const after = afterBurn3(coast(s, w.node.t), w.node), ev = nextEvent(after, 4000); expect(ev.kind, at).toBe('soi-out');   // (it does not graze the moon on the way out)
      let st = leaveMoon(after, t - 300)!.state; const n = homeTrim(st); expect(!!n, at).toBe(w.push > 0);
      if (n) { st = afterBurn3(coast(st, n.t), n); expect(node3Dv(n), at).toBeLessThan(w.push * 1.3 + 1); }
      const p = homePeri(st); expect(p, at).not.toBeNull(); expect(p!, at).toBeLessThan(HOME_HIGH);
      expect(nextEvent(st, 6000).kind, at).toBe('air');
    }
    expect(one).toBeGreaterThan(two);
  }, 60000);
  it('from an uneven orbit too, and leaves the moon at the same place the game changes worlds', () => {
    const s0 = orbit(1500, 0.3, 1, 0, 900), s = { ...s0, v: mul(s0.v, 1.15) }, w = homeWindow(s, 900); if (!w || w === 'fuel') throw new Error('no window');
    const after = afterBurn3(coast(s, w.node.t), w.node), lv = leaveMoon(after, 900)!, back = toMoonFrame(900, lv.state.t, lv.state), there = coast(after, lv.dt);
    for (let i = 0; i < 3; i++) expect(back.r[i]).toBeCloseTo(there.r[i], 3);
  });
  it('says so when the tank is too empty, and gives nothing about the planet or just before hitting the moon', () => {
    const s = orbit(2000, 0.2, 0, 0, 0);
    expect(homeWindow(s, 0, 2)).toBe('fuel');
    expect(homeWindow({ ...s, body: 'planet' }, 0)).toBeNull();
    expect(homeWindow({ ...s, r: mul(s.r, (MOON.R + 1020) / len(s.r)), v: mul(unit(s.r), -40) }, 0)).toBeNull();
  });
  it('puts a wrong low point right with a small push, and leaves a good one alone', () => {
    const s = orbit(2000, 0.2, 0, 0, 0), w = homeWindow(s, 0); if (!w || w === 'fuel') throw new Error('no window');
    const good = leaveMoon(afterBurn3(coast(s, w.node.t), w.node), 0)!.state; expect(homeTrim(good)).toBeNull();
    for (const k of [0.4, 1.25, 1.5]) {
      const off = { ...good, v: mul(good.v, k) }, n = homeTrim(off); if (!n) continue;
      const el = elements({ r: afterBurn3(coast(off, n.t), n).r, v: afterBurn3(coast(off, n.t), n).v }, BODIES.planet.mu);
      expect(Math.abs(el.peri - HOME_AIM), `x${k}`).toBeLessThan(5); expect(node3Dv(n)).toBeLessThan(30);
    }
    expect(homeTrim({ ...good, v: mul(good.v, 1.5) })).not.toBeNull();
  });
});

describe('the fall through the air', () => {
  beforeAll(() => setPlanetRadius(PLANET.R)); afterAll(() => setPlanetRadius(null));
  it('leaves bare paper cool and slow, from a straight fall to the highest low point allowed', () => {
    for (const rp of [1, 400, 1100, HOME_AIM, HOME_HIGH]) {
      const ra = 9 * PLANET.R, a = (ra + rp) / 2, r0 = PLANET.R + ORBIT.TOP, v = Math.sqrt(PLANET.mu * (2 / r0 - 1 / a)), vt = Math.sqrt(PLANET.mu * a * (1 - ((ra - rp) / (ra + rp)) ** 2)) / r0;
      const g = newGlider(0, 0, 0, ORBIT.TOP), sas = newSas('entry'); g.landed = false; g.vx = vt; g.vz = -Math.sqrt(v * v - vt * vt); g.gamma = Math.atan2(g.vz, vt); let hot = 0, t = 0;
      for (; t < 900 && g.z > 3000; t += 1 / 60) { const c = stepSas(sas, g, { pitch: 0, roll: 0, yaw: 0 }, 1 / 60); stepGlider(g, { pitch: c.pitch, roll: c.roll, yaw: c.yaw }, { windX: 0, windY: 0, air: () => 0 }, 1 / 60); hot = Math.max(hot, g.heat); }
      expect(g.z).toBeLessThanOrEqual(3000); expect(hot).toBeLessThan(0.3); expect(Math.hypot(g.vx, g.vy, g.vz)).toBeLessThan(60);
    }
  });
});
