/**
 * 3D manoeuvre nodes and the patched-conic path ahead: a node is a burn {t, pro, normal, radial} (m/s along the velocity, the orbit's normal, and away from the body) a time `t` from
 * now. `predictPath` coasts the state, applies the burn and reports what the path then does (air, encounter with the moon, escape); `transferWindow` searches for the burn that
 * puts the plane into the moon's sphere of influence soonest.
 */
import { BODIES, MOON, MOON_SOI_R, flightRadius } from './bodies';
import { moonState } from './ephemeris';
import { add, mul, unit, len, dot, cross, elements, type V3 } from './kepler';
import { coast, nextEvent, orbitFrame, swapFrame, type SpaceState, type SpaceEvent } from './space';

export interface Node3 { t: number; pro: number; normal: number; radial: number }
export const newNode3 = (t = 60): Node3 => ({ t, pro: 0, normal: 0, radial: 0 });
export const node3Dv = (n: Node3): number => Math.hypot(n.pro, n.normal, n.radial);

/** The velocity change of a burn as a vector in the frame of a state. */
export function burnVector3(s: SpaceState, n: Pick<Node3, 'pro' | 'normal' | 'radial'>): V3 {
  const f = orbitFrame(s);
  return add(add(mul(f.pro, n.pro), mul(f.normal, n.normal)), mul(f.radial, n.radial));
}
/** The state right after a burn. */
export function afterBurn3(s: SpaceState, n: Pick<Node3, 'pro' | 'normal' | 'radial'>): SpaceState {
  return { ...s, v: add(s.v, burnVector3(s, n)) };
}
/** The direction the nose must point for a burn (unit). */
export const burnDir3 = (s: SpaceState, n: Node3): V3 => unit(burnVector3(s, n));

export interface PathPrediction {
  /** The state at the node, and just after the burn. */
  at: SpaceState; after: SpaceState;
  /** What the coast after the burn runs into within `tMax`. */
  event: SpaceEvent;
  /** The distance of closest approach to the moon during the coast (planet frame, m), and when (s after the burn). Infinity if not sampled. */
  moonMiss: number;
}
export function predictPath(s: SpaceState, n: Node3, tMax: number): PathPrediction {
  const at = coast(s, Math.max(0, n.t)), after = afterBurn3(at, n), event = nextEvent(after, tMax);
  return { at, after, event, moonMiss: Infinity };
}

/** The lowest point (m from the moon's centre) the path passes at the moon after entering its sphere at `dt` seconds on, or null when it does not come in. */
function moonPeri(after: SpaceState, horizon: number): { peri: number; dt: number } | null {
  const ev = nextEvent(after, horizon); if (ev.kind !== 'soi-in') return null;
  const m = swapFrame(coast(after, ev.dt)), el = elements({ r: m.r, v: m.v }, MOON.mu);
  return el.tPeri > 0 || !el.bound ? { peri: el.peri, dt: ev.dt } : null;
}
/** How low over the moon a transfer is aimed: a little above the height where the moon's own flight physics begins, so the capture burn is still flown in space. */
export const MOON_AIM = flightRadius(MOON) * 1.3;

/**
 * The soonest burn (from a roughly circular orbit about the planet) that carries the plane into the moon's sphere of influence within `horizon` seconds and passes the moon low
 * (about `MOON_AIM` from its centre): the departure time is the first one that meets the moon at all, then the size of the prograde burn and a small sideways one are searched for the
 * closest pass to the aim. Null if none meets the moon (the orbit is not a planet orbit, or no luck in the span).
 */
export function transferWindow(s: SpaceState, span = 3000, horizon = 3000): { node: Node3; arrive: number; peri: number } | null {
  if (s.body !== 'planet') return null;
  const planet = BODIES.planet, moonA = 9 * planet.R, steps = 120;
  for (let i = 0; i < steps; i++) {
    const t = 15 + (span * i) / steps, at = coast(s, t), r = len(at.r), v = len(at.v);   // (15 s of lead: time to turn the nose)
    if (r >= moonA * 0.9) continue;
    const vT = Math.sqrt(planet.mu * (2 / r - 2 / (r + moonA * 0.97)));
    let best: { node: Node3; arrive: number; peri: number; k: number } | null = null;
    const score = (peri: number, nrm: number) => Math.abs(peri - MOON_AIM) + Math.abs(nrm) * 3;
    const tryIt = (k: number, nrm: number) => {
      const n: Node3 = { t, pro: vT * k - v, normal: nrm, radial: 0 }, hit = moonPeri(afterBurn3(at, n), horizon);
      if (hit && (!best || score(hit.peri, nrm) < score(best.peri, best.node.normal))) best = { node: n, arrive: t + hit.dt, peri: hit.peri, k };
    };
    for (let k = 0.96; k <= 1.1001; k += 0.005) tryIt(k, 0);   // (a coarse sweep of the burn's size, then the neighbourhood of the best with a sideways push)
    if (best) { const k0 = (best as { k: number }).k; for (const nrm of [0, 3, -3, 7, -7, 11, -11]) for (const dk of [-0.005, -0.0025, 0, 0.0025, 0.005]) if (nrm || dk) tryIt(k0 + dk, nrm); }
    if (best) { const { node, arrive, peri } = best as { node: Node3; arrive: number; peri: number }; return { node, arrive, peri }; }
  }
  return null;
}

