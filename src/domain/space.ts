/**
 * Space mode: the plane's state about one body as a 3D position and velocity (the body's frame, centre at the origin), a nose direction, and the time. Coasting is exact (kepler.ts,
 * so it can ride rails at any warp); a burn kicks the velocity along the nose between exact hops. The moon is on rails about the planet (ephemeris.ts): crossing its sphere of
 * influence changes the body the state is about (`swapFrame`), the position and velocity continuous in the planet's frame. Pure; WorldMap mirrors it into the chart glider.
 */
import { BODIES, MOON, MOON_SOI_R, PLANET, flightRadius, type Body, type BodyId } from './bodies';
import { moonState } from './ephemeris';
import { propagate, add, sub, mul, len, dot, unit, cross, type V3 } from './kepler';

export interface SpaceState { body: BodyId; r: V3; v: V3; t: number; nose: V3; thrust: number }
export const newSpace = (body: BodyId, r: V3, v: V3, t: number, nose?: V3): SpaceState => ({ body, r, v, t, nose: nose ?? unit(v), thrust: 0 });

/** The state about the other body (planet <-> moon) at the same instant. */
export function swapFrame(s: SpaceState): SpaceState {
  const m = moonState(s.t);
  return s.body === 'planet'
    ? { ...s, body: 'moon', r: sub(s.r, m.r), v: sub(s.v, m.v) }
    : { ...s, body: 'planet', r: add(s.r, m.r), v: add(s.v, m.v) };
}

/** Coast on rails: `dt` seconds, gravity of the body only. */
export function coast(s: SpaceState, dt: number): SpaceState {
  const p = propagate({ r: s.r, v: s.v }, BODIES[s.body].mu, dt);
  return { ...s, r: p.r, v: p.v, t: s.t + dt };
}

/** Physics step with the rocket at `accel` m/s^2 along the nose (0 = coast): short hops of exact motion with the thrust kicked in at the half. */
export function stepSpace(s: SpaceState, accel: number, dt: number, maxHop = 0.05): SpaceState {
  if (!(accel > 0)) return coast(s, dt);
  let cur = s, left = dt;
  while (left > 1e-12) {
    const h = Math.min(maxHop, left), k = accel * h / 2;
    const a = { ...cur, v: add(cur.v, mul(cur.nose, k)) };
    const b = coast(a, h);
    cur = { ...b, v: add(b.v, mul(cur.nose, k)) }; left -= h;
  }
  return cur;
}

export type EventKind = 'air' | 'soi-in' | 'soi-out' | 'none';
export interface SpaceEvent { kind: EventKind; /** Seconds from now. */ dt: number }

/** The signed margin of the state at `dt` seconds on to each event: negative = the event has happened. */
function margins(s: SpaceState, dt: number): { air: number; soi: number } {
  const c = coast(s, dt), b: Body = BODIES[s.body];
  if (s.body === 'planet') { const m = moonState(c.t); return { air: len(c.r) - flightRadius(b), soi: len(sub(c.r, m.r)) - MOON_SOI_R }; }
  return { air: len(c.r) - flightRadius(b), soi: MOON_SOI_R - len(c.r) };
}
/**
 * The first thing that changes the game within `tMax` seconds of coasting: dropping into the air (or to flight height over the moon), entering the moon's sphere of influence, or
 * leaving it. The path is sampled finely and the crossing found by bisection.
 */
export function nextEvent(s: SpaceState, tMax: number): SpaceEvent {
  const b = BODIES[s.body], speed = len(s.v) || 1, step = Math.max(0.5, Math.min(20, (MOON.R * 0.5) / speed, tMax / 4000));
  const n0 = margins(s, 0);
  let prev = n0, tp = 0;
  for (let t = step; t <= tMax + step; t += step) {
    const tt = Math.min(t, tMax), m = margins(s, tt);
    const hit = m.air < 0 && prev.air >= 0 ? 'air' : s.body === 'planet' ? (m.soi < 0 && prev.soi >= 0 ? 'soi-in' : null) : (m.soi < 0 && prev.soi >= 0 ? 'soi-out' : null);
    if (hit) {
      let lo = tp, hi = tt;
      for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2, mm = margins(s, mid), v = hit === 'air' ? mm.air : mm.soi; if (v < 0) hi = mid; else lo = mid; }
      return { kind: hit, dt: hi };
    }
    prev = m; tp = tt; if (tt >= tMax) break;
  }
  void b;
  return { kind: 'none', dt: tMax };
}

/** The orbit's normal, prograde and radial unit vectors (for the burn directions and SAS modes). */
export function orbitFrame(s: SpaceState): { pro: V3; normal: V3; radial: V3 } {
  const normal = unit(cross(s.r, s.v)), radial = unit(s.r), pro = unit(s.v);
  void dot;
  return { pro, normal, radial };
}
export { PLANET, MOON };
