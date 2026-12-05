/**
 * Where the moon and the sun are at a time `t` (seconds of play), in the physics frame: the planet's centre is the origin, +z is the sun's plane's normal. The moon is on a Kepler
 * orbit (a small eccentricity, 5 degrees of tilt, the line of nodes slowly turning so eclipse seasons come and go); the sun's direction goes round once a "year" (cosmetic).
 */
import { MOON_ORBIT, PLANET } from './bodies';
import { propagate, type State3, type V3 } from './kepler';

export const YEAR_S = 560 * 60;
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
  return { r: rotate(s0.r, peri0, inc, O), v: rotate(s0.v, peri0, inc, O) };
}
/** The direction of the sun from the planet (unit). */
export function sunDir(t: number): V3 { const L = (TAU * t) / YEAR_S; return [Math.cos(L), Math.sin(L), 0]; }
