/** The half pipe: a flat floor between two walls that curve up to straight. Swing from side to side; the score is how high the wheels get. */
import type { Controls } from './game';
import type { Point } from './levels';
import { newCar, step, turn, type Car, type Segment } from './physics';
import type { Spec } from './spec';
import { newTrickWatch, watchTricks, type Trick, type TrickWatch } from './tricks';
import { DT } from './tuning';

const RADIUS = 7, FLOOR = 5, COPING = 0.4, DECK = 6, WALL = 60, SWING = 30, SETTLE = 9;

// from the left wall's top, down its curve, across, and up the right one: `out` is the distance from the middle
const side: Point[] = [];
for (let i = 0; i <= 18; i++) { const a = Math.PI / 2 * i / 18; side.push([FLOOR + RADIUS * Math.sin(a), -RADIUS * (1 - Math.cos(a))]); }
side.push([FLOOR + RADIUS, -(RADIUS + COPING)], [FLOOR + RADIUS + DECK, -(RADIUS + COPING)], [FLOOR + RADIUS + DECK, -WALL]);
const ground: Point[] = [...[...side].reverse().map(([x, y]) => [-x, y] as const), ...side];
const segments: Segment[] = ground.slice(1).map((b, i) => [ground[i][0], ground[i][1], b[0], b[1]] as const);
export const PIPE = { ground, segments, apples: [] as Point[], spikes: [] as Point[], lip: RADIUS + COPING };

export interface Pipe { car: Car; level: typeof PIPE; taken: boolean[]; ticks: number; watch: TrickWatch; tricks: Trick[]; status: 'riding' | 'crashed'; /** metres above the floor now, and the most this try */ height: number; top: number; /** the record to draw a line at */ ruler: number }

export function newPipe(spec?: Spec, record = 0): Pipe {
  const car = newCar(0, -0.6, 1, spec);
  return { car, level: PIPE, taken: [], ticks: 0, watch: newTrickWatch(car), tricks: [], status: 'riding', height: 0, top: 0, ruler: record };
}

/** In the air with no lean held, the car swings its wheels towards the nearest bit of pipe, so a plain jump comes down on them. Holding a lean flips freely. */
function steady(c: Car, ground: readonly Segment[]) {
  let near = Infinity, nx = 0, ny = -1;
  for (const [ax, ay, bx, by] of ground) {
    const dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((c.chassis.x - ax) * dx + (c.chassis.y - ay) * dy) / (dx * dx + dy * dy)));
    const ux = c.chassis.x - ax - dx * k, uy = c.chassis.y - ay - dy * k, d = Math.hypot(ux, uy);
    if (d < near && d > 0) { near = d; nx = ux / d; ny = uy / d; }
  }
  const off = Math.atan2(nx, -ny) - c.chassis.a, diff = Math.atan2(Math.sin(off), Math.cos(off));
  const spin = (SWING * diff - SETTLE * c.chassis.w) * DT;
  for (const b of [c.chassis, ...c.wheels]) { b.vx -= spin * (b.y - c.chassis.y); b.vy += spin * (b.x - c.chassis.x); }
  c.chassis.w += spin;
}

export function tickPipe(g: Pipe, input: Controls) {
  if (input.turn) turn(g.car);
  step(g.car, input, g.level.segments);
  if (!input.tilt && !g.car.touching.some(Boolean)) steady(g.car, g.level.segments);
  g.ticks++;
  if (g.car.crashed) { g.status = 'crashed'; return; }
  // the lower wheel, on the wall or in the air
  g.height = Math.max(0, -Math.max(g.car.wheels[0].y, g.car.wheels[1].y) - g.car.spec.geo.wheelR);
  g.top = Math.max(g.top, g.height);
  g.tricks.push(...watchTricks(g.watch, g.car));
}
