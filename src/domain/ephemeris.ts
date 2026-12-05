/**
 * Where the moon is at a time `t` (seconds of play), in the physics frame: the planet-fixed cube frame, the planet's centre the origin. The moon is on a Kepler orbit (a small
 * eccentricity, 5 degrees of tilt from the ecliptic, the plane the sun goes round in; the line of nodes slowly turning so eclipse seasons come and go).
 */
import { MOON_ORBIT, PLANET } from './bodies';
import { propagate, add, sub, mul, dot, cross, unit, type State3, type V3 } from './kepler';
import { eclipticToCube } from './celestial';

const TAU = Math.PI * 2;

/** Rotate by the orbit's angles: argument of periapsis w, inclination i, node Omega (z-x-z). */
function rotate(p: V3, w: number, i: number, O: number): V3 {
  const cw = Math.cos(w), sw = Math.sin(w), ci = Math.cos(i), si = Math.sin(i), cO = Math.cos(O), sO = Math.sin(O);
  const x1 = p[0] * cw - p[1] * sw, y1 = p[0] * sw + p[1] * cw, z1 = p[2];
  const y2 = y1 * ci - z1 * si, z2 = y1 * si + z1 * ci;
  return [x1 * cO - y2 * sO, x1 * sO + y2 * cO, z2];
}
/** The moon's state about the planet at time t (the node turns slowly: the whole orbit is turned with it, and the speed along it, to within the precession's tiny rate). */
export function moonState(t: number): State3 {
  const { a, e, inc, node0, peri0, M0, nodePeriod } = MOON_ORBIT, mu = PLANET.mu;
  // The state at periapsis in the orbit's plane, then propagated by the mean anomaly it starts with plus the time.
  const rp = a * (1 - e), vp = Math.sqrt((mu / a) * ((1 + e) / (1 - e)));
  const n = Math.sqrt(mu / (a * a * a));
  const s0 = propagate({ r: [rp, 0, 0], v: [0, vp, 0] }, mu, (M0 / n) + t);
  const O = node0 - (TAU * t) / nodePeriod;
  const r = rotate(s0.r, peri0, inc, O), v = rotate(s0.v, peri0, inc, O);
  return { r: eclipticToCube(r[0], r[1], r[2]), v: eclipticToCube(v[0], v[1], v[2]) };   // (written along the ecliptic, turned into the planet-fixed frame that the ground and the physics use)
}

/**
 * The moon world's frame: its ground is fixed (the spin is a picture, as the planet's), +x of the moon's own cube frame looks at the planet as it stood at time `t0` (the moon is tidally
 * locked), +z is the orbit's normal. The frame stays where it was when the plane came in (a visit is a few minutes: the moon's own turn is left out), so these map between the planet's
 * frame and that one for a visit that began at `t0`.
 */
export function moonBasis(t0: number): [V3, V3, V3] {
  const m = moonState(t0), ex = unit(mul(m.r, -1)), ez = unit(cross(m.r, m.v)), ey = cross(ez, ex);
  return [ex, ey, ez];
}
/** A state about the planet, as the moon's frame has it (centre at the moon): for a visit that began at t0, `t` now. */
export function toMoonFrame(t0: number, t: number, s: State3): State3 {
  const m = moonState(t), [ex, ey, ez] = moonBasis(t0), r = sub(s.r, m.r), v = sub(s.v, m.v);
  return { r: [dot(r, ex), dot(r, ey), dot(r, ez)], v: [dot(v, ex), dot(v, ey), dot(v, ez)] };
}
/** The inverse of `toMoonFrame`. */
export function fromMoonFrame(t0: number, t: number, s: State3): State3 {
  const m = moonState(t), [ex, ey, ez] = moonBasis(t0);
  const lift = (p: V3): V3 => add(add(mul(ex, p[0]), mul(ey, p[1])), mul(ez, p[2]));
  return { r: add(m.r, lift(s.r)), v: add(m.v, lift(s.v)) };
}
/** A direction (an attitude vector) given about the planet, as the moon frame of a visit that began at t0 has it; and back. */
export function dirToMoon(t0: number, v: V3): V3 { const [ex, ey, ez] = moonBasis(t0); return [dot(v, ex), dot(v, ey), dot(v, ez)]; }
export function dirFromMoon(t0: number, v: V3): V3 { const [ex, ey, ez] = moonBasis(t0); return add(add(mul(ex, v[0]), mul(ey, v[1])), mul(ez, v[2])); }
