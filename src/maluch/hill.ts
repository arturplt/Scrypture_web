/** Hill mode: a road that is made as you go, from a seed, with a snow slide coming down behind. Fuel runs down; cans fill it. Landed tricks add fuel and hold the slide back; cones pay coins. The score is how far you got. */
import { rngFrom } from '../quiz/rng';
import { reaches, type Controls } from './game';
import { ITEM_R, SPIKE_R, type Point } from './levels';
import type { Spec } from './spec';
import { newTrickWatch, watchTricks, type Trick, type TrickWatch } from './tricks';
import { newCar, step, turn, type Car, type Segment } from './physics';
import { DT } from './tuning';

export const BURN_GAS = 1 / 24, BURN_IDLE = 1 / 90;
/** The slide: where it starts, how long it waits, how fast it comes (m/s) and the furthest it ever falls behind. */
export const SLIDE_START = -30, SLIDE_WAIT = 4, SLIDE_LAG = 35;
export const slideSpeed = (far: number) => Math.min(8, 2.5 + far * 0.005);
export const CONE_COINS = 2;
const AHEAD = 60, HIGHEST = 18, LOWEST = -10;
/** How steep the slopes are at `x` metres, in degrees. */
export const steepness = (x: number) => Math.min(44, 18 + Math.max(0, x) * 0.03);

export interface Road { ground: Point[]; segments: Segment[]; spikes: Point[]; apples: Point[]; flower?: Point; cans: Point[]; x: number; up: number; nextCan: number; rng: () => number }
export interface Hill { watch: TrickWatch; /** tricks not yet shown, and the coins of all of them */ tricks: Trick[]; bonus: number; car: Car; level: Road; taken: boolean[]; fuel: number; far: number; ticks: number; still: number; /** the front of the snow slide, and cones gathered */ slide: number; cones: number; status: 'riding' | 'crashed' | 'empty' | 'caught'; events: ('can' | 'cone' | 'crash' | 'empty' | 'caught')[] }

function point(r: Road, x: number, up: number) {
  const a = r.ground[r.ground.length - 1], b: Point = [x, -up];
  r.ground.push(b); r.segments.push([a[0], a[1], b[0], b[1]]);
}
function to(r: Road, dx: number, rise = 0) { r.x += dx; r.up += rise; point(r, r.x, r.up); }
function hill(r: Road, dx: number, h: number) {
  for (let i = 1; i <= 16; i++) point(r, r.x + dx * i / 16, r.up + h * Math.sin(Math.PI * i / 16) ** 2);
  r.x += dx;
}

/** Cones strung along the flight from a lip at the end of the road so far. */
function trail(r: Road) { [0.8, 1.4, 1.6, 1.3].forEach((h, i) => r.apples.push([r.x + 1 + i * 1.3, -r.up - h])); }

/** One more piece of road. The further out, the bigger and sharper. */
function piece(r: Road) {
  const hard = Math.min(1, r.x / 900), slope = Math.tan(steepness(r.x) * Math.PI / 180), n = (lo: number, hi: number) => lo + r.rng() * (hi - lo);
  // hills first, then bumps, climbs, drops and big jumps (6), then spiked pits (5)
  const kinds = r.x < 40 ? [0, 1] : r.x < 100 ? [0, 1, 6] : r.x < 250 ? [0, 1, 2, 3, 4, 6] : [0, 1, 2, 3, 4, 5, 5, 6, 6];
  let kind = kinds[Math.floor(r.rng() * kinds.length)];
  if (kind === 6 && r.up < LOWEST + 6) kind = 3;   // no room to jump downhill: climb
  to(r, n(3, 7));
  // a round hill `len` long is steepest at π × height / len
  if (kind === 0) { const len = n(8, 13); hill(r, len, len * slope / Math.PI * n(0.6, 1)); }
  else if (kind === 1) { const len = n(7, 11); hill(r, len, -len * slope / Math.PI * n(0.5, 0.85)); }
  else if (kind === 2) { const h = n(0.12, 0.2 + 0.1 * hard); for (let i = Math.floor(n(2, 5)); i > 0; i--) { to(r, 0.8, h); to(r, 0.8, -h); } }
  else if (kind === 3 || kind === 4) {   // up or down, turning back before the road leaves the picture
    const up = r.up > HIGHEST - 4 ? false : r.up < LOWEST + 4 ? true : kind === 3;
    const rise = n(1.5, 2.5 + 2 * hard);
    if (up) { to(r, 8); to(r, 1, 0.25); to(r, rise / (slope * n(0.9, 1.05)), rise); to(r, 1, 0.25); }
    else if (r.rng() < 0.5) to(r, 0.05, -rise);
    else to(r, rise / slope, -rise);
  } else if (kind === 6) {   // the big jump: a run down, a kicker, and a long slope to land on
    const drop = n(2, 3);
    to(r, 8); to(r, 7, -drop); to(r, 3); to(r, 2.5, 1);
    trail(r);
    to(r, 0.1, -1); to(r, 8, -drop); to(r, 8);
  } else {   // a kicker over a spiked pit
    const wide = n(2, 2.5 + hard);
    to(r, 12); to(r, 2.5, 0.9);
    trail(r);
    to(r, 0.1, -2); to(r, wide);
    for (let x = r.x - wide + 0.4; x < r.x - 0.2; x += 0.5) r.spikes.push([x, -r.up - 0.2]);
    to(r, 0.1, 1.2); to(r, 10);
  }
}

