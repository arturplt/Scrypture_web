/** The car and the ground: a chassis and two wheels on springs. No DOM, no clock, no chance. */
import { BOOST_PUSH, BOOST_REFILL, specOf, type Spec } from './spec';
import * as T from './tuning';

export interface Body { x: number; y: number; vx: number; vy: number; a: number; w: number }
export interface Car { chassis: Body; wheels: [Body, Body]; dir: 1 | -1; wait: number; crashed: boolean; spec: Spec; /** seconds of boost left, and whether it is burning */ charge: number; boosting: boolean; /** seconds of the turn-around still to be drawn */ turning: number; /** is each wheel on the ground */ touching: [boolean, boolean]; /** with a roll cage: time since the roof touched (counting down), and how long it has lain on its back */ roofed: number; down: number; /** saves the cage still has this run, and whether one is being used now */ cages: number; saving: boolean }   // wheels[0] is the left one while upright, wheels[1] the right one
export interface Input { gas: boolean; brake: boolean; tilt: -1 | 0 | 1; boost?: boolean }
export type Segment = readonly [ax: number, ay: number, bx: number, by: number];

const body = (x: number, y: number): Body => ({ x, y, vx: 0, vy: 0, a: 0, w: 0 });
export function newCar(x: number, y: number, dir: 1 | -1 = 1, spec: Spec = specOf()): Car {
  return { chassis: body(x, y), wheels: [body(x - T.AXLE_X, y + T.AXLE_Y), body(x + T.AXLE_X, y + T.AXLE_Y)], dir, wait: 0, crashed: false, spec, charge: spec.boost, boosting: false, turning: 0, touching: [false, false], roofed: 0, down: 0, cages: spec.cage, saving: false };
}
/** Face the other way: the same bodies, the other wheel now drives. */
/** Seconds on its back before a caged car gives up, and how long a bounce off the roof may last. */
export const ON_BACK = 3, ROOF_BOUNCE = 0.4;
export const turn = (c: Car) => { if (!c.crashed) { c.dir = c.dir === 1 ? -1 : 1; c.turning = T.TURN_SHOW; } };

/** World position of a point fixed to the chassis (x forward). */
export function onChassis(c: Car, x: number, y: number): [number, number] {
  const { x: cx, y: cy, a } = c.chassis, fx = x * c.dir, cos = Math.cos(a), sin = Math.sin(a);
  return [cx + fx * cos - y * sin, cy + fx * sin + y * cos];
}

function nearest(s: Segment, x: number, y: number): [number, number] {
  const dx = s[2] - s[0], dy = s[3] - s[1], k = Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / (dx * dx + dy * dy || 1)));
  return [s[0] + dx * k, s[1] + dy * k];
}

/** Lean the whole car around its centre of mass, so the wheels go round with the body. */
function lean(c: Car, spin: number) {
  const all = [c.chassis, ...c.wheels], m = [T.CHASSIS_M, T.WHEEL_M, T.WHEEL_M], total = T.CHASSIS_M + 2 * T.WHEEL_M;
  const x = all.reduce((n, b, i) => n + b.x * m[i], 0) / total, y = all.reduce((n, b, i) => n + b.y * m[i], 0) / total;
  for (const b of all) { b.vx -= spin * (b.y - y); b.vy += spin * (b.x - x); }
  c.chassis.w += spin;
}

