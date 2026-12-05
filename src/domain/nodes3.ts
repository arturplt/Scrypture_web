/**
 * 3D manoeuvre nodes and the patched-conic path ahead: a node is a burn {t, pro, normal, radial} (m/s along the velocity, the orbit's normal, and away from the body) a time `t` from
 * now. `predictPath` coasts the state, applies the burn and reports what the path then does (air, encounter with the moon, escape); `transferWindow` searches for the burn that
 * puts the plane into the moon's sphere of influence soonest.
 */
import { BODIES } from './bodies';
import { add, mul, unit, len, type V3 } from './kepler';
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
