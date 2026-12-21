import { MEADOW_SPAN } from './penMeadow';

/**
 * Arthur in the Pen: he walks where he is steered or sent, carries a crate, and Bóbr follows him. No drawing and no DOM here (see ui/arthurLayer.ts).
 * Positions are native world pixels: `x` along the valley (a Pen position times CHUNK), `y` into the meadow, from 0 at the back to MEADOW_SPAN at the front.
 * The ground is seen at a slant, so a step in `y` counts double.
 */
export type ArthurAct = 'Idle' | 'Walk' | 'Run' | 'Hold' | 'Carry' | 'Lift' | 'Lower' | 'Jump' | 'Land';
export interface Spot { x: number; y: number }
/** `a`: which way he faces (radians, 0 towards us, positive to the right). `phase`: how far through the action's cycle, 0 to 1. */
export interface Body extends Spot { a: number; phase: number; act: ArthurAct }
export interface Target extends Spot { kind: 'go' | 'pick' | 'drop'; /** which way he turns once there */ a: number; /** where the ring is drawn (the crate's place, not his) */ mark: Spot }
export interface Party {
  arthur: Body; bobr: Body; crate: Spot & { a: number };
  /** the crate is in his arms */ holding: boolean;
  target: Target | null;
  /** he is bending to lift or lower: nothing interrupts it */ busy: 'Lift' | 'Lower' | null;
  progress: number; trail: Spot[];
  /** how far through a jump he is, 0 to 1 (null: on the ground) */ hop: number | null; /** seconds left of the bend of the knees after one */ landing: number;
  /** how far forward the ground goes now (less when the Pen is zoomed in) */ front: number;
}
/** `dx`, `dz`: -1, 0 or 1 (right and towards us are positive). */
export interface Steer { dx: number; dz: number; run: boolean }

const { PI, sin, cos, abs, atan2, hypot, min, max } = Math;
export const WALK = 48, RUN = 144;   // native pixels per second: the stride of each gait is drawn for these
const CARRY = 29, CARRY_FAST = 46, LIFT_TIME = .85, GAP = 46, HOP_TIME = .62, LAND_TIME = .2;
/** how high a jump goes, native pixels */
export const HOP = 30;
/** the crate stands this far in front of him */
const REACH_X = 14, REACH_Y = 4.8;

const clamp = (n: number, a: number, b: number) => min(b, max(a, n));
const turn = (from: number, to: number) => atan2(sin(to - from), cos(to - from));
const heading = (a: Spot, b: Spot) => atan2(b.x - a.x, (b.y - a.y) * 2);
const dist = (a: Spot, b: Spot) => hypot(a.x - b.x, (a.y - b.y) * 2);
const ground = (p: Party, y: number) => clamp(y, 0, p.front);

export function newParty(x: number, y: number, front = MEADOW_SPAN): Party {
  const at = clamp(y, 0, front), body = (dx: number, dy: number, a: number): Body => ({ x: x + dx, y: clamp(at + dy, 0, front), a, phase: 0, act: 'Idle' });
  return { arthur: body(0, 0, .85), bobr: body(55, 6, 1.18), crate: { x: x + 88, y: clamp(at - 10, 0, front), a: .66 }, holding: false, target: null, busy: null, progress: 0, trail: [], hop: null, landing: 0, front };
}

export function walkTo(p: Party, at: Spot) {
  if (p.busy) return;
  const to = { x: at.x, y: ground(p, at.y) };
  p.target = { ...to, kind: 'go', a: 0, mark: to };
}

/** Up he goes, on the spot or in his stride. Not with the crate in his arms, nor while he bends for it. False: he cannot now. */
export function jump(p: Party) {
  if (p.busy || p.holding || p.hop !== null) return false;
  p.hop = p.landing = 0;
  return true;
}
/** How far his feet are off the ground, native pixels. */
export const heightOf = (p: Party) => p.hop === null ? 0 : HOP * 4 * p.hop * (1 - p.hop);

/** Lift the crate, or set it down at `at` (or just in front of him): he walks to where he can reach it, then bends. */
export function useCrate(p: Party, at?: Spot) {
  if (p.busy) return;
  const { arthur, crate } = p, kind = p.holding ? 'drop' : 'pick';
  const q = kind === 'pick' ? crate : at ?? { x: arthur.x + REACH_X * sin(arthur.a), y: arthur.y + REACH_Y * cos(arthur.a) };
  const mark = { x: q.x, y: ground(p, q.y) }, a = dist(arthur, mark) < 2 ? arthur.a : heading(arthur, mark);
  // the side he comes from, else the nearest one that is still on the ground
  let spot = { x: mark.x - REACH_X, y: mark.y, a: PI / 2 };
  for (let j = 0; j < 17; j++) {
    const b = a + Math.ceil(j / 2) * (j % 2 ? -1 : 1) * PI / 8, y = mark.y - REACH_Y * cos(b);
    if (y >= -2 && y <= p.front + 2) { spot = { x: mark.x - REACH_X * sin(b), y: ground(p, y), a: b }; break; }
  }
  p.target = { ...spot, kind, mark };
}

/** What stands at a point of the ground picture: a tap there is for it, not for the grass. */
export function partyAt(p: Party, at: Spot): 'bobr' | 'crate' | 'arthur' | null {
  const { arthur, bobr, crate } = p;
  const loose = !p.holding && !p.busy;
  if (abs(at.x - bobr.x) < 17 && abs(at.y - bobr.y + 10) < 14 && !(loose && abs(at.x - crate.x) <= 18 && abs(at.y - crate.y + 7) < 20)) return 'bobr';
  if (loose && abs(at.x - crate.x) < 20 && abs(at.y - crate.y + 7) < 20) return 'crate';
  if (abs(at.x - arthur.x) < 17 && abs(at.y - arthur.y + heightOf(p) + 24) < 25) return 'arthur';
  return null;
}

