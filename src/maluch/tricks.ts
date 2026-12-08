/** What the car does that is worth coins: time in the air, flips, turning round in mid-air, riding on one wheel. Tricks that follow each other build a combo that multiplies their coins. Watches the car after each step; no say in the physics. */
import type { Car } from './physics';
import { DT } from './tuning';

export interface Trick { kind: 'air' | 'backflip' | 'frontflip' | 'turn' | 'wheelie'; /** flips or turns, or whole tenths of a second */ n: number; coins: number; /** which in a row this is, from the second on */ combo?: number }
export interface TrickWatch { air: number; spin: number; angle: number; wheelie: number; /** which way the car faced, and the turns made in this flight */ dir: number; turns: number; /** tricks in a row, and the time left to add to them */ combo: number; hold: number; /** earned in the air, waiting for the landing to hold */ pending: Trick[]; settle: number }

export const MIN_AIR = 0.9, MIN_WHEELIE = 1.5, LAND_HOLD = 0.35, FLIP_COINS = 20;
export const TURN_COINS = 10, MAX_TURNS = 3, MIN_TURN_AIR = 0.4, COMBO_HOLD = 4, MAX_COMBO = 5;
const SLACK = 1;   // radians short of a full turn that still counts: the springs finish it

export const newTrickWatch = (car: Car): TrickWatch => ({ air: 0, spin: 0, angle: car.chassis.a, wheelie: 0, dir: car.dir, turns: 0, combo: 0, hold: 0, pending: [], settle: 0 });

/** Call after each step. Returns the tricks that have just been paid. */
export function watchTricks(w: TrickWatch, car: Car): Trick[] {
  const turned = car.chassis.a - w.angle; w.angle = car.chassis.a;
  if (car.crashed) { w.air = w.spin = w.wheelie = w.settle = w.turns = w.combo = 0; w.pending = []; return []; }
  const [left, right] = car.touching, out: Trick[] = [];
  const turnedRound = car.dir !== w.dir; w.dir = car.dir;
  if (!left && !right && turnedRound) w.turns++;
  if (!left && !right) { w.air += DT; w.spin += turned; }
  else if (w.air > 0) {   // down again
    const flips = Math.floor((Math.abs(w.spin) + SLACK) / (2 * Math.PI));
    if (flips > 0) w.pending.push({ kind: w.spin * car.dir < 0 ? 'backflip' : 'frontflip', n: flips, coins: FLIP_COINS * flips * flips });
    if (w.air >= MIN_AIR) w.pending.push({ kind: 'air', n: Math.floor(w.air * 10), coins: Math.round(w.air * 5) });
    const turns = Math.min(MAX_TURNS, w.turns);
    if (turns && w.air >= MIN_TURN_AIR) w.pending.push({ kind: 'turn', n: turns, coins: TURN_COINS * turns });
    if (w.pending.length) w.settle = LAND_HOLD;
    w.air = w.spin = w.turns = 0;
  }
  if (w.pending.length) {
    w.settle -= DT;
    if (w.settle <= 0 && Math.cos(car.chassis.a) > 0) out.push(...w.pending.splice(0));
  }
  const rear = car.dir === 1 ? left : right, front = car.dir === 1 ? right : left;
  if (rear && !front && car.chassis.vx * car.dir > 2) w.wheelie += DT;
  else if (front || (!rear && w.air > 0.2)) {
    if (w.wheelie >= MIN_WHEELIE) out.push({ kind: 'wheelie', n: Math.floor(w.wheelie * 10), coins: Math.round(w.wheelie * 4) });
    w.wheelie = 0;
  }
  // the combo lapses after a while on the ground with nothing new
  if (w.combo && !w.pending.length && (left || right) && (w.hold -= DT) <= 0) w.combo = 0;
  for (const t of out) {
    w.combo++; w.hold = COMBO_HOLD;
    if (w.combo > 1) { t.combo = w.combo; t.coins *= Math.min(MAX_COMBO, w.combo); }
  }
  return out;
}
