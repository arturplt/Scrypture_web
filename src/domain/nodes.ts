/**
 * Manoeuvre nodes: where the plane will be on its orbit some seconds from now, and what orbit a burn there would leave it on. Pure Kepler maths on top of `orbitElements`
 * (orbit.ts): the orbit is a 2D ellipse about the planet's centre, the state is (radius, radial speed, tangential speed) and a burn changes the two speeds.
 * A node is {t, pro, rad}: t seconds from now, a prograde delta-v (negative: retrograde) and a radial one (positive: away from the planet), both m/s.
 * The planner window draws the predicted orbit, and the `node` SAS mode (sas.ts) flies the burn: the nose is turned to the burn's direction and the rocket runs for `burnSeconds`.
 */
import { MU, ORBIT, orbitElements, type OrbitElements } from './orbit';

const TAU = Math.PI * 2;

/** The plane's state about the planet's centre: r from the centre (ORBIT.R + height), vr up and vt along the ground. */
export interface OrbState { r: number; vr: number; vt: number }
/** `nrm` is the burn out of the orbit's plane (positive: towards the orbit's normal, the way the angular momentum points); left out it is 0. */
export interface Node { t: number; pro: number; rad: number; nrm?: number }
export const newNode = (t = 60): Node => ({ t, pro: 0, rad: 0, nrm: 0 });

/** The state from a glider's height above sea level, horizontal speed and climb. */
export const stateOf = (h: number, vh: number, vz: number): OrbState => ({ r: ORBIT.R + Math.max(0, h), vr: vz, vt: Math.abs(vh) });
/** The orbit a state flies (apo, peri are heights above sea level, as `orbitElements` gives them). */
export const elementsOfState = (s: OrbState): OrbitElements => orbitElements(s.r - ORBIT.R, s.vt, s.vr);

/** An orbit as numbers: semi-major axis, eccentricity, mean motion, angular momentum, mean anomaly now (0 at periapsis). Null when the path is not bound (escape). */
export interface Kep { a: number; e: number; n: number; L: number; M: number }
export function kepOf(s: OrbState): Kep | null {
  const L = s.r * s.vt, eps = (s.vr * s.vr + s.vt * s.vt) / 2 - MU / s.r;
  if (!(eps < 0) || !(L > 0)) return null;
  const a = -MU / (2 * eps), e = Math.sqrt(Math.max(0, 1 + (2 * eps * L * L) / (MU * MU)));
  const E0 = Math.acos(Math.max(-1, Math.min(1, e < 1e-9 ? 1 : (1 - s.r / a) / e))), M0 = E0 - e * Math.sin(E0);
  return { a, e, n: Math.sqrt(MU / (a * a * a)), L, M: s.vr >= 0 ? M0 : TAU - M0 };
}

/** The eccentric anomaly for a mean anomaly (Newton's method on Kepler's equation). */
function eccentric(M: number, e: number): number {
  let E = e < 0.8 ? M : Math.PI;
  for (let i = 0; i < 30; i++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-12) break; }
  return E;
}

/** Where the plane is `t` seconds on (t may be negative), with nothing but gravity acting. */
export function stateAfter(k: Kep, t: number): OrbState & { nu: number } {
  const M = (((k.M + k.n * t) % TAU) + TAU) % TAU, E = eccentric(M, k.e), nu = 2 * Math.atan2(Math.sqrt(1 + k.e) * Math.sin(E / 2), Math.sqrt(1 - k.e) * Math.cos(E / 2));
  const r = k.a * (1 - k.e * Math.cos(E)), mu_L = MU / k.L;
  return { r, vr: mu_L * k.e * Math.sin(nu), vt: mu_L * (1 + k.e * Math.cos(nu)), nu };
}

/** The state after a burn: `pro` along the velocity, `rad` straight up from the planet (both m/s, either sign). */
export function afterBurn(s: OrbState, pro: number, rad: number, nrm = 0): OrbState {
  const v = Math.hypot(s.vr, s.vt) || 1;
  return { r: s.r, vr: s.vr + pro * (s.vr / v) + rad, vt: Math.max(1e-6, Math.hypot(s.vt + pro * (s.vt / v), nrm)) };   // (a sideways burn turns the orbit's plane: the speed along the ground gains its size, the shape of the orbit follows)
}

/**
 * A node's burn as one vector in the orbit's plane: its size (m/s) and its angle off the flight path in the vertical plane (the nose angle the thin-air steering uses, sas.ts: 0 prograde, pi
 * retrograde, positive nose up). `pro` is along the velocity and `rad` along the line from the planet's centre, so the two are not at right angles unless the plane is level: with `s` (the
 * state at the burn) the vector is worked out exactly; without it the plane is taken as level.
 */
