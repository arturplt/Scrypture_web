/**
 * Two-body motion in 3D, any units: a state is a position and a velocity about a centre with gravitational parameter `mu`. `propagate` moves it along its conic by any time
 * (universal variables: one routine for ellipses, parabolas and hyperbolas), `elements` reads the orbit off it. Pure maths for the space flight modules (space.ts, nodes.ts).
 */
export type V3 = [number, number, number];
export interface State3 { r: V3; v: V3 }

export const add = (a: readonly number[], b: readonly number[]): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: readonly number[], k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: readonly number[]): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: readonly number[]): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Stumpff functions c2(z) = (1 - cos sqrt z) / z, c3(z) = (sqrt z - sin sqrt z) / z^1.5 (series near zero).
function stumpff(z: number): [number, number] {
  if (Math.abs(z) < 1e-6) return [0.5 - z / 24, 1 / 6 - z / 120];
  if (z > 0) { const s = Math.sqrt(z); return [(1 - Math.cos(s)) / z, (s - Math.sin(s)) / (s * s * s)]; }
  const s = Math.sqrt(-z); return [(Math.cosh(s) - 1) / -z, (Math.sinh(s) - s) / (s * s * s)];
}

/** The state `dt` seconds on (dt may be negative), with only the centre's gravity acting. */
export function propagate(st: State3, mu: number, dt: number): State3 {
  if (dt === 0) return { r: [...st.r], v: [...st.v] };
  const r0 = len(st.r), sm = Math.sqrt(mu), vr0 = dot(st.r, st.v) / r0, alpha = 2 / r0 - dot(st.v, st.v) / mu;   // 1/a
  // dt(x) is increasing in the universal anomaly x, so the root is bracketed and Newton's steps that leave the bracket are bisected (a bare Newton from the usual first guess runs away on a fast hyperbola)
  const Fx = (x: number): number => { const z = alpha * x * x, [c2, c3] = stumpff(z), x2 = x * x; return (r0 * vr0 / sm) * x2 * c2 + (1 - alpha * r0) * x2 * x * c3 + r0 * x - sm * dt; };
  const dFx = (x: number): number => { const z = alpha * x * x, [c2, c3] = stumpff(z), x2 = x * x; return (r0 * vr0 / sm) * x * (1 - z * c3) + (1 - alpha * r0) * x2 * c2 + r0; };
  let x = sm * dt / r0, lo: number, hi: number;
  if (dt > 0) { lo = 0; hi = Math.max(x, 1e-9); for (let k = 0; k < 200 && Fx(hi) < 0; k++) { lo = hi; hi *= 2; } }
  else { hi = 0; lo = Math.min(x, -1e-9); for (let k = 0; k < 200 && Fx(lo) > 0; k++) { hi = lo; lo *= 2; } }
  x = (lo + hi) / 2;
  for (let i = 0; i < 100; i++) {
    const F = Fx(x); if (F < 0) lo = x; else hi = x;
    let xn = x - F / dFx(x); if (!(xn > lo && xn < hi)) xn = (lo + hi) / 2;
    if (Math.abs(xn - x) < 1e-13 * Math.max(1, Math.abs(x))) { x = xn; break; }
    x = xn;
  }
  const z = alpha * x * x, [c2, c3] = stumpff(z), x2 = x * x;
  const f = 1 - (x2 / r0) * c2, g = dt - (x2 * x / sm) * c3;
  const r: V3 = add(mul(st.r, f), mul(st.v, g)), rn = len(r);
  const fd = (sm / (rn * r0)) * x * (z * c3 - 1), gd = 1 - (x2 / rn) * c2;
  return { r, v: add(mul(st.r, fd), mul(st.v, gd)) };
}

export interface Elements3 {
  /** Semi-major axis (negative on a hyperbola), eccentricity, inclination to the reference plane (rad), periapsis and apoapsis distances from the centre (apo Infinity unbound). */
  a: number; e: number; inc: number; peri: number; apo: number; period: number; bound: boolean;
  /** Seconds to the next periapsis and apoapsis (apoapsis Infinity when unbound; periapsis is negative on an unbound path already past it). */
  tPeri: number; tApo: number;
  /** Angular momentum vector (its direction is the orbit's normal), and the eccentricity vector (towards periapsis). */
  h: V3; ev: V3;
}
/** The orbit of a state. The reference plane's normal is +z. */
export function elements(st: State3, mu: number): Elements3 {
  const r = len(st.r), h = cross(st.r, st.v), hl = len(h), eps = dot(st.v, st.v) / 2 - mu / r;
  const e0 = sub(mul(cross(st.v, h), 1 / mu), mul(st.r, 1 / r)), e = len(e0);
  const bound = eps < 0, a = Math.abs(eps) < 1e-14 ? Infinity : -mu / (2 * eps);
  const peri = hl * hl / (mu * (1 + e)), apo = bound ? a * (1 + e) : Infinity;
  const period = bound ? 2 * Math.PI * Math.sqrt(a * a * a / mu) : Infinity;
  // Time since periapsis from the true anomaly.
  const rdotv = dot(st.r, st.v);
  let nu = e < 1e-9 ? 0 : Math.acos(Math.max(-1, Math.min(1, dot(e0, st.r) / (e * r))));
  if (rdotv < 0) nu = -nu;   // before periapsis (heading in)
  let tSincePeri: number;
  if (bound) {
    const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2)), M = E - e * Math.sin(E);
    tSincePeri = M / Math.sqrt(mu / (a * a * a));
  } else {
    const F = 2 * Math.atanh(Math.sqrt((e - 1) / (e + 1)) * Math.tan(nu / 2)), M = e * Math.sinh(F) - F;
    tSincePeri = M / Math.sqrt(mu / (-a * -a * -a));
  }
  const tPeri = bound ? ((period - tSincePeri) % period + period) % period : -tSincePeri;
  const tApo = bound ? (((period / 2 - tSincePeri) % period) + period) % period : Infinity;
  return { a, e, inc: Math.acos(Math.max(-1, Math.min(1, h[2] / (hl || 1)))), peri, apo, period, bound, tPeri, tApo, h, ev: e0 };
}

/** Circular-orbit speed at distance r. */
export const circularSpeed3 = (mu: number, r: number): number => Math.sqrt(mu / r);
