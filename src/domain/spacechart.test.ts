import { describe, it, expect, afterEach } from 'vitest';
import { newGlider } from './glider';
import { setCubeSize, CUBE_N, eyeFrame } from './cube';
import { setPlanetRadius, ORBIT } from './orbit';
import { equatorialPsi, defaultAscent, chartTo3, gliderToSpace, spaceToGlider, attitudeOf, gliderFrame } from './spacechart';
import { coast } from './space';
import { len, sub, elements, dot, cross } from './kepler';
import { POLE } from './celestial';
import { PLANET } from './bodies';

afterEach(() => { setCubeSize(null); setPlanetRadius(null); });
const setup = () => { setCubeSize(CUBE_N); setPlanetRadius(PLANET.R); };
const place = (x: number, y: number, h: number, v: number, climb: number) => {
  const g = newGlider(x, y, 0.4, h); g.vx = v * Math.cos(0.4); g.vy = v * Math.sin(0.4); g.vz = climb; g.fwd = [Math.cos(0.4), Math.sin(0.4), 0]; g.top = [0, 0, 1]; g.wx = Math.sin(0.4); g.wy = -Math.cos(0.4); g.wz = 0; return g;
};
describe('chart <-> space', () => {
  it('round-trips a glider at several places, heights and velocities', () => {
    setup();
    for (const [x, y] of [[0, 0], [700, -300], [1500, 1400], [-1600, 200], [20, 1650]]) {
      const g = place(x, y, 12000, 90, 5), s = gliderToSpace(g, 0)!, f = gliderFrame(g)!, att = attitudeOf(g, f);
      const g2 = place(0, 0, 0, 0, 0); spaceToGlider(s, g2, att);
      expect(Math.hypot(g2.x - g.x, g2.y - g.y)).toBeLessThan(0.05); expect(g2.z).toBeCloseTo(g.z, 2);
      expect(g2.vx).toBeCloseTo(g.vx, 3); expect(g2.vy).toBeCloseTo(g.vy, 3); expect(g2.vz).toBeCloseTo(g.vz, 3);
      expect(g2.fwd[0]).toBeCloseTo(g.fwd[0], 4); expect(g2.fwd[1]).toBeCloseTo(g.fwd[1], 4);
    }
  });
  it('a coast of a whole period brings the glider back where it was; half a period puts it across the planet', () => {
    setup();
    const g = place(300, 100, 14000, 0, 0), r = PLANET.R + 14000, vc = Math.sqrt(PLANET.mu / r);
    g.vx = vc * Math.cos(0.4); g.vy = vc * Math.sin(0.4);
    const s = gliderToSpace(g, 0)!, el = elements({ r: s.r, v: s.v }, PLANET.mu);
    const e = coast(s, el.period); expect(len(sub(e.r, s.r))).toBeLessThan(1e-3);
    const h = coast(s, el.period / 2); expect(len(sub(h.r, s.r))).toBeGreaterThan(1.9 * r - 1);
    const g2 = place(0, 0, 0, 0, 0); spaceToGlider(h, g2, attitudeOf(g, gliderFrame(g)!));
    expect(g2.z).toBeCloseTo(14000, 0); expect(eyeFrame(g2.x, -g2.y)).not.toBeNull();
    expect(ORBIT.R).toBeCloseTo(PLANET.R, 3);
  });
});

describe('the default ascent', () => {
  it('heads due east along the equator: across the spin axis, the way the planet turns', () => {
    setup();
    for (const [x, y] of [[0, 0], [700, -300], [-1600, 200], [20, 1650]]) {
      const g = place(x, y, 100, 0, 0), f = gliderFrame(g)!, psi = equatorialPsi(g), v = chartTo3(f, Math.cos(psi), Math.sin(psi), 0);
      expect(Math.abs(dot(v, POLE))).toBeLessThan(1e-9);                              // (in the equator's plane: no climb towards a pole)
      expect(dot(v, cross(POLE, f.up))).toBeGreaterThan(0.2);                         // (and the way the planet spins)
    }
  });
  it('is a 10 km orbit', () => { setup(); expect(defaultAscent(place(0, 0, 100, 0, 0)).apo).toBe(10000); });
});
