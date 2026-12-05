/**
 * Arcade orbit for the paper plane. The world stays flat (x east, y north, z up, 1 tile = 1 m) but it pretends to be a small planet:
 *  - the air thins with height above sea level (full density up to FLAT_H, so the fells fly as they always did, then exponentially);
 *  - gravity weakens with height, and a centrifugal term v^2 / r cancels it at orbital speed (the usual flat-world trick), with the angular momentum kept
 *    as the plane climbs and falls, so the path really is a Kepler ellipse;
 *  - a rocket stage (bought in the shop, fuel by tier) and the numbers below make the planet small enough to reach: it takes about 500 m/s of delta-v at the very least (a good two-burn ascent spends about 600).
 * Every tunable lives in ORBIT; `orbit.test.ts` flies a scripted ascent and checks the top tier gets there and the lower ones cannot.
 * Units: metres, seconds, m/s, as in glider.ts. Heights here are above SEA LEVEL.
 */
import { MOON_DIST } from './celestial';
export const G0 = 9.81;
export const ORBIT = {
  R: 15000,                 // m: the planet's radius
  S: 1,                     // the planet's size against the reference cube planet (1 on it and on an endless world): heights scale with it, see setPlanetRadius
  FLAT_H: 1000,             // m: full air density up to here
  H: 2000,                  // m: the air thins by e every H metres above it
  TOP: 25000,               // m: a periapsis above this clears the air: an orbit (the drag left is about 0.04 m/s^2 at orbital speed)
  HOLD: 3,                  // s: the periapsis must stay clear this long to count
  THRUST: 40,               // m/s^2 along the nose while the rocket burns (4 g: about 30 s of burn through the thick air)
  FUEL: [0, 6, 12, 22],     // seconds of burn by rocket tier (none, sounding rocket, booster, orbital stage)
  FAIRING: 0.003,            // the drag and heating of the plane are this much while the stage burns (the paper is tucked in the nose cone)
  FAIR_OFF: 3,              // s: the nose cone takes this long to fall away once it may
  CONE_DROP_V: 80,          // m/s: after burnout the cone is let go when the plane is slower than this ...
  CONE_DROP_RHO: 3e-5,      // ... or in air thinner than this (about 21 km up: at 700 m/s anything lower would burn the paper through)
  GIMBAL_THIN: [0.02, 0.15],// the air density over which the stick turns from steering with the wing to turning the whole nose (a thrust vector)
  SAIL: 0.6,                // m/s^2: with the tank empty, in air this thin, R unfolds the paper as a sail and it still pushes a little: enough to come down from an orbit in a couple of minutes
  SAIL_RHO: 1e-3,           // the air density below which the sail works
  CEILING: 70000,           // m: the edge of the world's space. Above it a soft wall throws the plane back, so a burn that overshoots escape does not strand it forever
  CEILING_K: 0.02, CEILING_DAMP: 0.03,   // the wall's spring (1/s^2) and its damping (1/s)
  HEAT_ONSET: 2.5e5,          // sqrt(rho) * V^3 below which nothing heats up (a 60 m/s dive at sea level is just under it)
  HEAT_SCALE: 2e6,          // ... and the excess that heats the paper to burning in a second
  HEAT_COOL: 0.1,           // per second
};
/** The planet's radius an endless world pretends to have. */
export const PLANET_R0 = 15000;
/** The radius the numbers of ORBIT were tuned for on a cube planet (10080 tiles a face: 2N / pi); a planet of another size scales them (see setPlanetRadius). */
export const REF_R = 6417.127;
const BASE = { TOP: 25000, CEILING: 70000, H: 2000, HOLD: 3, CONE_DROP_V: 80, CEILING_K: 0.02, CEILING_DAMP: 0.03, HEAT_ONSET: 2.5e5, HEAT_SCALE: 2e6 };
const BASE_THRUST = 40;
const FUEL_BIG = [0, 6, 12, 22], FUEL_SMALL = [0, 4, 8, 15];
/** The body's own surface gravity and whether it has air (a moon: neither the planet's pull nor its atmosphere; `setBody`). The planet is G0 and has air. */
export let GSURF = G0;
export let AIRLESS = false;
export let MU = G0 * ORBIT.R * ORBIT.R;
/** Is the planet a real one (a cube-sphere world: its radius is 2N / pi for faces N tiles wide)? Then the ground track of the plane at height follows the curve (see `trackK`). */
export let PLANET_ROUND = false;
/**
 * The planet of the world now open: a cube planet's own radius (`cubeRadius(size)`), or null for the endless plane's 15 km. One world at a time, like `setWorldSize`. A smaller planet has its
 * horizon, and the space it looks like, nearer: the sky's band scales with the radius.
 */
