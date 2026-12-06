/**
 * The bridge between the chart glider (x east, y north, z height; vectors as east/north/up components at the plane's place) and the 3D space state about the planet's centre (space.ts).
 * Space mode keeps the plane's attitude fixed in 3D and mirrors position, velocity and attitude into the glider each frame, so the renderer, the HUD and the stick keep working on it.
 * The planet's spin is only cosmetic (the ground is the inertial frame), so the chart's ground velocity IS the inertial velocity.
 */
import { dirToNet, eyeFrame } from './cube';
import { ORBIT } from './orbit';
import { newSpace, type SpaceState } from './space';
import { add, mul, unit, dot, len, cross, circularSpeed3, type V3 } from './kepler';
import { POLE } from './celestial';
import type { Glider } from './glider';
import { BODIES, type BodyId } from './bodies';

type Frame = { up: readonly number[]; east: readonly number[]; south: readonly number[] };
const north = (f: Frame): V3 => [-f.south[0], -f.south[1], -f.south[2]];
/** A chart vector (x east, y north, z up) in 3D. */
export function chartTo3(f: Frame, x: number, y: number, z: number): V3 {
  const n = north(f);
  return [f.east[0] * x + n[0] * y + f.up[0] * z, f.east[1] * x + n[1] * y + f.up[1] * z, f.east[2] * x + n[2] * y + f.up[2] * z];
}
/** A 3D vector as chart components at a frame. */
export const threeToChart = (f: Frame, v: readonly number[]): [number, number, number] => [dot(v, f.east), -dot(v, f.south), dot(v, f.up)];

/** The glider's height above the planet's centre (the radius of its place). */
export const gliderRadius = (g: Glider): number => ORBIT.R + Math.max(0, g.z + (g.gnd ?? 0));
export const gliderFrame = (g: Glider): Frame | null => eyeFrame(g.x, -g.y);

/** The 3D state of the glider (null where the chart has no frame: a corner cap). The wing and top are not kept in the space state: see `attitudeOf`. */
export function gliderToSpace(g: Glider, t: number, body: BodyId = 'planet'): SpaceState | null {
  const f = gliderFrame(g); if (!f) return null;
  const r = mul(f.up, gliderRadius(g)), v = chartTo3(f, g.vx, g.vy, g.vz);
  return { ...newSpace(body, r, v, t, chartTo3(f, g.fwd[0], g.fwd[1], g.fwd[2])), thrust: 0 };
}
export interface Att3 { fwd: V3; top: V3; wing: V3 }
export function attitudeOf(g: Glider, f: Frame): Att3 {
  return { fwd: chartTo3(f, g.fwd[0], g.fwd[1], g.fwd[2]), top: chartTo3(f, g.top[0], g.top[1], g.top[2]), wing: chartTo3(f, g.wx, g.wy, g.wz) };
}

/**
 * Put the glider where a space state is: position on the chart (canonical net point), height, velocity and the attitude (3D vectors carried unchanged, re-read at the new frame).
 * Returns how far the heading turned across the move (so a face change can turn the camera and wind the same way), or null if the place has no frame.
 */
export function spaceToGlider(s: SpaceState, g: Glider, att: Att3): number | null {
  const d = unit(s.r), [nx, ny] = dirToNet(d[0], d[1], d[2]);
  const oldPsi = g.psi;
  g.x = nx; g.y = -ny;
  const f = eyeFrame(nx, ny); if (!f) return null;
  g.z = Math.max(0, len(s.r) - ORBIT.R); g.gnd = 0;
  [g.vx, g.vy, g.vz] = threeToChart(f, s.v);
  const fw = threeToChart(f, att.fwd), tp = threeToChart(f, att.top), wg = threeToChart(f, att.wing);
  g.fwd = fw; g.top = tp; g.wx = wg[0]; g.wy = wg[1]; g.wz = wg[2];
  g.psi = Math.atan2(g.vy, g.vx); g.course = g.psi; g.vsi = g.vz;
  const dp = g.psi - oldPsi; return Math.atan2(Math.sin(dp), Math.cos(dp));
}
export { add };

/** The chart heading (rad) that goes due east along the planet's equator at the glider's place (the way the planet turns: the spin axis crossed with up); 0 where the chart has no frame or at a pole. */
export function equatorialPsi(g: Glider): number {
  const f = gliderFrame(g); if (!f) return 0;
  const h = cross(POLE, f.up), l = len(h); if (l < 0.05) return 0;
  return Math.atan2(-dot(h, f.south) / l, dot(h, f.east) / l);
}
/** The default ascent: a circular orbit 10 km up (kept over the top of the air and under the world's ceiling), flown out along the equator. */
export const ASCENT_HEIGHT = 10000;
export function defaultAscent(g: Glider): { apo: number; psi: number } {
  return { apo: Math.max(Math.round(ORBIT.TOP * 1.15), Math.min(ASCENT_HEIGHT, Math.round(ORBIT.CEILING * 0.8))), psi: equatorialPsi(g) };
}

/** A sample orbit for the planner to draw while the plane is still on the ground: circular, `height` up, due east along the equator from where the plane stands, at time `t`. */
export function demoOrbit(g: Glider, t: number, height = ASCENT_HEIGHT): SpaceState | null {
  const f = gliderFrame(g); if (!f) return null;
  const psi = equatorialPsi(g), r = BODIES.planet.R + height, v = unit(chartTo3(f, Math.cos(psi), Math.sin(psi), 0));
  return newSpace('planet', mul(f.up, r), mul(v, circularSpeed3(BODIES.planet.mu, r)), t);
}