function extend(r: Road, until: number) {
  while (r.x < until) {
    piece(r);
    if (r.x >= r.nextCan) {   // on a flat bit after the piece
      to(r, 2); r.cans.push([r.x, -r.up - 0.5]); to(r, 2);
      r.nextCan = r.x + Math.min(110, 45 + r.x * 0.05);
    }
  }
}

export function newHill(seed: string, spec?: Spec): Hill {
  const ground: Point[] = [[-8, -8], [-8, 0]];
  const road: Road = { ground, segments: [[-8, -8, -8, 0]], spikes: [], apples: [], cans: [], x: -8, up: 0, nextCan: 40, rng: rngFrom(`maluch:${seed}`) };
  to(road, 16);
  extend(road, AHEAD);
  const car = newCar(0, -0.6, 1, spec);
  return { watch: newTrickWatch(car), tricks: [], bonus: 0, car, level: road, taken: [], fuel: 1, far: 0, ticks: 0, still: 0, slide: SLIDE_START, cones: 0, status: 'riding', events: [] };
}

/** The pieces of ground around `x` (they lie in order of x). */
function near(s: readonly Segment[], x: number): Segment[] {
  let lo = 0, hi = s.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (s[m][2] < x - 4) lo = m + 1; else hi = m; }
  const out: Segment[] = [];
  for (let i = lo; i < s.length && s[i][0] <= x + 4; i++) out.push(s[i]);
  return out;
}

export function tickHill(g: Hill, input: Controls) {
  if (input.turn) turn(g.car);
  const live = g.status === 'riding', gas = input.gas && g.fuel > 0;
  step(g.car, { ...input, gas }, near(g.level.segments, g.car.chassis.x));
  if (!live) {   // the slide rolls on over a car that has stopped
    if (g.slide < g.car.chassis.x + 3) g.slide += Math.max(slideSpeed(g.far), g.status === 'caught' ? 8 : 0) * DT;
    return;
  }
  g.ticks++;
  const road = g.level, x = g.car.chassis.x;
  extend(road, x + AHEAD);
  g.fuel = Math.max(0, g.fuel - (gas ? BURN_GAS : BURN_IDLE) * g.car.spec.burn * DT);
  g.far = Math.max(g.far, x);
  if (g.car.crashed || road.spikes.some(s => Math.abs(s[0] - x) < 3 && reaches(g.car, s, SPIKE_R * 0.7))) { g.car.crashed = true; g.status = 'crashed'; g.events.push('crash'); return; }
  if (g.ticks * DT > SLIDE_WAIT) g.slide += slideSpeed(g.far) * DT;
  g.slide = Math.max(g.slide, g.far - SLIDE_LAG);
  if (x - 1 < g.slide) { g.status = 'caught'; g.events.push('caught'); return; }
  for (const t of watchTricks(g.watch, g.car)) {
    g.tricks.push(t); g.bonus += t.coins;
    g.fuel = Math.min(1, g.fuel + t.coins / 250); g.slide -= t.coins / 4; g.car.charge = g.car.spec.boost;
  }
  for (let i = road.apples.length - 1; i >= 0; i--) if (Math.abs(road.apples[i][0] - x) < 3 && reaches(g.car, road.apples[i], ITEM_R)) { road.apples.splice(i, 1); g.cones++; g.bonus += CONE_COINS; g.events.push('cone'); }
  for (let i = road.cans.length - 1; i >= 0; i--) if (Math.abs(road.cans[i][0] - x) < 3 && reaches(g.car, road.cans[i], ITEM_R)) { road.cans.splice(i, 1); g.fuel = 1; g.events.push('can'); }
  // out of fuel, the run lasts as long as the car still rolls
  g.still = g.fuel === 0 && Math.abs(g.car.chassis.vx) < 0.4 ? g.still + DT : 0;
  if (g.still > 1.5) { g.status = 'empty'; g.events.push('empty'); }
}
