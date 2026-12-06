/**
 * The sky of the cube planet: it spins, goes round a sun once a year, and has a moon going round it once a month.
 *
 * Time is `days`: a float, 1 = one solar day (DAY_SECONDS of play, see sky.ts). The inertial frame is the planet's own ball frame at day 0 (the axes are the cube's, see cube.ts FACES).
 *  - The planet turns about the axis P, a cube CORNER (1,1,1)/sqrt3: corners are open ocean (cube.ts CAP_LEVEL), so the permanent dusk at the poles never falls on land. No axial tilt (no seasons): every
 *    place has a 12 hour day. The spin is "eastward" (anticlockwise seen from over P), at a sidereal rate that makes the SOLAR day exactly 1: 2pi (1 + 1/YEAR_DAYS) a day.
 *  - It goes round the sun in the plane at right angles to P, once per YEAR_DAYS. `sunInertial` is the direction of the sun from the planet.
 *  - The moon goes round the planet once per MONTH_DAYS counted from new moon to new moon (so the phases repeat every month): its elongation from the sun is 2pi t / MONTH_DAYS. Its path is a great
 *    circle tilted MOON_INCL from the ecliptic, and the tilt is held on the sun (the nodes follow the sun round, as if they precessed once a year), so at new moon it is always MOON_INCL away from the sun
 *    MOON_INCL away from the sun, and at full moon MOON_INCL from the antisun. The tilt itself breathes between 0 and MOON_INCL once every ECLIPSE_DAYS (see `moonIncl`): at its zero the new moon
 *    lies in front of the sun, an eclipse, and near it a partial one. The moon's crossing is slowed (`moonElongation`) so that it lasts a minute or two, not a few seconds.
 *  - The moon is close (MOON_DIST planet radii), so from a place on the ground it is shifted against the sun by its parallax: the eclipse is seen along a path over the ground, the moon's shadow (see `eclipseCover`).
 *
 * Everything here is pure. The renderer takes unit directions in the EYE frame (x east, y south, z down, the chart the plane flies in: `eyeFrame` of cube.ts), so `toLocal` turns an inertial direction into
 * one, for the eye's `{ up, east, south }` (which are fixed to the planet).
 */
import { DAY_SECONDS } from './sky';

export type Vec3 = [number, number, number];
export interface EyeAxes { up: readonly number[]; east: readonly number[]; south: readonly number[] }

/** One orbit round the sun, and one moon from new to new, in solar days. */
export const YEAR_DAYS = 24;
export const MONTH_DAYS = 4;
/** The moon's path is this far (rad) off the sun at new moon, and off the antisun at full moon. */
export const MOON_INCL = (5 * Math.PI) / 180;
/** The tilt falls to nothing, and the new moon covers the sun, once in this many days (three months); the months between give partial eclipses. */
export const ECLIPSE_DAYS = 12;
/** How far off the moon is, in planet radii (worldgl.ts takes it for the shaders). Its shadow is a patch about 0.4 radii across; nearer would be smaller and quicker, as the ground turns under it in a minute. */
export const MOON_DIST = 20;
/** The sun's and the moon's radius in the sky (rad): the moon is the bigger, so a total eclipse has some margin. */
export const SUN_RAD = 0.04, MOON_RAD = 0.062;
/** The sun's disc as the real moon's sky has it (rad): small enough that the little moon, 0.037 rad from nine radii out, covers it in a total eclipse. */
export const SUN_ANG = 0.03;
/** The sky follows time warp at most this many times faster than real time (x50 would put a whole day between two frames of a slow screen). */
export const SKY_WARP_MAX = 50;
/** Days per second of play. */
export const DAYS_PER_SECOND = 1 / DAY_SECONDS;

const TAU = Math.PI * 2;
const S3 = Math.sqrt(3);
/** The spin axis, and two unit vectors that span the ecliptic (E1 x E2 = P). */
export const POLE: Vec3 = [1 / S3, 1 / S3, 1 / S3];
const E1: Vec3 = [1 / Math.SQRT2, -1 / Math.SQRT2, 0];
const E2: Vec3 = [1 / Math.sqrt(6), 1 / Math.sqrt(6), -2 / Math.sqrt(6)];

