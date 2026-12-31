import { describe, expect, it } from 'vitest';
import { TARGET_R, beats, ghostAt, loadBest, makeRoute, routeAim, routeKey, routeLift, saveBest, startRun, stepRun, type RouteGround, type ThermalRoute } from './thermalRoute';
import { World } from './worldgen';
import { newGlider, stepGlider, throwPlane, type GlideEnv } from './glider';

const flat: RouteGround = { layer: () => 2, water: () => false };
const at = (x: number, y: number, o = {}) => ({ x, y, z: 30, psi: 0, phi: 0, landed: false, hard: false, ...o });
describe('a thermal route', () => {
  it('is the same every time, another one for another number, with a dry level ring', () => {
    const a = makeRoute(42, 0, 0, 0, flat)!; expect(makeRoute(42, 0, 0, 0, flat)).toEqual(a); expect(makeRoute(42, 1, 0, 0, flat)!.target).not.toEqual(a.target);
    expect(a.lifts.length).toBeGreaterThanOrEqual(2); expect(Math.hypot(a.target.x, a.target.y)).toBeGreaterThan(150);
    expect(makeRoute(42, 0, 0, 0, { layer: () => -1, water: () => true })).toBeNull();
    expect(makeRoute(42, 0, 0, 0, { ...flat, open: (x, y) => Math.hypot(x, y) < 40 })).toBeNull();
  });
  it('is found in a real world, on land', () => {
    const w = new World(42, undefined, 'terraced'), g: RouteGround = { layer: (x, y) => w.mapLayer(x, y), water: (x, y) => w.mapSample(Math.floor(x), Math.floor(y)) === 0 };
    let found = 0; for (let n = 0; n < 6; n++) { const r = makeRoute(42, n, 0, 0, g); if (r) { found++; expect(g.layer(r.target.x, r.target.y)).toBeGreaterThanOrEqual(0); } }
    expect(found).toBeGreaterThan(0);
  });
  it('lifts in its columns and nowhere else', () => { const r = makeRoute(42, 0, 0, 0, flat)!, l = r.lifts[0]; expect(routeLift(r, l.x, l.y, 0)).toBeGreaterThan(3); expect(routeLift(r, l.x + 500, l.y + 500, 0)).toBe(0); });
  it('ends at home in the ring, short of it outside or after a crash, and only a quicker flight home is a new best', () => {
    const r = makeRoute(42, 0, 0, 0, flat)!, T = r.target, fly = (x: number, y: number, hard = false, secs = 10) => { const run = startRun(r); for (let i = 0; i < secs * 10; i++) stepRun(run, at(x, y), 0.1); return [run, stepRun(run, at(x, y, { landed: true, hard }), 0.1)] as const; };
    const [home, e] = fly(T.x + 3, T.y); expect(e).toBe('home'); expect(stepRun(home, at(T.x, T.y, { landed: true }), 0.1)).toBeNull();
    expect(fly(T.x + 40, T.y)[1]).toBe('short'); expect(fly(T.x, T.y, true)[1]).toBe('short');
    expect(beats(home, null)).toBe(true); expect(beats(home, { ms: 5000, off: 0, ghost: [] })).toBe(false); expect(beats(home, { ms: 50000, off: 0, ghost: [] })).toBe(true); expect(beats(fly(T.x + 40, T.y)[0], null)).toBe(false);
  });
  it('points at the lift, then at the ring once the lift is behind', () => { const r = makeRoute(42, 0, 0, 0, flat)!, run = startRun(r); stepRun(run, at(0, 0), 0.1); expect(routeAim(run).lift).toBe(true); stepRun(run, at(r.target.x, r.target.y), 0.1); expect(routeAim(run).lift).toBe(false); });
  it('plays the best flight back, and keeps it', () => {
    const run = startRun(makeRoute(42, 0, 0, 0, flat)!); for (let i = 0; i < 100; i++) stepRun(run, at(i, 0, { psi: i < 50 ? 3.1 : -3.1 }), 0.1);
    const p = ghostAt(run.rec, 5)!; expect(Math.abs(p.x - 49.5)).toBeLessThan(1); expect(Math.cos(p.psi)).toBeLessThan(-0.99); expect(ghostAt(run.rec, 60)).toBeNull();
    const m = new Map<string, string>(), s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }, key = routeKey('w', run.route);
    for (let i = 0; i < 25; i++) saveBest(`old${i}`, { ms: 1, off: 0, ghost: [] }, i, s);
    saveBest(key, { ms: 9000, off: 2, ghost: run.rec }, 99, s); expect(loadBest(key, s)!.ms).toBe(9000); expect(loadBest('old0', s)).toBeNull(); expect(loadBest('old24', s)).not.toBeNull();
    s.setItem('scrypture.thermalRoutes', '{"x":{"ms":"no"}}'); expect(loadBest('x', s)).toBeNull();
  });
});
describe('flying one', () => {
  /** A plain pilot: turn towards the next place; in rising air keep turning until there is height enough for the rest of the way. */
  const pilot = (rt: ThermalRoute, useLift: boolean) => {
    const g = newGlider(rt.start.x, -rt.start.y, rt.psi, 60), run = startRun(rt); throwPlane(g, rt.start.x, -rt.start.y, rt.psi, 60);
    let i = 0, circling = false, t = 0; const pts = [...(useLift ? rt.lifts : []), rt.target];
    for (; t < 600 && !g.landed; t += 1 / 30) {
      const p = pts[i], d = Math.hypot(p.x - g.x, p.y + g.y), next = pts[i + 1];
      if (next && d < 14) circling = true;
      if (circling && next && g.z > Math.hypot(next.x - p.x, next.y - p.y) / 4 + 25) { circling = false; i++; }
      const want = Math.atan2(-(pts[i].y + g.y), pts[i].x - g.x) + (circling && Math.hypot(pts[i].x - g.x, pts[i].y + g.y) < 14 ? 1.4 : 0), e = Math.atan2(Math.sin(g.psi - want), Math.cos(g.psi - want));
      const bank = Math.max(-0.6, Math.min(0.6, e * 1.2));
      stepGlider(g, { pitch: 0, roll: Math.max(-1, Math.min(1, (bank - g.phi) * 2)), yaw: 0 }, { windX: 0, windY: 0, air: (x: number, y: number, s: number) => routeLift(rt, x, -y, s) } as GlideEnv, 1 / 30);
      stepRun(run, { x: g.x, y: -g.y, z: g.z, psi: g.psi, phi: g.phi, landed: g.landed, hard: false }, 1 / 30);
    }
    return { off: Math.hypot(rt.target.x - g.x, rt.target.y + g.y), t, i, top: Math.max(...run.rec.filter((_, k) => k % 5 === 2)) };
  };
  it('the lift is what makes the ring reachable: a plain pilot gets there with it and falls short without', () => {
    const res = [0, 1, 2, 3].map(n => { const r = makeRoute(42, n, 0, 0, flat)!; return { with: pilot(r, true), without: pilot({ ...r, lifts: [] }, false) }; });
    expect(res.every(r => r.without.off > 60 && r.with.off < TARGET_R)).toBe(true); expect(res.filter(r => r.with.i >= 2).length).toBeGreaterThanOrEqual(3);
  }, 60000);
});