export function burnVector(n: Node, s?: OrbState): { dv: number; angle: number; roll: number } {
  const c = s ? s.vr / (Math.hypot(s.vr, s.vt) || 1) : 0, nrm = n.nrm ?? 0;   // r-hat . v-hat
  const along = n.pro + n.rad * c, up = n.rad * Math.sqrt(Math.max(0, 1 - c * c));
  if (Math.abs(nrm) < 1e-9) return { dv: Math.hypot(along, up), angle: Math.atan2(up, along), roll: 0 };   // (in the vertical plane: the nose goes up or down, the wings stay level)
  // (out of the plane: the wings turn about the flight path by `roll` (0 = up, +-pi/2 = along the normal) and the nose goes `angle` off the path towards what is then the wings' up)
  const across = Math.hypot(up, nrm);
  return { dv: Math.hypot(along, across), angle: Math.atan2(across, along), roll: Math.atan2(nrm, up) };
}
/** The total delta-v of a node (m/s). */
export const nodeDv = (n: Node, s?: OrbState): number => burnVector(n, s).dv;
/** Seconds of rocket for a delta-v (the stage gives ORBIT.THRUST m/s^2 along the nose). */
export const burnSeconds = (dv: number): number => dv / ORBIT.THRUST;
/** The direction of a node's burn from the velocity, in the vertical plane: 0 prograde, +-pi/2 radial out/in, pi retrograde (the nose angle the thin-air steering uses, see sas.ts). */
export const burnAngle = (n: Node, s?: OrbState): number => burnVector(n, s).angle;

export interface NodePrediction {
  /** The state at the node, and the orbit before and after the burn. */
  at: (OrbState & { nu: number }) | null; before: OrbitElements | null; after: OrbitElements | null;
  /** Seconds of burn, and whether the stage has enough fuel for it. */
  burn: number; enough: boolean;
  /** The highest the orbit after the burn reaches, above sea level (m); Infinity on an escape path. */
  apo: number;
}
/** What a node does to the orbit the plane is on: its state now, the node's time and burn. */
export function predictNode(now: OrbState, node: Node, fuel: number): NodePrediction {
  const k = kepOf(now);
  if (!k) { const burn = burnSeconds(nodeDv(node, now)); return { at: null, before: elementsOfState(now), after: null, burn, enough: burn <= fuel, apo: Infinity }; }
  const at = stateAfter(k, node.t), burn = burnSeconds(nodeDv(node, at)), post = afterBurn(at, node.pro, node.rad, node.nrm ?? 0), after = elementsOfState(post);
  return { at, before: elementsOfState(now), after, burn, enough: burn <= fuel + 1e-9, apo: after.apo };
}

/** Points of an orbit for drawing: positions (x east of the planet's centre, y north) of `count` equal steps of the mean anomaly, in the orbit's own plane (periapsis towards +x). */
export function orbitPoints(k: Kep, count = 96): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < count; i++) { const E = eccentric((i / count) * TAU, k.e), x = k.a * (Math.cos(E) - k.e), y = k.a * Math.sqrt(1 - k.e * k.e) * Math.sin(E); out.push([x, y]); }
  return out;
}

// ---- helpers the planner's buttons use -------------------------------------------------------------------------------------------------------

/** The time (s from now) of the next periapsis or apoapsis of an orbit, at least a few seconds ahead so a burn can still be set up. */
export function nodeAtApsis(el: OrbitElements, which: 'ap' | 'pe'): number {
  const t = which === 'ap' ? el.tApo : el.tPeri;
  return Number.isFinite(t) ? Math.max(5, t) : 30;
}

/**
 * The burn that makes the orbit circular from a state: the speed along the ground becomes the circular speed at that radius and the climb goes to nothing. `pro` is along the velocity
 * and `rad` along the line from the planet's centre (see `afterBurn`), so the wanted change (-vr, vc - vt) in (up, along) is split into the two. At an apsis (vr = 0) it is just vc - vt.
 */
export function circulariseNode(s: OrbState, t = 0): Node {
  const vc = Math.sqrt(MU / s.r), v = Math.hypot(s.vr, s.vt) || 1, pro = ((vc - s.vt) * v) / Math.max(1e-6, s.vt), rad = -s.vr - (pro * s.vr) / v;
  return { t, pro, rad };
}
/** The circularising node at the next apsis of the orbit the plane is on (null on an escape path). */
export function circulariseAt(now: OrbState, which: 'ap' | 'pe'): Node | null {
  const k = kepOf(now); if (!k) return null;
  const t = nodeAtApsis(elementsOfState(now), which);
  return circulariseNode(stateAfter(k, t), t);
}

/**
 * The transfer to the moon: a Hohmann departure burn at the next periapsis (prograde) that lifts the far side of the orbit to the moon's distance (`moonAlt`: height above sea level of the
 * moon's path, taken a little short of it). Returns the node, its delta-v and the time to coast out. Null when the orbit is not bound or already reaches that far.
 */
export function moonTransferNode(now: OrbState, moonAlt: number): { node: Node; dv: number; coast: number } | null {
  const k = kepOf(now); if (!k) return null;
  const t = nodeAtApsis(elementsOfState(now), 'pe'), at = stateAfter(k, t), rp = at.r, ra = ORBIT.R + moonAlt * 0.95;
  if (!(ra > rp + 50)) return null;
  const vp = Math.sqrt((2 * MU * ra) / (rp * (ra + rp))), pro = vp - at.vt, a = (rp + ra) / 2;
  return { node: { t, pro, rad: -at.vr }, dv: Math.hypot(pro, at.vr), coast: Math.PI * Math.sqrt((a * a * a) / MU) };
}
