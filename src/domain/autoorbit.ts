/**
 * Auto orbit: the stability assist flies the two-burn ascent of `orbit.test.ts` by itself.
 *  climb   the rocket burns and the nose follows a gravity-turn program (steep low down, flatter as it rises) until the apoapsis reaches AUTO.APO
 *          and the plane is above AUTO.CUT_H, out of the thick air (cut sooner and drag eats the apoapsis);
 *  coast   engine off, nose on the flight path, up to the top of the arc;
 *  insert  at the top the rocket burns level and prograde until the periapsis clears the air (a margin over ORBIT.TOP);
 *  done    in orbit: engine off, nose on the path (prograde);
 *  fail    the fuel ran out first, or the coast fell back into the air: the assist stops burning and holds prograde.
 * Pure: `stepAuto` turns the glider's state into controls for `stepGlider`.
 */
import type { Glider } from './glider';
import { ORBIT, airDensity } from './orbit';

export type AutoPhase = 'align' | 'climb' | 'coast' | 'insert' | 'done' | 'fail';
/** A chosen ascent: the height (above sea level, m) of the circular orbit to end in, and the heading (rad, the chart's) to climb out along. */
export interface AutoTarget { apo: number; psi: number }
export interface AutoOrbit { phase: AutoPhase; target?: AutoTarget; alignT: number }
/** With a target the ascent begins by turning to its heading in the air (`align`), without one it is the plain climb. */
export const newAuto = (target?: AutoTarget): AutoOrbit => ({ phase: target ? 'align' : 'climb', target, alignT: 0 });
/** APO: the apoapsis the first burn climbs to (m above sea level); CUT_H: the lowest it may be cut off; MARGIN: how far over the air's top the periapsis is taken. */
export const AUTO = { APO: 45000, CUT_H: 15000, MARGIN: 2000 };
/** The longest the turn to the heading may take (s), and how close is close enough (rad). */
const ALIGN_MAX = 25, ALIGN_OK = 0.12;

export interface AutoCtl { pitch: number; roll: number; yaw: number; rocket: boolean }
const clamp = (v: number, a = -1, b = 1) => Math.max(a, Math.min(b, v));
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function stepAuto(a: AutoOrbit, g: Glider, dt = 1 / 60): AutoCtl {
  const S = ORBIT.S, tg = a.target, h = g.z + (g.gnd ?? 0);
  const apoT = tg ? tg.apo : AUTO.APO * S, cutH = tg ? Math.min(AUTO.CUT_H * S, 0.6 * apoT) : AUTO.CUT_H * S, failH = tg ? cutH * 0.8 : (AUTO.CUT_H - 3000) * S, doneP = tg ? 0.92 * apoT : ORBIT.TOP + AUTO.MARGIN * S;
  const course = Math.hypot(g.vx, g.vy) > 2 ? Math.atan2(g.vy, g.vx) : g.psi;   // (the way it is really going, not where the nose points: the nose swings round long before the path does, and a steep climb goes the way the path went)
  const err = tg ? wrapPi(tg.psi - course) : 0, inAir = airDensity(h) > 0.3;
  // wings level, or banked a little towards the heading while there is air to turn the plane (a right bank turns the heading clockwise, to smaller psi)
  const phiT = tg && inAir && g.gamma < 0.6 ? -clamp(1.5 * err, -(a.phase === 'align' ? 0.5 : 0.25), a.phase === 'align' ? 0.5 : 0.25) : 0, roll = clamp(2.2 * wrapPi(phiT - g.phi) - 0.25 * g.rollRate);
  if (a.phase !== 'fail' && a.phase !== 'done' && g.peri >= doneP) a.phase = 'done';
  if (a.phase === 'align') {   // turn to the chosen heading first, gently climbing, engine off
    a.alignT += dt;
    if ((Math.abs(err) < ALIGN_OK && Math.abs(g.phi) < 0.08) || a.alignT > ALIGN_MAX || !inAir) a.phase = 'climb';   // (wings level before the nose goes up: a bank on a steep climb throws the heading round)
    else return { pitch: clamp(0.15 - g.gamma), roll, yaw: 0, rocket: false };
  }
  if (a.phase === 'climb') {
    if (g.fuel <= 0) a.phase = 'fail';
    else {
      let want = Math.max(0.5, 1.35 - (0.03 * h) / (1000 * S)); const rocket = g.apo < apoT;
      if (tg) want = Math.min(want, 0.5 + 0.012 * g.airspeed);   // (a chosen heading: the nose comes up with the speed, not past the vertical, which would swing the heading half way round)   // (an escape path, apo = Infinity, is "high enough" too)
      if (h > cutH && g.apo >= apoT) a.phase = 'coast';
      return { pitch: clamp(want - g.gamma), roll, yaw: 0, rocket };
    }
  }
  if (a.phase === 'coast') {
    if (h < failH && g.vz < 0) a.phase = 'fail';   // fell back into the air before the top
    else if (g.vz <= 3 && h > cutH) a.phase = 'insert';
    else return { pitch: 0, roll, yaw: 0, rocket: false };
  }
  if (a.phase === 'insert') {
    if (g.fuel <= 0) a.phase = 'fail';
    else return { pitch: clamp(0 - g.gamma), roll, yaw: 0, rocket: true };
  }
  return { pitch: 0, roll, yaw: 0, rocket: false };
}