/** One step towards a point; true once there. He turns before he sets off. */
function advance(who: Body, to: Spot, speed: number, dt: number, act: ArthurAct, stride: number) {
  const dx = to.x - who.x, dy = to.y - who.y, d = hypot(dx, 2 * dy), step = min(d, dt * speed);
  if (d < .06) return true;
  const diff = turn(who.a, atan2(dx, dy * 2));
  who.a += clamp(diff, -dt * 18, dt * 18);
  if (abs(diff) > 1.15) return false;
  who.x += dx * step / d; who.y += dy * step / d;
  who.act = act;
  who.phase = (who.phase + step / stride) % 1;   // (the feet keep to the ground: the cycle goes by distance, not time)
  return d <= step + .001;
}

function follow(p: Party, dt: number, stay: boolean, gait: ArthurAct) {
  const { arthur, bobr, trail } = p, was = bobr.act;
  bobr.act = 'Idle';
  if (!trail.length || dist(arthur, trail[trail.length - 1]) > 3) trail.push({ x: arthur.x, y: arthur.y });
  let length = 0, aim: Spot = trail[0];
  for (let i = trail.length - 1; i > 0; i--) {
    length += dist(trail[i], trail[i - 1]);
    if (length >= GAP) { aim = trail[i - 1]; trail.splice(0, i - 1); break; }
  }
  if (length < GAP && dist(arthur, bobr) < 52) aim = bobr;
  // beside the trail when Arthur doubles back over it or would hide him
  if (abs(aim.x - arthur.x) < 32 && abs(aim.y - arthur.y) < 39) {
    const side = (aim.x - arthur.x || bobr.x - arthur.x) >= 0 ? 1 : -1;
    aim = { x: arthur.x + side * 39, y: ground(p, arthur.y + (arthur.y > p.front - 18 ? -13 : 13)) };
  }
  const d = dist(bobr, aim);
  if (d > 3 && !stay) {
    const pace = gait === 'Run' ? RUN : gait === 'Walk' ? WALK : 30, speed = clamp(pace * .82 + d * 2.5, 22, 208), run = speed > 78;
    advance(bobr, aim, speed, dt, run ? 'Run' : 'Walk', run ? 21 : 15);
  }
  if (bobr.act === 'Idle') {
    if (was !== 'Idle') bobr.phase = 0;
    bobr.phase = (bobr.phase + dt * .35) % 1;
    bobr.a += clamp(turn(bobr.a, heading(bobr, arthur)), -dt * 4, dt * 4);
  }
}

/** Advance by `dt` seconds. `stay`: Bóbr stands where he is (he is talking); Arthur can still walk. */
export function stepParty(p: Party, dt: number, steer: Steer, front = MEADOW_SPAN, stay = false) {
  if (front !== p.front) {   // (zoomed or resized: what stood nearer than the ground now goes is brought back onto it)
    p.front = front;
    for (const q of [p.arthur, p.bobr, p.crate, p.target, p.target?.mark, ...p.trail]) if (q) q.y = ground(p, q.y);
  }
  while (dt > 1e-9) {
    const d = min(dt, 1 / 60);
    tick(p, d, steer, stay);
    dt -= d;
  }
}

function tick(p: Party, dt: number, { dx, dz, run }: Steer, stay: boolean) {
  const { arthur, crate } = p, was = arthur.act, rest = p.holding ? 'Hold' : 'Idle';
  arthur.act = rest;
  if (p.hop !== null) {
    p.hop += dt / HOP_TIME;
    if (p.hop >= 1) { p.hop = null; p.landing = LAND_TIME; }
  } else p.landing = max(0, p.landing - dt);
  if (p.busy) {
    p.progress += dt / LIFT_TIME;
    arthur.act = p.busy; arthur.phase = min(1, p.progress);
    if (p.progress >= 1) {
      p.holding = p.busy === 'Lift';
      if (!p.holding) { crate.x = arthur.x + REACH_X * sin(arthur.a); crate.y = ground(p, arthur.y + REACH_Y * cos(arthur.a)); crate.a = arthur.a; }
      p.busy = null; arthur.act = p.holding ? 'Hold' : 'Idle'; arthur.phase = 0;
    }
  } else {
    if (dx || dz) p.target = null;
    const to = dx || dz ? { x: arthur.x + dx * 6, y: ground(p, arthur.y + dz * 3) } : p.target;
    if (to) {
      const speed = p.holding ? (run ? CARRY_FAST : CARRY) : run ? RUN : WALK;
      const there = advance(arthur, to, speed, dt, p.holding ? 'Carry' : run ? 'Run' : 'Walk', p.holding ? 24 : run ? 54 : 32);
      if (there && p.target && (p.hop === null || p.target.kind === 'go')) {   // (he bends for the crate once he is down)
        if (p.target.kind !== 'go') { arthur.a = p.target.a; p.busy = p.target.kind === 'pick' ? 'Lift' : 'Lower'; arthur.act = p.busy; p.progress = arthur.phase = 0; }
        p.target = null;
      }
    }
    if (arthur.act === rest) arthur.phase = was === rest ? (arthur.phase + dt * .4) % 1 : 0;
  }
  const gait = arthur.act;
  if (p.hop !== null) { arthur.act = 'Jump'; arthur.phase = p.hop; }
  else if (p.landing && gait === 'Idle') { arthur.act = 'Land'; arthur.phase = 1 - p.landing / LAND_TIME; }
  else p.landing = 0;   // (he runs straight on)
  follow(p, dt, stay, gait);
}