const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: ArrayLike<number>, b: ArrayLike<number>): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: Vec3): Vec3 => { const k = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / k, v[1] / k, v[2] / k]; };
/** `v` turned by `ang` about the pole (anticlockwise seen from over it). */
function spin(v: ArrayLike<number>, ang: number): Vec3 {
  const c = Math.cos(ang), s = Math.sin(ang), k = dot(POLE, v) * (1 - c), x = cross(POLE, v);
  return [v[0] * c + x[0] * s + POLE[0] * k, v[1] * c + x[1] * s + POLE[1] * k, v[2] * c + x[2] * s + POLE[2] * k];
}

/** How far the planet has turned (rad): 2pi (1 + 1/YEAR) a day. */
export const spinAngle = (days: number): number => TAU * days * (1 + 1 / YEAR_DAYS);
/** The sun's ecliptic longitude (rad): the direction of the sun from the planet is cos L E1 + sin L E2. */
export const sunLongitude = (days: number): number => (TAU * days) / YEAR_DAYS;
/** Where the moon is on its way round the sun-fixed frame: elongation from the sun (0 new, pi full). */
export const moonElongation = (days: number): number => {
  const a = (TAU * days) / MONTH_DAYS, w = a - TAU * Math.round(a / TAU), t = Math.max(0, Math.min(1, (Math.abs(w) - 0.9) / 1.5)), s = t * t * (3 - 2 * t);
  return a - w + w * (0.1 + 0.9 * s);   // (near new moon the moon creeps, a tenth as fast, so that passing the sun takes a minute or so; by 2.4 rad on it is on its old time again)
};
/** The tilt of the moon's path now: 0 at each ECLIPSE_DAYS, most half way between. */
export const moonIncl = (days: number): number => MOON_INCL * (0.5 - 0.5 * Math.cos((TAU * days) / ECLIPSE_DAYS));

/** The direction of the sun from the planet, in the inertial frame. */
export function sunInertial(days: number): Vec3 {
  const L = sunLongitude(days), c = Math.cos(L), s = Math.sin(L);
  return [c * E1[0] + s * E2[0], c * E1[1] + s * E2[1], c * E1[2] + s * E2[2]];
}
/** The direction of the moon from the planet, in the inertial frame: in the frame of the sun (S, P x S, P) it is (cos a cos i, sin a, -cos a sin i), a = the elongation, i = the tilt. */
export function moonInertial(days: number): Vec3 {
  const S = sunInertial(days), T = cross(POLE, S), a = moonElongation(days), inc = moonIncl(days), x = Math.cos(a) * Math.cos(inc), y = Math.sin(a), z = -Math.cos(a) * Math.sin(inc);
  return [x * S[0] + y * T[0] + z * POLE[0], x * S[1] + y * T[1] + z * POLE[1], x * S[2] + y * T[2] + z * POLE[2]];
}
/** The lit part of the moon's face (0 new .. 1 full). */
export const moonLit = (days: number): number => (1 - dot(moonInertial(days), sunInertial(days))) / 2;

/** An inertial direction as the eye sees it (x east, y south, z down): the planet is turned by `spinAngle(days)` under the sky. */
export function toLocal(w: ArrayLike<number>, days: number, eye: EyeAxes): Vec3 {
  const u = spin(w, -spinAngle(days));
  return [dot(u, eye.east), dot(u, eye.south), -dot(u, eye.up)];
}

/** The inverse of `toLocal`: a direction in the eye frame (x east, y south, z down) as the inertial frame has it (the ecliptic is E1, E2 and the pole POLE). */
export function toInertial(l: ArrayLike<number>, days: number, eye: EyeAxes): Vec3 {
  const u: Vec3 = [eye.east[0] * l[0] + eye.south[0] * l[1] - eye.up[0] * l[2], eye.east[1] * l[0] + eye.south[1] * l[1] - eye.up[1] * l[2], eye.east[2] * l[0] + eye.south[2] * l[1] - eye.up[2] * l[2]];
  return spin(u, spinAngle(days));
}
/** The ecliptic's own axes, for drawing the sky from above: x along E1, y along E2 (the planet turns anticlockwise seen from POLE, as does the sun). */
export const eclipticXY = (w: ArrayLike<number>): [number, number] => [dot(w, E1), dot(w, E2)];
/** How far the moon's pull takes over, in planet radii from the planet's centre (the arcade encounter: an orbit that climbs this far out is the moon's). */
export const MOON_SOI = 4;