export function setPlanetRadius(r: number | null) {
  GSURF = G0; AIRLESS = false;
  ORBIT.R = r && r > 0 ? r : PLANET_R0; PLANET_ROUND = !!(r && r > 0); MU = GSURF * ORBIT.R * ORBIT.R;
  // A round planet is the reference cube planet (radius REF_R, the numbers above) made smaller or larger by s = R / REF_R, by similarity: every height (the top of the air, its thinning, the ceiling) scales with s, speeds and times
  // with sqrt(s) (a circular orbit is sqrt(G R) fast), accelerations (gravity, thrust) stay, and so does a burn's delta-v per second of fuel, so the tiers' burns get shorter by sqrt(s). At s = 1 nothing changes.
  ORBIT.THRUST = BASE_THRUST;
  const s = PLANET_ROUND ? ORBIT.R / REF_R : 1, q = Math.sqrt(s);
  ORBIT.S = s;
  ORBIT.TOP = BASE.TOP * s; ORBIT.CEILING = BASE.CEILING * s; ORBIT.H = BASE.H * s;
  ORBIT.HOLD = BASE.HOLD * q; ORBIT.CONE_DROP_V = BASE.CONE_DROP_V * q;
  ORBIT.CEILING_K = BASE.CEILING_K / s; ORBIT.CEILING_DAMP = BASE.CEILING_DAMP / q;
  ORBIT.HEAT_ONSET = BASE.HEAT_ONSET * s ** 1.5; ORBIT.HEAT_SCALE = BASE.HEAT_SCALE * s ** 1.5;
  ORBIT.FUEL = (PLANET_ROUND ? FUEL_SMALL : FUEL_BIG).map(f => f * q ** 1.25);   // (a little steeper than sqrt(s): the air and the gravity near the ground do not scale, and the burn that just orbits fell from 8.5 s to 4.5 s, a third of the planet, flown by a scripted ascent in worldcube.test)   // (a small planet takes less to leave: the tiers keep their meaning, only the top one orbits)
  if (PLANET_ROUND) ORBIT.CEILING = Math.max(ORBIT.CEILING, MOON_DIST * ORBIT.R);   // (a planet's wall of space is out beyond its moon: the way there is open)
  const k = ORBIT.R / PLANET_R0; SPACE_FROM = 8000 * k; SPACE_TO = 24000 * k;
}
/** The moon's surface gravity as a share of the planet's, and the moon's sphere of influence (planet radii) is in celestial.ts. */
export const MOON_GRAVITY = 0.3;
/** A body other than the planet: a round ball of radius `r` with its own surface gravity and, maybe, no air at all (the moon). Called when its world opens, as `setPlanetRadius` is. */
export function setBody(r: number, o: { g?: number; airless?: boolean } = {}) {
  setPlanetRadius(r);
  GSURF = o.g ?? G0; AIRLESS = !!o.airless; MU = GSURF * ORBIT.R * ORBIT.R;
  ORBIT.THRUST = BASE_THRUST * Math.sqrt(GSURF / G0);   // (the stage is the same, but a landing on a third of the pull with 4 g of thrust is a hover on a knife edge: it pushes with the square root of the pull, 2.2 g there)
  if (AIRLESS) { ORBIT.CEILING = BASE.CEILING * ORBIT.S; ORBIT.TOP = 600 * ORBIT.S; }   // (no air to clear: an orbit counts once its low point is over the mountains)   // (the moon has no moon: its soft wall is the old one; the sphere of influence hands the plane back long before)
}
/** How much of its speed the plane's ground track covers at this height above sea level: on a round planet a circle of radius R + h is covered at v, the ground under it at v R / (R + h), so an orbit goes round the world exactly once. Low flying (to FLAT_H) is untouched, eased in over the next kilometre, and the endless plane has no curve to follow. */
export const trackK = (h: number): number => {
  if (!PLANET_ROUND || h <= ORBIT.FLAT_H) return 1;
  const t = Math.min(1, (h - ORBIT.FLAT_H) / ORBIT.FLAT_H), ramp = t * t * (3 - 2 * t);   // (eased in over the next kilometre, then exactly R / (R + h))
  return ORBIT.R / (ORBIT.R + h * ramp);
};
export const rocketFuel = (tier: number) => ORBIT.FUEL[Math.max(0, Math.min(ORBIT.FUEL.length - 1, Math.round(tier)))];

/** Air density against sea level at a height above sea level: 1 up to FLAT_H, then thinning exponentially. */
export const airDensity = (h: number) => (AIRLESS ? 0 : h <= ORBIT.FLAT_H ? 1 : Math.exp(-(h - ORBIT.FLAT_H) / ORBIT.H));
/** Gravity at a height above sea level. */
export const gravityAt = (h: number) => GSURF * (ORBIT.R / (ORBIT.R + Math.max(0, h - 300 * Math.max(0, 1 - ORBIT.S) * Math.max(0, 1 - h / 2000)))) ** 2;   // (a small planet weakens gravity faster: the first few hundred metres, where the hoops are, keep more of the pull so low flying feels as on a big one; above 2 km it is exactly Kepler's)
/** 0 in air that steers the wing, 1 where the stick turns the nose freely. */
export const thinness = (rho: number) => { const [a, b] = ORBIT.GIMBAL_THIN; const t = Math.max(0, Math.min(1, (rho - a) / (b - a))); return 1 - t * t * (3 - 2 * t); };

