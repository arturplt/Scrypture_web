/**
 * The way home from the moon: the burn that leaves an orbit about the moon so that the plane falls back to the planet and meets its air (`homeWindow`), and the small correction on the
 * way down if the low point came out wrong (`homeTrim`). A plane that leaves the moon against the moon's own motion is slow about the planet, so it drops: the burn is a small one, but
 * it has to be made on the right side of the moon. Pure; WorldMap flies it with the `node` assist, as it does the trip out and the landing.
 */
import { BODIES, MOON_SOI_R, PLANET, flightRadius } from './bodies';
import { fromMoonFrame } from './ephemeris';
import { add, cross, dot, elements, len, mul, unit, type V3 } from './kepler';
import { afterBurn3, node3Dv, type Node3 } from './nodes3';
import { coast, nextEvent, orbitFrame, type SpaceState } from './space';

/** Where the low point of the way home is aimed (m from the planet's centre): a kilometre up, deep in the air, so one pass is enough. */
export const HOME_AIM = PLANET.R + 1000;
/** Above this the low point only brushes the air and the path needs a correction. However low it is, down to a straight fall, the paper stays cool (homeward.test.ts flies the whole range). */
export const HOME_HIGH = PLANET.R + 4500;

/** The state about the planet as the plane leaves the moon's sphere, for a visit whose frame was set at `t0` (ephemeris.ts moonBasis), or null when the path does not leave (or meets the moon first). */
export function leaveMoon(s: SpaceState, t0: number): { state: SpaceState; dt: number } | null {
  const mu = BODIES.moon.mu, el = elements({ r: s.r, v: s.v }, mu), out = dot(s.r, s.v) >= 0;
  if (el.bound && el.apo <= MOON_SOI_R) return null;
  if (!out && el.peri < flightRadius(BODIES.moon)) return null;
  // Past the low point the distance only grows, as far as the edge: step out until it is past, then halve.
  let lo = out ? 0 : Math.max(0, el.tPeri), hi = lo + 30;
  while (len(coast(s, hi).r) < MOON_SOI_R) { lo = hi; hi += Math.max(30, hi * 0.5); if (hi > 20000) return null; }
  for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (len(coast(s, m).r) < MOON_SOI_R) lo = m; else hi = m; }
  const at = coast(s, hi), p = fromMoonFrame(t0, at.t, at);
  return { state: { ...at, body: 'planet', r: p.r, v: p.v }, dt: hi };
}

export interface HomeWindow { node: Node3; /** Seconds from now to the edge of the moon's sphere. */ leave: number; /** The low point about the planet, m from its centre. */ peri: number; /** The second push out there that the path still needs (m/s, 0 when the first burn does it all). */ push: number }
/**
 * The burn that brings the plane home from the state `s` about the moon: the cheapest one along the path within about a lap, counting a wait against it a little. From an orbit
 * that stands across the moon's own motion no burn along the path can do it alone: then a second push follows outside the moon's sphere (`homeTrim`), and its size counts too. `dvMax` is what the
 * tank can give. `dv` comes back even when it is too much, so the pilot can be told. Null when nothing leads home.
 */