function suspension(c: Car, i: 0 | 1, h: number) {
  const ch = c.chassis, wh = c.wheels[i], cos = Math.cos(ch.a), sin = Math.sin(ch.a);
  const rx = wh.x - ch.x, ry = wh.y - ch.y;
  // the wheel in the chassis's frame, away from its rest place
  const px = rx * cos + ry * sin - (i ? T.AXLE_X : -T.AXLE_X), py = -rx * sin + ry * cos - T.AXLE_Y;
  const dvx = wh.vx - (ch.vx - ch.w * ry), dvy = wh.vy - (ch.vy + ch.w * rx);
  const vx = dvx * cos + dvy * sin, vy = -dvx * sin + dvy * cos;
  const fx = -T.SIDE_SPRING * px - T.SIDE_DAMPING * vx;
  const { spring, damping, travel } = c.spec;
  let fy = spring * (T.SAG * T.SPRING / spring - py) - damping * vy;   // preloaded so a stiffer spring rides at the same height
  if (Math.abs(py) > travel) fy -= T.STOP * (py - Math.sign(py) * travel);
  const Fx = fx * cos - fy * sin, Fy = fx * sin + fy * cos;
  wh.vx += Fx / T.WHEEL_M * h; wh.vy += Fy / T.WHEEL_M * h;
  ch.vx -= Fx / T.CHASSIS_M * h; ch.vy -= Fy / T.CHASSIS_M * h;
  ch.w -= (rx * Fy - ry * Fx) / T.CHASSIS_I * h;
}

function motor(c: Car, input: Input, h: number) {
  const ch = c.chassis;
  if (input.brake) {
    for (const wh of c.wheels) {   // lock the wheel to the body, as far as the brake can
      const want = (ch.w - wh.w) / (1 / T.WHEEL_I + 1 / T.CHASSIS_I), max = T.BRAKE_TORQUE * h, j = Math.max(-max, Math.min(max, want));
      wh.w += j / T.WHEEL_I; ch.w -= j / T.CHASSIS_I;
    }
  } else if (input.gas) {
    const wh = c.wheels[c.dir === 1 ? 0 : 1], left = Math.max(0, Math.min(1, 1 - wh.w * c.dir / c.spec.spin));
    const j = c.spec.torque * left * c.dir * h;
    wh.w += j / T.WHEEL_I; ch.w -= j / T.CHASSIS_I;
  }
}

function wheelContact(wh: Body, ground: readonly Segment[], grip: number): boolean {
  let touching = false;
  for (const s of ground) {
    const [qx, qy] = nearest(s, wh.x, wh.y), dx = wh.x - qx, dy = wh.y - qy, d = Math.hypot(dx, dy);
    if (d < T.WHEEL_R + 0.03) touching = true;
    if (d >= T.WHEEL_R || d === 0) continue;
    const nx = dx / d, ny = dy / d;
    wh.x = qx + nx * T.WHEEL_R; wh.y = qy + ny * T.WHEEL_R;
    const vn = wh.vx * nx + wh.vy * ny;
    if (vn >= 0) continue;
    wh.vx -= vn * nx; wh.vy -= vn * ny;
    // friction along the surface turns sliding into rolling
    const tx = -ny, ty = nx, slip = wh.vx * tx + wh.vy * ty - wh.w * T.WHEEL_R;
    const max = grip * -vn * T.WHEEL_M, want = -slip / (1 / T.WHEEL_M + T.WHEEL_R * T.WHEEL_R / T.WHEEL_I), j = Math.max(-max, Math.min(max, want));
    wh.vx += j / T.WHEEL_M * tx; wh.vy += j / T.WHEEL_M * ty;
    wh.w -= j * T.WHEEL_R / T.WHEEL_I;
  }
  return touching;
}

