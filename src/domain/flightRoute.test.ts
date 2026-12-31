import { describe, it, expect, beforeAll } from 'vitest';
import { World } from './worldgen';
import { canonInto, cubeRadius, newCanon } from './cube';
import { ORBIT, setPlanetRadius } from './orbit';
import { newGlider, reframeGlider } from './glider';
import { flyRoute, PHASE_AT, ROUTE_END, ROUTE_ID, SUMMIT, phaseAt, routeAltitude, routeAt, routeWorld } from './flightRoute';

/** The route is only worth comparing if it stays what it says it is: these fail when the terrain of the seed or the route's own numbers change. */
describe('the flight test route', () => {
  let world: World;
  const at = (t: number) => { const p = routeAt(t), gnd = world.groundZAt(p.x, p.y), z = routeAltitude(t, p.alt, gnd); return { ...p, gnd, z, agl: z - gnd }; };
  const span = (a: number, b: number, dt = 0.05) => Array.from({ length: Math.floor((b - a) / dt) }, (_, i) => at(a + i * dt));
  beforeAll(() => { const s = routeWorld(); world = new World(s.seed, [], 'terraced', null, s.size!, undefined); world.activate(); setPlanetRadius(cubeRadius(s.size!)); });

  it('turns the ?perf counters on by its address alone, and is the same flight every time it is asked', () => {
    expect(ROUTE_ID).toMatch(/perf/);
    expect(routeAt(27.3)).toEqual(routeAt(27.3));
  });
  it('starts and ends standing on land, and is in the air between', () => {
    for (const t of [0, ROUTE_END]) { const p = at(t); expect(p.landed).toBe(true); expect(p.agl).toBe(0); expect(world.layerAt(p.x, p.y)).toBeGreaterThan(0); }
    for (const p of span(1.05, PHASE_AT.rest - 0.1)) { expect(p.landed).toBe(false); expect(p.agl).toBeGreaterThan(0); }
  });
  it('passes low over the snowy summit, turns sharply back and passes over the snow again', () => {
    const near = (a: number, b: number) => Math.min(...span(a, b).map(p => Math.hypot(p.x - SUMMIT.x, p.y - SUMMIT.y)));
    expect(world.layerAt(SUMMIT.x, SUMMIT.y)).toBeGreaterThanOrEqual(60);
    expect(near(24, 28)).toBeLessThan(10); expect(near(30, 35)).toBeLessThan(40);
    expect(Math.min(...span(24, 35).map(p => p.agl))).toBeLessThan(30);
    expect(Math.max(...span(28, 31).map(p => Math.abs(p.turn)))).toBeGreaterThan(1);   // (over 57 degrees a second)
  });
  it('crosses a cut edge low over land, with the coordinates turned', () => {
    const run = span(PHASE_AT.edge, PHASE_AT.ascent), k = run.findIndex(p => p.flips === 1);
    expect(run[0].flips).toBe(0); expect(k).toBeGreaterThan(0);
    expect(run[k].gnd).toBeGreaterThan(0); expect(run[k].agl).toBeLessThan(100);
    expect(Math.hypot(run[k].x - run[k - 1].x, run[k].y - run[k - 1].y)).toBeGreaterThan(100);
  });
  it('goes up through the top of the air and comes back', () => {
    expect(Math.max(...span(PHASE_AT.orbit, PHASE_AT.descent, 0.5).map(p => p.z))).toBeGreaterThan(ORBIT.TOP);
    expect(at(PHASE_AT.landing + 4).z).toBeLessThan(200);
  });
  it('never jumps: between two crossings the plane moves as fast as it says', () => {
    const c = newCanon(), dt = 1 / 60;
    for (let t = 0; t < ROUTE_END - dt; t += dt) {
      const a = routeAt(t), b = routeAt(t + dt); if (a.flips !== b.flips) continue;
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThanOrEqual(Math.max(a.speed, b.speed) * dt * 1.05 + 0.02);
      canonInto(a.x, a.y, c); expect(c.moved || c.cap).toBe(false);
    }
  });
  it('hands the plane over a cut edge in the old face\'s numbers, and the game\'s own turn puts it on the route', () => {
    let k = PHASE_AT.edge; while (routeAt(k + 0.1).flips === routeAt(k).flips) k += 0.1;
    const g = newGlider(), before = routeAt(k), after = routeAt(k + 0.1), c = newCanon();
    flyRoute(g, k + 0.1, k, (x, y) => world.groundZAt(x, y));
    expect(Math.hypot(g.x - before.x, -g.y - before.y)).toBeLessThan(10);
    canonInto(g.x, -g.y, c); expect(c.moved).toBe(true);
    reframeGlider(g, c);
    expect(g.x).toBeCloseTo(after.x, 6); expect(-g.y).toBeCloseTo(after.y, 6); expect(Math.cos(g.psi - after.psi)).toBeCloseTo(1, 9);
  });
  it('names the phase of every moment in order', () => {
    expect(phaseAt(0)).toBe('takeoff'); expect(phaseAt(PHASE_AT.edge)).toBe('edge'); expect(phaseAt(ROUTE_END)).toBe('rest');
  });
});
