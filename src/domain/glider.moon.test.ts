import { describe, it, expect, afterEach } from 'vitest';
import { newGlider, stepGlider } from './glider';
import { setBody, setPlanetRadius, G0, MOON_GRAVITY, ORBIT } from './orbit';

afterEach(() => setPlanetRadius(null));
const env = { windX: 0, windY: 0, air: () => 0 };
const finite = (g: ReturnType<typeof newGlider>) => [g.x, g.y, g.z, g.vx, g.vy, g.vz, ...g.fwd, ...g.top, g.wx, g.wy, g.wz, g.psi, g.alpha].every(Number.isFinite);

describe('a rocket launch from the moon', () => {
  for (const [name, mode] of [['straight up from rest', 'rest'], ['with the assist holding prograde', 'sas']] as const) it(`stays finite ${name}`, () => {
    setBody(713, { g: G0 * MOON_GRAVITY, airless: true });
    const g = newGlider(0, 0, 0.4, 1); g.landed = false; g.vx = g.vy = 0; g.vz = mode === 'rest' ? 0 : 1; g.fuel = 22; g.fwd = [0, 0, 1]; g.top = [-1, 0, 0]; g.wx = 0; g.wy = -1; g.wz = 0;
    for (let i = 0; i < 600; i++) { stepGlider(g, { pitch: 0, roll: 0, yaw: 0, rocket: i < 200, attHold: true, space: i > 60 }, env, 1 / 60); if (!finite(g)) throw new Error(`not finite at step ${i}: ${JSON.stringify([g.z, g.vz, g.fwd, g.alpha])}`); }
    expect(g.z).toBeGreaterThan(20); expect(ORBIT.R).toBeCloseTo(713, 0); expect(ORBIT.THRUST).toBeCloseTo(40 * Math.sqrt(MOON_GRAVITY), 6);
  });
});