/** The local solar time (0..24 h) of the place whose planet-fixed up is `up`: 12 when the sun stands over its meridian, 6 at sunrise, 18 at sunset. */
export function localHour(days: number, up: ArrayLike<number>, spinDays = days): number {
  const p = spin(up, spinAngle(spinDays)), lp = Math.atan2(dot(p, E2), dot(p, E1)), ls = sunLongitude(days);
  const h = 12 + ((lp - ls) / TAU) * 24;
  return ((h % 24) + 24) % 24;
}
/**
 * The time (days) nearest `days` at which `hour` is the local time at `up`. `forward` instead takes the first such time at or after `days` (a time that is never negative: for a world
 * opened with an hour and no clock yet).
 */
export function shiftToHour(days: number, up: ArrayLike<number>, hour: number, forward = false): number {
  const h = localHour(days, up);
  let d = (((hour - h) % 24) + 24) % 24;
  if (!forward && d >= 12) d -= 24;
  const t = days + d / 24;
  return t < 0 ? t + 1 : t;
}

/** What the renderer is given: unit directions in the eye frame. */
export interface SkyState {
  /** The moon's distance from the planet's centre and its radius, in planet radii (the arcade moon's are MOON_DIST and its picture's 0.062 rad). */
  moonDist?: number; moonRad?: number;
  sun: Vec3;
  moon: Vec3;
  /** The moon's picture: unit vectors at right angles to `moon` and to each other, `moonUp` towards the ecliptic's north. */
  moonRt: Vec3;
  moonUp: Vec3;
  /** The lit part of the moon's face, 0 new .. 1 full. */
  moonK: number;
}
export function skyAt(days: number, eye: EyeAxes): SkyState {
  const sun = toLocal(sunInertial(days), days, eye), moon = toLocal(moonInertial(days), days, eye), pole = toLocal(POLE, days, eye);
  const k = dot(pole, moon), up = unit([pole[0] - moon[0] * k, pole[1] - moon[1] * k, pole[2] - moon[2] * k]);
  return { sun, moon, moonUp: up, moonRt: unit(cross(up, moon)), moonK: moonLit(days) };
}

/**
 * How much of the sun the moon hides (0 clear .. 1 covered) at a place `p` (a vector from the planet's centre in planet radii: the unit up of the ground, longer by the height) when the sun is in direction `sun`
 * and the moon in direction `moon` from the centre (all in one frame). The moon is MOON_DIST away, so seen from `p` it stands off its centre-of-planet place: where the sun and that moon line up is the shadow.
 * Linear from the discs touching (0) to the sun wholly behind the moon (1). 0 where the sun is below the horizon.
 */
export function eclipseCover(sun: ArrayLike<number>, moon: ArrayLike<number>, p: ArrayLike<number>): number {
  if (dot(sun, p) <= 0) return 0;
  const m = unit([moon[0] * MOON_DIST - p[0], moon[1] * MOON_DIST - p[1], moon[2] * MOON_DIST - p[2]]);
  const sep = Math.acos(Math.max(-1, Math.min(1, dot(m, sun))));
  const touch = SUN_RAD + MOON_RAD, full = MOON_RAD - SUN_RAD;
  return Math.max(0, Math.min(1, (touch - sep) / (touch - full)));
}

/** The sun's direction in the planet-fixed (cube) frame: the inertial one turned back by the planet's spin (`spinDays` is the sky's spin clock, see WorldMap). */
export const sunInPlanetFrame = (days: number, spinDays: number): Vec3 => spin(sunInertial(days), -spinAngle(spinDays));
/**
 * The sky from the moon with the REAL planet: `planetDir` (towards the planet) and `sun` are unit vectors in the moon's own frame (ephemeris.ts moonBasis: the frame the eye's axes are
 * in), `dist` the planet's distance and `rad` its radius in moon radii (so its disc is as big as it really is: about 6 degrees across). `moon` is the PLANET here (the renderer draws that ball).
 */