/** The burn at `s` (a time `t` from now) that makes the orbit circular there: the velocity becomes the circular speed along the orbit's direction of travel at that radius (works on a hyperbola too). */
export function circulariseNode3(s: SpaceState, t = 0): Node3 {
  const at = coast(s, Math.max(0, t)), f = orbitFrame(at), mu = BODIES[s.body].mu, r = len(at.r), vc = Math.sqrt(mu / r);
  const tang = unit(cross(f.normal, f.radial)), want = mul(tang, vc), d = add(want, mul(at.v, -1));
  return { t, pro: dot(d, f.pro), normal: dot(d, f.normal), radial: dot(d, f.radial) };
}
/**
 * The burn that lowers the opposite side of the orbit to `rTarget` (m from the centre): at an apsis `t` seconds on, the speed becomes the one that leaves that point as the high end of an
 * orbit reaching down to `rTarget` (vis-viva). Retrograde when the target is lower. Used to come down from orbit: the low point is where the plane meets the air or the moon's ground.
 */
export function deorbitNode3(s: SpaceState, t: number, rTarget: number): Node3 {
  const at = coast(s, Math.max(0, t)), mu = BODIES[s.body].mu, r = len(at.r), vNew = Math.sqrt((2 * mu * rTarget) / (r * (r + rTarget)));
  return { t, pro: vNew - len(at.v), normal: 0, radial: 0 };
}
/** The time (s from now) of the next periapsis / apoapsis of the orbit about the state's body (null when there is none ahead: an unbound path past periapsis, or no apoapsis). */
export function apsisTime(s: SpaceState, which: 'pe' | 'ap'): number | null {
  const el = elements({ r: s.r, v: s.v }, BODIES[s.body].mu), t = which === 'pe' ? el.tPeri : el.tApo;
  return Number.isFinite(t) && t > 0 ? t : null;
}

/** The planar node (nodes.ts) as a 3D one. */
export const node3Of = (n: { t: number; pro: number; rad: number; nrm?: number }): Node3 => ({ t: n.t, pro: n.pro, normal: n.nrm ?? 0, radial: n.rad });

/**
 * What the planner draws: the path ahead seen from above the plane of the orbit the plane is on now (x towards where the plane is, y a quarter turn on along its motion), as points
 * in metres from the body's centre. `post` is the path after the node's burn, as far as the first event (the moon's sphere of influence, the air) or one lap; `moon` is the moon now (not counted in `reach`)
 * and `moonAt` where it will be when the plane gets to its sphere (planet frame only); `tilt` is the angle between the planes of the two orbits (rad).
 */
export interface PathPreview {
  cur: [number, number][]; post: [number, number][]; me: [number, number]; node: [number, number] | null;
  moon: [number, number] | null; moonAt: [number, number] | null; soi: number;
  /** The same points in 3D (the body's frame, m), for views that draw in another plane. */
  raw: { cur: V3[]; post: V3[]; node: V3 | null; moonAt: V3 | null };
  /** The orbit after the burn (null when there is no node). */
  afterEl: { apo: number; peri: number; bound: boolean } | null;
  event: SpaceEvent; /** Seconds from now to the event on the path after the burn (the node's own time included). */ eventAt: number | null; tilt: number; reach: number;
}
export function previewPath(s: SpaceState, n: Node3 | null, horizon = 6000): PathPreview {
  const mu = BODIES[s.body].mu, ex = unit(s.r), nh = unit(cross(s.r, s.v)), ey = cross(nh, ex);
  const P = (p: V3): [number, number] => [dot(p, ex), dot(p, ey)];
  const lap = (st: SpaceState, cap: number, exact = false): { pts: [number, number][]; raw: V3[]; end: number } => {   // the path in 160 steps over one lap (or `cap` seconds, whichever is shorter)
    const el = elements(st, mu), T = exact || !el.bound ? cap : Math.min(cap, el.period), pts: [number, number][] = [], raw: V3[] = [];
    for (let i = 0; i <= 160; i++) { const q = coast(st, (T * i) / 160).r; raw.push(q); pts.push(P(q)); }
    return { pts, raw, end: T };
  };
  const l0 = lap(s, horizon), cur = l0.pts, out: PathPreview = { cur, raw: { cur: l0.raw, post: [], node: null, moonAt: null }, post: [], me: P(s.r), node: null, moon: null, moonAt: null, soi: MOON_SOI_R, afterEl: null, event: { kind: 'none', dt: 0 }, eventAt: null, tilt: 0, reach: 0 };
  if (s.body === 'planet') out.moon = P(moonState(s.t).r);
  if (n) {
    const p = predictPath(s, n, horizon), tn = Math.max(0, n.t), ev = p.event;
    { const ea = elements({ r: p.after.r, v: p.after.v }, mu); out.afterEl = { apo: ea.apo, peri: ea.peri, bound: ea.bound }; }
    out.node = P(p.at.r); out.event = ev; out.eventAt = ev.kind === 'none' ? null : tn + ev.dt;
    out.tilt = Math.acos(Math.max(-1, Math.min(1, dot(unit(cross(p.after.r, p.after.v)), nh))));
    const stop = ev.kind === 'none' ? horizon : ev.dt, post = lap(p.after, stop, ev.kind !== 'none');
    out.post = post.pts; out.raw.post = post.raw; out.raw.node = p.at.r;
    if (ev.kind === 'soi-in' && s.body === 'planet') { const mr = moonState(s.t + tn + ev.dt).r; out.moonAt = P(mr); out.raw.moonAt = mr; }
  }
  let reach = 0; for (const q of [...out.cur, ...out.post, ...(out.moonAt ? [out.moonAt] : [])]) reach = Math.max(reach, Math.hypot(q[0], q[1]));
  out.reach = reach; return out;
}