export function homeWindow(s: SpaceState, t0: number, dvMax = Infinity): HomeWindow | 'fuel' | null {
  if (s.body !== 'moon') return null;
  const mu = BODIES.moon.mu, el = elements({ r: s.r, v: s.v }, mu), ev = nextEvent(s, Math.min(6000, el.bound ? el.period : 1500));
  const span = ev.kind === 'none' ? Math.min(6000, el.bound ? el.period : 1500) : ev.dt - 6;   // (a path that falls to the moon or leaves by itself: only what is left of it)
  const T0 = 15;   // (time to turn the nose)
  if (span < T0) return null;
  interface Try { t: number; pro: number; peri: number; leave: number; push: number; cost: number }
  const probe = (t: number, pro: number): Try | null => {
    if (t < T0 || t > Math.max(T0, span) || Math.abs(pro) < 0.01) return null;
    const lv = leaveMoon(afterBurn3(coast(s, t), { pro, normal: 0, radial: 0 }), t0); if (!lv) return null;
    const e = elements({ r: lv.state.r, v: lv.state.v }, PLANET.mu), ok = e.bound && e.peri <= HOME_HIGH, push = ok ? 0 : Math.abs(pushTo(lv.state).size);
    return { t, pro, peri: e.peri, leave: t + lv.dt, push, cost: (ok ? Math.abs(e.peri - HOME_AIM) * 0.002 : 2 + push) + Math.abs(pro) + t * 0.004 };   // (one burn before two, if they cost about the same)
  };
  let best: Try | null = null;
  const keep = (c: Try | null) => { if (c && (!best || c.cost < best.cost)) { best = c; return true; } return false; };
  for (let i = 0; i <= 72; i++) {
    const t = T0 + ((span - T0) * i) / 72, at = coast(s, t), v = len(at.v), vEsc = Math.sqrt((2 * mu) / len(at.r));
    for (let k = 0; k < 14; k++) keep(probe(t, vEsc * (0.96 + 0.05 * k) - v));
  }
  if (!best) return null;
  for (let dt = span / 72, dp = 1; dp > 0.01; ) {   // (round the best one: smaller and smaller steps in the time and the size)
    const b: Try = best, better = [[dt, 0], [-dt, 0], [0, dp], [0, -dp], [dt, dp], [-dt, -dp], [dt, -dp], [-dt, dp]].map(([a, p]) => keep(probe(b.t + a, b.pro + p))).some(Boolean);
    if (!better) { dt /= 2; dp /= 2; }
  }
  const b = best as Try, node: Node3 = { t: b.t, pro: b.pro, normal: 0, radial: 0 };
  return node3Dv(node) + b.push > dvMax ? 'fuel' : { node, leave: b.leave, peri: b.peri, push: b.push };
}

/** The low point (m from the planet's centre) of the path the plane is on about the planet, or null when it never comes down (it leaves, or goes round to the moon again). */
export function homePeri(s: SpaceState): number | null {
  const el = elements({ r: s.r, v: s.v }, PLANET.mu); if (!el.bound) return null;
  return nextEvent(s, Math.min(20000, el.period)).kind === 'soi-in' ? null : el.peri;
}
/** The change of the speed across (m/s) that puts the low point at `HOME_AIM`, and the direction of it: in the plane the plane already flies in. */
function pushTo(at: SpaceState): { size: number; across: V3 } {
  const f = orbitFrame(at), across = unit(cross(f.normal, f.radial)), vr = dot(at.v, f.radial), vt = dot(at.v, across);
  const peri = (w: number) => elements({ r: at.r, v: add(mul(f.radial, vr), mul(across, w)) }, PLANET.mu).peri;
  let lo = 0, hi = Math.sqrt(PLANET.mu / len(at.r));   // (from straight down to the speed of a round orbit here: the low point rises all the way)
  for (let i = 0; i < 34; i++) { const m = (lo + hi) / 2; if (peri(m) < HOME_AIM) lo = m; else hi = m; }
  return { size: hi - vt, across };
}
/**
 * The correction burn `t` seconds on that puts the low point at `HOME_AIM`: only the speed across is changed, in the plane the plane already flies in, so it is a small push far out.
 * Null when the low point is good as it is.
 */
export function homeTrim(s: SpaceState, t = 14): Node3 | null {
  const p = homePeri(s); if (p !== null && p <= HOME_HIGH) return null;
  const at = coast(s, t), { size, across } = pushTo(at), f = orbitFrame(at), along = dot(f.pro, across);
  if (along < 0.02) return null;   // (all but straight up or down: there is no "across" to push along)
  const pro = size / along;        // (a node's parts are along the path and away from the planet, which are not at right angles here: what the first gives away from the planet the second takes back)
  return { t, pro, normal: 0, radial: -pro * dot(f.pro, f.radial) };
}