export function moonSkyReal(planetDir: ArrayLike<number>, sun: ArrayLike<number>, eye: EyeAxes, dist: number, rad: number): SkyState {
  const loc = (w: ArrayLike<number>): Vec3 => [dot(w, eye.east), dot(w, eye.south), -dot(w, eye.up)];
  const planet = loc(planetDir), sunL = loc(sun), pole = loc([0, 0, 1]);
  const k = dot(pole, planet), up = unit([pole[0] - planet[0] * k, pole[1] - planet[1] * k, pole[2] - planet[2] * k]);
  return { sun: sunL, moon: planet, moonUp: up, moonRt: unit(cross(up, planet)), moonK: (1 - dot(sun, planetDir)) / 2, moonDist: dist, moonRad: rad };
}

/** A vector given along the ecliptic's axes (x along E1, y along E2, z along the pole) as the planet-fixed (cube) frame has it: the moon's orbit (ephemeris.ts) is written this way. */
export const eclipticToCube = (x: number, y: number, z: number): Vec3 => [E1[0] * x + E2[0] * y + POLE[0] * z, E1[1] * x + E2[1] * y + POLE[1] * z, E1[2] * x + E2[2] * y + POLE[2] * z];

/**
 * The sky with the REAL moon: its place is a position in the planet-fixed frame (planet radii from the centre; the ephemeris's), its size is real, so from low orbit it grows and from its own
 * orbit the planet's shadow... `spinDays` is the sky's spin clock (it stands still in space, see WorldMap): the sun, which goes round the planet-fixed frame once a day, is turned by it.
 */
export function skyReal(days: number, spinDays: number, eye: EyeAxes, moonPos: ArrayLike<number>, moonRad: number): SkyState {
  const sun = toLocal(sunInertial(days), spinDays, eye), pole = toLocal(POLE, spinDays, eye);
  const dist = Math.hypot(moonPos[0], moonPos[1], moonPos[2]) || 1, w: Vec3 = [moonPos[0] / dist, moonPos[1] / dist, moonPos[2] / dist];
  const moon: Vec3 = [dot(w, eye.east), dot(w, eye.south), -dot(w, eye.up)];
  const k = dot(pole, moon), up = unit([pole[0] - moon[0] * k, pole[1] - moon[1] * k, pole[2] - moon[2] * k]);
  return { sun, moon, moonUp: up, moonRt: unit(cross(up, moon)), moonK: (1 - dot(moon, sun)) / 2, moonDist: dist, moonRad };
}
/** How much of the sun a moon (centre `moonPos`, radius `rad`, planet radii) hides from a place `p` (planet radii from the centre) when the sun is in direction `sun`: 0 clear .. 1 covered, linear. */
export function eclipseCoverReal(sun: ArrayLike<number>, moonPos: ArrayLike<number>, rad: number, p: ArrayLike<number>): number {
  if (dot(sun, p) <= 0) return 0;
  const m: Vec3 = [moonPos[0] - p[0], moonPos[1] - p[1], moonPos[2] - p[2]], d = Math.hypot(m[0], m[1], m[2]), mr = Math.asin(Math.min(1, rad / d));
  const sep = Math.acos(Math.max(-1, Math.min(1, dot(m, sun) / d)));
  return Math.max(0, Math.min(1, (SUN_ANG + mr - sep) / (2 * SUN_ANG)));
}

/**
 * The next time (in days, from `days0`) the moon covers the sun for an observer standing at `up` (unit, planet-fixed) when the planet's own spin clock runs `spinHold` days behind: the
 * moment of greatest cover of the first eclipse that covers at least `min` of the sun, or null if there is none within `span` days. `moonAt(days)` is the moon's centre in planet
 * radii from the planet's centre (the ephemeris, passed in so this file does not depend on it) and `moonRad` its radius in the same unit. Scans in steps of `step` days (a fifth of a
 * second of game time: the sun crosses the sky in a minute, so an eclipse lasts seconds).
 */
export function nextEclipseDay(days0: number, up: ArrayLike<number>, spinHold: number, moonAt: (days: number) => ArrayLike<number>, moonRad: number, min = 0.6, span = 330, step = 0.003): number | null {
  const cover = (d: number) => eclipseCoverReal(sunInPlanetFrame(d, d - spinHold), moonAt(d), moonRad, up);
  for (let d = days0 + step; d < days0 + span; d += step) {
    const c = cover(d); if (c < min) continue;
    let bd = d, bc = c; for (let e = d; e < d + 0.06; e += step / 6) { const ce = cover(e); if (ce > bc) { bc = ce; bd = e; } }
    return bd;
  }
  return null;
}