export interface OrbitElements { apo: number; peri: number; period: number; speed: number; bound: boolean; tApo: number; tPeri: number }   // tApo, tPeri: seconds until the plane is next at its highest and lowest point (Infinity on an escape path)
/** The orbit the plane would fly with the controls and the air left alone: from its height above sea level, horizontal speed and climb speed. Heights are above sea level. */
export function orbitElements(h: number, vh: number, vz: number): OrbitElements {
  const r = ORBIT.R + Math.max(0, h), L = r * Math.abs(vh), eps = (vh * vh + vz * vz) / 2 - MU / r;
  if (eps >= 0) return { apo: Infinity, peri: -ORBIT.R, period: Infinity, speed: Math.hypot(vh, vz), bound: false, tApo: Infinity, tPeri: Infinity };
  const a = -MU / (2 * eps), e = Math.sqrt(Math.max(0, 1 + (2 * eps * L * L) / (MU * MU)));
  const n = Math.sqrt(MU / (a * a * a)), period = (2 * Math.PI) / n;
  // Kepler: the eccentric anomaly from the radius, the mean anomaly from that (climbing = between periapsis and apoapsis, falling = past apoapsis)
  const E0 = Math.acos(Math.max(-1, Math.min(1, e < 1e-6 ? 1 : (1 - r / a) / e))), M0 = E0 - e * Math.sin(E0), M = vz >= 0 ? M0 : 2 * Math.PI - M0;
  const wrap = (x: number) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return { apo: a * (1 + e) - ORBIT.R, peri: a * (1 - e) - ORBIT.R, period, speed: Math.hypot(vh, vz), bound: true, tApo: wrap(Math.PI - M) / n, tPeri: wrap(-M) / n };
}
/** Is this a stable orbit: bound, and its lowest point clear of the air. */
export const clearsAir = (el: OrbitElements) => el.bound && el.peri >= ORBIT.TOP;
/** The speed of a circular orbit at this height. */
export const circularSpeed = (h: number) => Math.sqrt(MU / (ORBIT.R + Math.max(0, h)));
/** How fast the paper heats at this density and speed (per second, before cooling). */
export const heatRate = (rho: number, v: number) => Math.max(0, Math.sqrt(rho) * v * v * v - ORBIT.HEAT_ONSET) / ORBIT.HEAT_SCALE;   // (sqrt(rho) v^3, as the heat flux of a blunt body goes: a fast dive at sea level is not a reentry)
/** How much like space the sky looks at this height above sea level: 0 below SPACE_FROM, 1 above SPACE_TO, smooth between. */
export let SPACE_FROM = 8000, SPACE_TO = 24000;
export const spaceFactor = (h: number) => {
  if (AIRLESS) return 1;   // (no air: black sky and stars from the ground up)
  const t = Math.max(0, Math.min(1, (h - SPACE_FROM) / (SPACE_TO - SPACE_FROM))); return t * t * (3 - 2 * t);
};

/**
 * Time warp on an orbit: the plane's own physics is stepped this many times a frame (the step itself stays the frame's, so the flight is
 * exactly what it would be at 1x, only sooner). One orbit of the small planet takes about 18 minutes at 1x.
 */
export const WARP_STEPS = [1, 2, 3, 5, 10, 20, 50, 200, 1000, 5000] as const;   // (above 50 the plane is in space mode and the orbit rides rails: space.ts)
/** Air thinner than this (about 19 km up) is quiet enough to warp through. */
export const WARP_RHO = 1e-4;
/**
 * Whether time may run fast: on an orbit that has counted, with the rocket off, the paper cool, the air this thin, and nothing flying the
 * plane (no stick, no pattern, no SAS or auto orbit: those steer on the real clock). `steering` is how far the stick is from the middle.
 */
export function warpAllowed(g: { orbited: boolean; rocketOn: boolean; landed: boolean; heat: number; z: number; gnd?: number }, steering: number, flown: boolean): boolean {
  return g.orbited && !g.rocketOn && !g.landed && g.heat < 0.01 && !flown && steering < 0.05 && airDensity(g.z + (g.gnd ?? 0)) < WARP_RHO;
}
/** The fastest warp while climbing to orbit (the rocket burning, the assists or the auto ascent flying): the plane's own steps run again, so a few times is as far as the pilot can still follow it. */
export const ASCENT_WARP_MAX = 5;
/** Whether the gentle warp of a climb is allowed: in the air or out of it, not landed, the paper cool, no stick; `flownOk` says nothing is flying the plane that cannot be sped up (a pattern can't, the assists and the auto ascent can). */
export const ascentWarpOk = (g: { landed: boolean; heat: number }, steering: number, flownOk: boolean): boolean => !g.landed && g.heat < 0.3 && steering < 0.05 && flownOk;
/** The next warp step up (+1) or down (-1) from `w`, kept to WARP_STEPS. */
export function nextWarp(w: number, dir: 1 | -1): number {
  const i = Math.max(0, WARP_STEPS.findIndex(s => s >= w));
  return WARP_STEPS[Math.max(0, Math.min(WARP_STEPS.length - 1, i + dir))];
}