/** A point of the body against the ground: push the chassis out and take its inward speed. */
function bodyContact(c: Car, x: number, y: number, ground: readonly Segment[]) {
  const ch = c.chassis;
  for (const s of ground) {
    const [px, py] = onChassis(c, x, y), [qx, qy] = nearest(s, px, py), dx = px - qx, dy = py - qy, d = Math.hypot(dx, dy);
    if (d >= T.BUMPER_R || d === 0) continue;
    const nx = dx / d, ny = dy / d, rx = px - ch.x, ry = py - ch.y;
    ch.x += nx * (T.BUMPER_R - d); ch.y += ny * (T.BUMPER_R - d);
    const vx = ch.vx - ch.w * ry, vy = ch.vy + ch.w * rx, vn = vx * nx + vy * ny;
    if (vn >= 0) continue;
    const push = (ux: number, uy: number, j: number) => { ch.vx += j * ux / T.CHASSIS_M; ch.vy += j * uy / T.CHASSIS_M; ch.w += j * (rx * uy - ry * ux) / T.CHASSIS_I; };
    const mass = (ux: number, uy: number) => 1 / (1 / T.CHASSIS_M + (rx * uy - ry * ux) ** 2 / T.CHASSIS_I);
    const jn = -vn * mass(nx, ny);
    push(nx, ny, jn);
    const tx = -ny, ty = nx, vt = (ch.vx - ch.w * ry) * tx + (ch.vy + ch.w * rx) * ty;
    push(tx, ty, Math.max(-T.BODY_GRIP * jn, Math.min(T.BODY_GRIP * jn, -vt * mass(tx, ty))));
  }
}

const touches = (c: Car, x: number, y: number, r: number, ground: readonly Segment[]) => {
  const [px, py] = onChassis(c, x, y);
  return ground.some(s => { const [qx, qy] = nearest(s, px, py); return Math.hypot(px - qx, py - qy) < r; });
};

/** One tick of T.DT. A crashed car still falls and rolls, but no longer answers. */
export function step(c: Car, input: Input, ground: readonly Segment[]) {
  const h = T.DT / T.SUB, live: Input = c.crashed ? { gas: false, brake: false, tilt: 0 } : input;
  c.wait = Math.max(0, c.wait - T.DT);
  c.turning = Math.max(0, c.turning - T.DT);
  if (live.tilt && c.wait === 0) { lean(c, live.tilt * T.TILT_SPIN); c.wait = T.TILT_WAIT; }
  c.boosting = !!live.boost && c.charge > 0;
  c.charge = c.boosting ? Math.max(0, c.charge - T.DT) : Math.min(c.spec.boost, c.charge + BOOST_REFILL * T.DT);
  const bx = c.boosting ? Math.cos(c.chassis.a) * c.dir * BOOST_PUSH : 0, by = c.boosting ? Math.sin(c.chassis.a) * c.dir * BOOST_PUSH : 0;
  const near = ground.filter(s => Math.min(s[0], s[2]) < c.chassis.x + 3 && Math.max(s[0], s[2]) > c.chassis.x - 3);
  for (let k = 0; k < T.SUB; k++) {
    const all = [c.chassis, ...c.wheels];
    for (const b of all) { b.vx += bx * h; b.vy += (T.GRAVITY + by) * h; }
    suspension(c, 0, h); suspension(c, 1, h);
    motor(c, live, h);
    c.touching = [wheelContact(c.wheels[0], near, c.spec.grip), wheelContact(c.wheels[1], near, c.spec.grip)];
    for (const [x, y] of T.BUMPERS) bodyContact(c, x, y, near);
    for (const [x, y] of T.ROOF) bodyContact(c, x, y, near);
    for (const b of all) { b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h; }
  }
  if (c.crashed) return;
  const roof = touches(c, T.HEAD.x, T.HEAD.y, T.HEAD.r, near) || T.ROOF.some(([x, y]) => touches(c, x, y, T.BUMPER_R + 0.02, near));
  // a roof hit takes one of the cage's saves (none left, or no cage: that is a crash); the save lasts until it is upright again
  if (roof && !c.saving) { if (!c.cages) { c.crashed = true; return; } c.cages--; c.saving = true; }
  // while saved, only lying on its back ends it; a bounce does not restart the count
  c.roofed = roof ? ROOF_BOUNCE : Math.max(0, c.roofed - T.DT);
  c.down = c.roofed > 0 && Math.cos(c.chassis.a) < 0 ? c.down + T.DT : 0;
  if (c.down >= ON_BACK) c.crashed = true;
  if (!c.roofed && Math.cos(c.chassis.a) > 0) c.saving = false;
}
