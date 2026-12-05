/**
 * 3D manoeuvre nodes and the patched-conic path ahead: a node is a burn {t, pro, normal, radial} (m/s along the velocity, the orbit's normal, and away from the body) a time `t` from
 * now. `predictPath` coasts the state, applies the burn and reports what the path then does (air, encounter with the moon, escape); `transferWindow` searches for the burn that
 * puts the plane into the moon's sphere of influence soonest.
 */
import { BODIES, MOON_SOI_R } from './bodies';
import { moonState } from './ephemeris';
import { add, mul, unit, len, dot, cross, elements, type V3 } from './kepler';
import { coast, nextEvent, orbitFrame, type SpaceState, type SpaceEvent } from './space';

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

/**
 * The soonest prograde burn (from a roughly circular orbit about the planet) that carries the plane into the moon's sphere of influence within `horizon` seconds. Tries departure
 * times over `span` seconds and a few sizes of burn around the Hohmann one; null if none meets the moon (the orbit is not a planet orbit, or no luck in the span).
 */
export function transferWindow(s: SpaceState, span = 3000, horizon = 3000): { node: Node3; arrive: number } | null {
  if (s.body !== 'planet') return null;
  const planet = BODIES.planet, moonA = 9 * planet.R;
  let best = null as { node: Node3; arrive: number } | null;
  const steps = 120;
  for (let i = 0; i < steps; i++) {
    const t = (span * i) / steps, at = coast(s, t), r = len(at.r), v = len(at.v);
    if (r >= moonA * 0.9) continue;
    const vTransfer = Math.sqrt(planet.mu * (2 / r - 2 / (r + moonA * 0.97)));
    for (const k of [1, 0.985, 1.015, 1.03, 1.05]) {
      const pro = vTransfer * k - v, n: Node3 = { t, pro, normal: 0, radial: 0 };
      if (best && t > best.node.t) break;
      const ev = nextEvent(afterBurn3(at, n), horizon);
      if (ev.kind === 'soi-in' && (!best || t < best.node.t)) { best = { node: n, arrive: t + ev.dt }; break; }
    }
    if (best) break;
  }
  return best;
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
  event: SpaceEvent; /** Seconds from now to the event on the path after the burn (the node's own time included). */ eventAt: number | null; tilt: number; reach: number;
}
export function previewPath(s: SpaceState, n: Node3 | null, horizon = 6000): PathPreview {
  const mu = BODIES[s.body].mu, ex = unit(s.r), nh = unit(cross(s.r, s.v)), ey = cross(nh, ex);
  const P = (p: V3): [number, number] => [dot(p, ex), dot(p, ey)];
  const lap = (st: SpaceState, cap: number): { pts: [number, number][]; raw: V3[]; end: number } => {   // the path in 160 steps over one lap (or `cap` seconds, whichever is shorter)
    const el = elements(st, mu), T = Math.min(cap, el.bound ? el.period : cap), pts: [number, number][] = [], raw: V3[] = [];
    for (let i = 0; i <= 160; i++) { const q = coast(st, (T * i) / 160).r; raw.push(q); pts.push(P(q)); }
    return { pts, raw, end: T };
  };
  const l0 = lap(s, horizon), cur = l0.pts, out: PathPreview = { cur, raw: { cur: l0.raw, post: [], node: null, moonAt: null }, post: [], me: P(s.r), node: null, moon: null, moonAt: null, soi: MOON_SOI_R, event: { kind: 'none', dt: 0 }, eventAt: null, tilt: 0, reach: 0 };
  if (s.body === 'planet') out.moon = P(moonState(s.t).r);
  if (n) {
    const p = predictPath(s, n, horizon), tn = Math.max(0, n.t), ev = p.event;
    out.node = P(p.at.r); out.event = ev; out.eventAt = ev.kind === 'none' ? null : tn + ev.dt;
    out.tilt = Math.acos(Math.max(-1, Math.min(1, dot(unit(cross(p.after.r, p.after.v)), nh))));
    const stop = ev.kind === 'none' ? horizon : ev.dt, post = lap(p.after, stop);
    out.post = post.pts; out.raw.post = post.raw; out.raw.node = p.at.r;
    if (ev.kind === 'soi-in' && s.body === 'planet') { const mr = moonState(s.t + tn + ev.dt).r; out.moonAt = P(mr); out.raw.moonAt = mr; }
  }
  let reach = 0; for (const q of [...out.cur, ...out.post, ...(out.moonAt ? [out.moonAt] : [])]) reach = Math.max(reach, Math.hypot(q[0], q[1]));
  out.reach = reach; return out;
}
