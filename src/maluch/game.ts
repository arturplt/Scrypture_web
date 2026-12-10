/** One run of a level: apples first, then the flower. Stepped at the physics rate; the time is the number of steps. */
import { ITEM_R, SPIKE_R, type Level, type Point } from './levels';
import type { Segment } from './physics';
import type { Spec } from './spec';
import { newTrickWatch, watchTricks, type Trick, type TrickWatch } from './tricks';
import { newCar, onChassis, step, turn, type Car, type Input } from './physics';
import { BUMPERS, BUMPER_R, DT, HEAD, ROOF, WHEEL_R } from './tuning';

/** What is pressed on one step; `turn` is a single press. */
export interface Controls extends Input { turn?: boolean }
export type Status = 'riding' | 'crashed' | 'won';
export interface Game { watch: TrickWatch; /** tricks not yet shown, and the coins of all of them */ tricks: Trick[]; bonus: number; level: Level; /** for each loop of the level: 0 while the car is going up its near side, 1 once it is over the top */ phase: (0 | 1)[]; car: Car; taken: boolean[]; ticks: number; log: Controls[]; status: Status; events: ('apple' | 'crash' | 'won')[] }

export function newGame(level: Level, spec?: Spec): Game {
  const car = newCar(level.start[0], level.start[1], 1, spec);
  return { watch: newTrickWatch(car), tricks: [], bonus: 0, level, phase: (level.loops ?? []).map(() => 0 as 0 | 1), car, taken: level.apples.map(() => false), ticks: 0, log: [], status: 'riding', events: [] };
}
/** The pieces of a loop the car meets depend on which side it is on: up the right side, the entry floor and the low right arc; over the top, the low left arc and the exit floor. So the floor on which it rolled in never sits under the ring it comes down. */
function phases(g: Game) {
  (g.level.loops ?? []).forEach((l, i) => {
    const { x, y } = g.car.chassis;
    if (y < l.cy) g.phase[i] = x < l.cx ? 1 : 0;
    else if (x < l.x1 - 0.5) g.phase[i] = 0;
    else if (x > l.x2 + 0.5) g.phase[i] = 1;
  });
}
const cache = new WeakMap<Level, Map<string, Segment[]>>();
/** What the car can touch now. */
export function segmentsOf(g: Game): readonly Segment[] {
  const loops = g.level.loops;
  if (!loops?.length) return g.level.segments;
  let by = cache.get(g.level);
  if (!by) cache.set(g.level, by = new Map());
  const key = g.phase.join('');
  let got = by.get(key);
  if (!got) by.set(key, got = [...g.level.segments, ...loops.flatMap((l, i) => l.segs.filter(q => q.when === 2 || q.when === g.phase[i]).map(q => q.s))]);
  return got;
}
export const millis = (g: Game) => Math.round(g.ticks * DT * 1000);
export const applesLeft = (g: Game) => g.taken.filter(t => !t).length;

/** Do the wheels, any edge of the body or the driver's head reach a thing of radius `r` at `p`? */
export function reaches(car: Car, p: Point, r: number): boolean {
  const near = (x: number, y: number, own: number) => Math.hypot(p[0] - x, p[1] - y) < own + r;
  const [hx, hy] = onChassis(car, HEAD.x, HEAD.y);
  return car.wheels.some(w => near(w.x, w.y, WHEEL_R)) || near(car.chassis.x, car.chassis.y, 0.35) || near(hx, hy, HEAD.r)
    || [...BUMPERS, ...ROOF].some(([x, y]) => near(...onChassis(car, x, y), BUMPER_R));
}

/** After a crash the car still tumbles; after the flower everything stops. */
export function tick(g: Game, input: Controls) {
  if (g.status === 'won') return;
  if (input.turn) turn(g.car);
  phases(g);
  step(g.car, input, segmentsOf(g));
  if (g.status === 'crashed') return;
  g.ticks++;
  g.log.push(input);
  if (g.car.crashed || g.level.spikes.some(s => reaches(g.car, s, SPIKE_R * 0.7))) { g.car.crashed = true; g.status = 'crashed'; g.events.push('crash'); return; }
  for (const t of watchTricks(g.watch, g.car)) { g.tricks.push(t); g.bonus += t.coins; }
  g.level.apples.forEach((a, i) => { if (!g.taken[i] && reaches(g.car, a, ITEM_R)) { g.taken[i] = true; g.events.push('apple'); } });
  if (applesLeft(g) === 0 && reaches(g.car, g.level.flower, ITEM_R)) { g.status = 'won'; g.events.push('won'); }
}
