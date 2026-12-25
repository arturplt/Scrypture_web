import { brink, inside, type Block, clear, collide, type Ground, hit, straight, wayRound } from './penBlocks';
import { MEADOW_SPAN } from './penMeadow';
import { stepPass, type Pass } from './penPassage';
import { type Fishing, rodPhase, startCast, stepFishing, stopFishing } from './fishing';

/**
 * Arthur in the Pen: he walks where he is steered or sent, carries a crate, and Bóbr follows him. No drawing and no DOM here (see ui/arthurLayer.ts).
 * Positions are native world pixels: `x` along the valley (a Pen position times CHUNK), `y` into the meadow, from 0 at the back to MEADOW_SPAN at the front.
 * The ground is seen at a slant, so a step in `y` counts double.
 */
/** How long each movement of the workshop lasts, in its ticks (24 a second). */
export const TICKS = {
  Blink: 12, 'Look around': 66, 'Look up': 34, 'Look down': 34, 'Foot tap': 36, Examine: 50, Stretch: 52, Yawn: 64, Wave: 40, Bow: 36, Celebrate: 45, Sad: 56, Surprised: 27, Think: 72,
  'Sit down': 22, Sit: 60, 'Stand up': 24, 'Lie down': 48, Sleep: 96, 'Wake up': 60, 'Pet Bóbr': 60, 'Hug Bóbr': 72, 'Pick low': 26,
  'Pick middle': 22, 'Pick high': 28, 'Open door': 32, 'Ladder up': 24, 'Ladder down': 24, Climb: 14, Hang: 36, Vault: 10, Fall: 12,
  Chop: 32, Mine: 34, Dig: 40, Plant: 34, Water: 50, Fish: 96, Eat: 48, Drink: 44,
  'Raise torch': 16, 'Lower torch': 16, 'Torch sweep': 60, 'Torch inspect': 48, Point: 32, Beckon: 40, 'Shield eyes': 42, Shiver: 32,
} as const;
export type Gesture = keyof typeof TICKS;
export type Haul = 'Push' | 'Pull' | 'Drag';
export type ArthurAct = 'Idle' | 'Walk' | 'Run' | 'Hold' | 'Carry' | 'Lift' | 'Lower' | 'Jump' | 'Land' | 'Crouch' | 'Crouch walk' | 'Crouch down' | 'Rise' | 'Roll' | 'Slide' | 'Show catch' | Haul | Gesture;
/** how he stands and moves with the torch in his hand; for everything else he puts it away until he is done */
const TORCHED = { Idle: 'Hold torch', Walk: 'Torch walk', Run: 'Torch run', Crouch: 'Torch crouch', 'Crouch walk': 'Torch crouch walk', 'Crouch down': 'Torch crouch down', Rise: 'Torch rise', Jump: 'Torch jump', Land: 'Torch land' } as const;
export type TorchAct = typeof TORCHED[keyof typeof TORCHED];
/** what he can be asked to do (`Crouch` also rises again, and slides if he is running; `Torch` takes the torch out, or puts it away) */
export type Move = Exclude<Gesture, 'Sit down' | 'Sit' | 'Stand up' | 'Lie down' | 'Sleep' | 'Wake up' | 'Raise torch' | 'Lower torch'> | 'Torch' | 'Rest' | 'Nap' | 'Crouch' | 'Roll' | Haul;
export const together = (act: ArthurAct | TorchAct) => act === 'Pet Bóbr' || act === 'Hug Bóbr';
const CHAINS: Partial<Record<Move, Gesture[]>> = { Rest: ['Sit down', 'Sit', 'Stand up'], Nap: ['Sit down', 'Lie down', 'Sleep', 'Wake up', 'Stand up'],
  Chop: ['Chop', 'Chop'], Mine: ['Mine', 'Mine'], 'Ladder up': ['Ladder up', 'Ladder up'], 'Ladder down': ['Ladder down', 'Ladder down'] };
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
  /** the walls, indoors: how far left and right he may go (no limit outdoors) */ minX: number; maxX: number;
  /** false: the crate was left somewhere else, outdoors or in another room */ crateHere: boolean;
  /** the movements still to play, the first one running, `t` seconds into it */ seq: Gesture[]; t: number;
  /** Bóbr is still coming over to be petted or hugged */ gather: boolean;
  /** crouched; `shift` is the seconds left of getting down or up */ low: boolean; shift: number;
  /** a roll or a slide under way */ burst: { act: 'Roll' | 'Slide'; t: number } | null;
  /** the crate being pushed, pulled or dragged: `side` is which way he faces it from (1: he stands left of it) */ haul: { kind: Haul; side: 1 | -1; left: number; travel: number; ready: boolean } | null;
  /** something was picked up: he stoops for it when he next stands still */ stoop: boolean;
  /** bedtime: left alone for a little, he sits, lies down and sleeps; `idle` is how long he has been left alone */ drowsy: boolean; idle: number;
  /** the length of Bóbr's step beside a grown one's (the young ones take more of them) */ pace: number;
  /** something lying on the ground that Bóbr is off to fetch; `found` once he is on it */ loot: Spot | null; found: boolean;
  /** he has the torch with him */ torch: boolean;
  /** what stands in the way (penBlocks.ts); set it with `setBlocks` */ blocks: readonly Block[];
  /** the ways round it that he and Bóbr are on */ ways: { arthur: Way | null; bobr: Way | null };
  /** seconds he has got no nearer to where he was sent */ balked: number;
  /** on his way through a door or on a ladder (penPassage.ts) */ pass: Pass | null;
  /** he is fishing (fishing.ts) */ fishing: Fishing | null;
  /** seconds Bóbr has been held up (below 0: he has given up going round, and comes straight through) */ snag: number;
}
interface Way { to: Spot; points: Spot[]; blocks: readonly Block[]; age: number }
/** `dx`, `dz`: -1, 0 or 1 (right and towards us are positive). */
export interface Steer { dx: number; dz: number; run: boolean }

const { PI, sin, cos, abs, atan2, hypot, min, max } = Math;
export const WALK = 48, RUN = 144;   // native pixels per second: the stride of each gait is drawn for these
const CARRY = 29, CARRY_FAST = 46, LIFT_TIME = .85, GAP = 46, HOP_TIME = .62, LAND_TIME = .2;
const CREEP = 28.8, DOWN_TIME = 8 / 24, UP_TIME = 10 / 24, HAUL = 48;
/** how long he stands about at bedtime before he lies down: just come in, and after being up and about */
const NOD = 1.5, DOZE = 12;
const RESTING: ArthurAct[] = ['Sit down', 'Sit', 'Lie down', 'Sleep', 'Wake up', 'Stand up'];
/** how fast Bóbr runs for what he has seen (native pixels per second) */
const FETCH = 120;
const BURST = { Roll: { time: .58, run: 70 }, Slide: { time: .75, run: 100 } };
/** how far from the crate he stands to move it each way, and the stride and length (ticks) of the gait */
const HAULS: Record<Haul, { reach: number; stride: number; ticks: number }> = { Push: { reach: 22, stride: 24, ticks: 24 }, Pull: { reach: 17, stride: 24, ticks: 28 }, Drag: { reach: 29, stride: 20, ticks: 30 } };
/** how high a jump goes, native pixels */
export const HOP = 30;
/** the crate stands this far in front of him */
const REACH_X = 14, REACH_Y = 4.8;

const clamp = (n: number, a: number, b: number) => min(b, max(a, n));
const turn = (from: number, to: number) => atan2(sin(to - from), cos(to - from));
const heading = (a: Spot, b: Spot) => atan2(b.x - a.x, (b.y - a.y) * 2);
const dist = (a: Spot, b: Spot) => hypot(a.x - b.x, (a.y - b.y) * 2);
const ground = (p: Party, y: number) => clamp(y, 0, p.front);
const along = (p: Party, x: number) => clamp(x, p.minX, p.maxX);

export function newParty(x: number, y: number, front = MEADOW_SPAN): Party {
  const at = clamp(y, 0, front), body = (dx: number, dy: number, a: number): Body => ({ x: x + dx, y: clamp(at + dy, 0, front), a, phase: 0, act: 'Idle' });
  return { arthur: body(0, 0, .85), bobr: body(55, 6, 1.18), crate: { x: x + 88, y: clamp(at - 10, 0, front), a: .66 }, holding: false, target: null, busy: null, progress: 0, trail: [], hop: null, landing: 0, front, minX: -Infinity, maxX: Infinity, crateHere: true, seq: [], t: 0, gather: false, low: false, shift: 0, burst: null, haul: null, stoop: false, drowsy: false, idle: DOZE - NOD, pace: 1, loot: null, found: false, torch: false, blocks: [], ways: { arthur: null, bobr: null }, balked: 0, snag: 0, pass: null, fishing: null };
}

/** the crate where it stands is in the way too (unless he moves it) */
const crateBlock = ({ crate: { x, y } }: Party): Block => ({ x0: x - 5, x1: x + 5, y0: y - 3, y1: y + 3, low: true });
const groundOf = (p: Party, crate = true): Ground => ({ blocks: crate && p.crateHere && !p.holding && !p.haul?.ready ? [...p.blocks, crateBlock(p)] : p.blocks, front: p.front, minX: p.minX, maxX: p.maxX });
/** What stands on the ground here now. The first time, whoever was put down in the middle of something is moved out of it at once. */
export function setBlocks(p: Party, blocks: readonly Block[]) {
  if (p.blocks === blocks) return;
  const first = !p.blocks.length && blocks.length;
  p.blocks = blocks;
  const sea = blocks.filter((b) => b.water), out = (q: Spot) => sea.some((b) => (inside(b, q.x, q.y)?.depth ?? 0) > 3);   // (sent to the sea by the map: straight onto the jetty, not over the water to it)
  if (!first && !sea.length) return;
  for (const q of [p.crate, p.arthur, p.bobr]) if ((first || out(q)) && (q !== p.crate || (p.crateHere && !p.holding))) Object.assign(q, clear(groundOf(p, q !== p.crate), { x: q.x, y: q.y }));
}
/** how far forward he can go at `x`: to the lip of the meadow, or the edge of the jetty */
export const edgeAt = (p: Party, x: number) => brink(groundOf(p, false), x);
/** the nearest free ground to a place */
export const freeSpot = (p: Party, at: Spot) => clear(groundOf(p), at);

/** What he is seen doing: the movement, or the same one with the torch in his hand. */
export const shownAct = (p: Party): ArthurAct | TorchAct => (p.torch && TORCHED[p.arthur.act as keyof typeof TORCHED]) || p.arthur.act;

/** he is in the middle of a door or a ladder: nothing else until he is through */
export const passing = (p: Party) => !!p.pass && !p.pass.approach;
/** Send him through a door or up a ladder: he walks to it first. False: he cannot now. */
export function goThrough(p: Party, pass: Pass): boolean {
  if (p.busy || p.burst || p.hop !== null || passing(p)) return false;
  cancel(p); stand(p); p.target = null; p.balked = 0;
  p.pass = pass;
  return true;
}

/** Leave off whatever he was asked to do (the crouch stays). */
export function cancel(p: Party) { if (!passing(p)) p.pass = null; if (p.fishing) { stopFishing(p.fishing); p.fishing = null; } p.seq = []; p.gather = false; p.haul = null; p.stoop = false; p.t = 0; p.idle = 0; }
function stand(p: Party) { p.low = false; p.shift = 0; }

/** Off to the water's edge, and cast from there. False: he cannot now. */
export function goFishing(p: Party, fishing: Fishing): boolean {
  if (p.busy || p.holding || p.burst || p.hop !== null || passing(p)) return false;
  // (a sign, a rock or a tree on the edge there: a step along from it, or the float from its other side)
  const { spot, side, stand: at } = fishing, clearAt = (x: number) => x === along(p, x) && dist(freeSpot(p, { x, y: edgeAt(p, x) }), { x, y: edgeAt(p, x) }) < 2;
  const free = [at, ...[side, -side].flatMap((s) => [60, 52, 68, 44, 76, 36, 84, 92].map((d) => spot - s * d))].find(clearAt);
  if (free === undefined) return false;
  fishing.stand = free; fishing.side = spot >= free ? 1 : -1;
  cancel(p); stand(p); p.target = null; p.balked = 0;
  p.fishing = fishing;
  return true;
}

/** Start a movement. False: he cannot now (crate in his arms, mid-air, or no room for it). */
export function perform(p: Party, move: Move): boolean {
  if (p.fishing || p.busy || p.holding || p.burst || p.hop !== null || passing(p)) return false;
  if (move === 'Crouch') {
    const running = p.arthur.act === 'Run';
    cancel(p);
    if (running && !p.low) { p.burst = { act: 'Slide', t: 0 }; p.low = true; p.target = null; return true; }
    p.low = !p.low; p.shift = p.low ? DOWN_TIME : UP_TIME;
    return true;
  }
  if (move === 'Roll') { cancel(p); stand(p); p.target = null; p.burst = { act: 'Roll', t: 0 }; return true; }
  if (move === 'Push' || move === 'Pull' || move === 'Drag') return haul(p, move);
  if (move === 'Torch') {
    p.torch = !p.torch;
    cancel(p);
    if (!p.low) { p.target = null; p.seq = [p.torch ? 'Raise torch' : 'Lower torch']; }
    return true;
  }
  cancel(p); stand(p); p.target = null;
  if (move === 'Torch sweep' || move === 'Torch inspect') { p.seq = p.torch ? [move] : ['Raise torch', move]; p.torch = true; return true; }
  p.seq = [...(CHAINS[move] ?? [move as Gesture])];
  if (together(p.seq[0])) {   // (side on, towards where Bóbr has room to stand)
    p.gather = true;
    const side = p.bobr.x >= p.arthur.x ? 1 : -1, g = groundOf(p), full = (s: number) => p.arthur.x + s * 24 > p.maxX || p.arthur.x + s * 24 < p.minX || hit(g, p.arthur.x + s * 24, p.arthur.y);
    p.arthur.a = (full(side) && !full(-side) ? -side : side) * PI / 2;
  }
  return true;
}

/** One sky clock per Pen, shared across rooms. A manual toggle lasts until the next dawn or dusk. */
export function createSkyTorch() {
  let dark = false, pending = false;
  return (p: Party, night: number, moving: boolean) => {
    // Separate thresholds prevent repeated gestures near the horizon.
    if (dark ? night < .45 : night >= .55) {
      dark = !dark;
      pending = true;
    }
    if (!pending) return;
    if (p.torch === dark) { pending = false; return; }
    if (p.pass || p.fishing) return;
    if (p.seq.length || p.holding || p.busy || p.haul || p.burst || p.hop !== null || p.landing || p.shift || p.stoop) return;
    // Keep his destination and stride. Only play the standing gesture when free to stop.
    if (moving || p.target || p.low) p.torch = dark;
    else perform(p, 'Torch');
    pending = false;
  };
}

/** Push, pull or drag the crate along the ground: from the side he is on, unless the walls leave no room that way. */
function haul(p: Party, kind: Haul): boolean {
  if (!p.crateHere) return false;
  const { arthur, crate } = p, { reach } = HAULS[kind];
  const capacity = (s: number) => {
    const start = crate.x - s * reach;
    if (start < p.minX || start > p.maxX) return -1;
    return s * (kind === 'Push' ? 1 : -1) > 0 ? p.maxX - max(start, crate.x) : min(start, crate.x) - p.minX;
  };
  let side: 1 | -1 = arthur.x < crate.x ? 1 : -1;
  if (capacity(side) < HAUL && capacity(-side) > capacity(side)) side = side === 1 ? -1 : 1;
  if (capacity(side) < 8) return false;
  cancel(p); stand(p); p.target = null;
  p.haul = { kind, side, left: min(HAUL, capacity(side)), travel: 0, ready: false };
  return true;
}

export function walkTo(p: Party, at: Spot) {
  if (p.busy || passing(p)) return;
  cancel(p);
  const to = freeSpot(p, { x: along(p, at.x), y: ground(p, at.y) });
  p.target = { ...to, kind: 'go', a: 0, mark: to };
}

/** Up he goes, on the spot or in his stride. Not with the crate in his arms, nor while he bends for it. False: he cannot now. */
export function jump(p: Party) {
  if (p.busy || p.holding || p.burst || p.hop !== null || passing(p)) return false;
  cancel(p); stand(p);
  p.hop = p.landing = 0;
  return true;
}
/** How far his feet are off the ground, native pixels. */
export const heightOf = (p: Party) => p.hop === null ? 0 : HOP * 4 * p.hop * (1 - p.hop);

/** Lift the crate, or set it down at `at` (or just in front of him): he walks to where he can reach it, then bends. */
export function useCrate(p: Party, at?: Spot) {
  if (p.busy || p.burst || passing(p) || (!p.holding && !p.crateHere)) return;
  cancel(p); stand(p);
  const { arthur, crate } = p, kind = p.holding ? 'drop' : 'pick';
  const q = kind === 'pick' ? crate : at ?? { x: arthur.x + REACH_X * sin(arthur.a), y: arthur.y + REACH_Y * cos(arthur.a) };
  const g = groundOf(p, false), on = { x: along(p, q.x), y: ground(p, q.y) }, mark = kind === 'drop' ? clear(g, on) : on, a = dist(arthur, mark) < 2 ? arthur.a : heading(arthur, mark);
  // the side he comes from, else the nearest one that is still on the ground
  let spot = { x: mark.x - REACH_X, y: mark.y, a: PI / 2 };
  for (let j = 0; j < 17; j++) {
    const b = a + Math.ceil(j / 2) * (j % 2 ? -1 : 1) * PI / 8, y = mark.y - REACH_Y * cos(b);
    const x = mark.x - REACH_X * sin(b);
    if (y >= -2 && y <= p.front + 2 && x >= p.minX - 2 && x <= p.maxX + 2 && !hit(g, along(p, x), ground(p, y), .5)) { spot = { x: along(p, x), y: ground(p, y), a: b }; break; }
  }
  p.target = { ...spot, kind, mark };
}

/** What stands at a point of the ground picture: a tap there is for it, not for the grass. */
export function partyAt(p: Party, at: Spot): 'bobr' | 'crate' | 'arthur' | null {
  const { arthur, bobr, crate } = p;
  const loose = !p.holding && !p.busy && p.crateHere;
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

/** Bóbr's step. Whatever holds him up for long, or leaves him far behind, he comes straight through. */
function bobrGoes(p: Party, to: Spot, speed: number, dt: number, act: ArthurAct, stride: number) {
  const { bobr } = p, was = { x: bobr.x, y: bobr.y };
  if (p.snag < 0 || dist(bobr, p.arthur) > 420) { p.snag = min(0, p.snag + dt); advance(bobr, to, speed, dt, act, stride); return; }
  go(p, 'bobr', to, speed, dt, act, stride);
  collide(groundOf(p), bobr, was);
  p.snag = dist(bobr, was) < speed * dt * .2 ? p.snag + dt : 0;
  if (p.snag > 1.5) p.snag = -1.5;
}

/** One step towards a point, round what stands in the way; true once there, or as near as he can get. */
function go(p: Party, kind: 'arthur' | 'bobr', to: Spot, speed: number, dt: number, act: ArthurAct, stride: number) {
  const who = p[kind], g = groundOf(p);
  let way = p.ways[kind];
  if (straight(g, who, to)) { p.ways[kind] = null; return advance(who, to, speed, dt, act, stride); }
  if (way) way.age += dt;
  if (!way || (way.blocks !== p.blocks && way.age > .3) || dist(way.to, to) > (way.age > .4 ? 1 : 24)) way = p.ways[kind] = { to: { x: to.x, y: to.y }, points: wayRound(g, who, to), blocks: p.blocks, age: 0 };
  while (way.points.length > 1 && (dist(who, way.points[0]) < .1 || straight(g, who, way.points[1]))) way.points.shift();
  return advance(who, way.points[0], speed, dt, act, stride) && way.points.length === 1;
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
    aim = { x: along(p, arthur.x + side * 39), y: ground(p, arthur.y + (arthur.y > p.front - 18 ? -13 : 13)) };
  }
  // something lies near: he leaves the trail to fetch it
  if (p.loot && !stay) {
    const to = freeSpot(p, { x: along(p, p.loot.x), y: ground(p, p.loot.y) });   // (as near as he can, if something stands on it)
    bobrGoes(p, to, FETCH, dt, 'Run', 21 * p.pace);
    p.found = dist(bobr, to) < 3;
  }
  const d = p.loot && !stay ? 0 : dist(bobr, aim);
  if (d > 3 && !stay) {
    const pace = gait === 'Run' ? RUN : gait === 'Walk' ? WALK : 30, speed = clamp(pace * .82 + d * 2.5, 22, 208), run = speed > 78;
    bobrGoes(p, aim, speed, dt, run ? 'Run' : 'Walk', (run ? 21 : 15) * p.pace);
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
  if (!passing(p)) for (const q of [p.arthur, p.bobr, p.crate]) q.x = along(p, q.x);   // (a ladder may stand beyond where he walks)
  while (dt > 1e-9) {
    const d = min(dt, 1 / 60);
    tick(p, d, steer, stay);
    dt -= d;
  }
}

function tick(p: Party, dt: number, { dx, dz, run }: Steer, stay: boolean) {
  const { arthur, crate } = p, was = arthur.act, from = { x: arthur.x, y: arthur.y }, rest = p.holding ? 'Hold' : 'Idle';
  if (p.pass && through(p, dt, !!(dx || dz), stay)) return;
  if (p.crateHere && !p.holding && !p.haul && !p.busy) collide(groundOf(p, false), crate, crate);   // (something was put up where it stood)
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
      if (!p.holding) { crate.x = along(p, arthur.x + REACH_X * sin(arthur.a)); crate.y = ground(p, arthur.y + REACH_Y * cos(arthur.a)); crate.a = arthur.a; }
      p.busy = null; arthur.act = p.holding ? 'Hold' : 'Idle'; arthur.phase = 0;
    }
  } else {
    if ((dx || dz) && !p.fishing) { p.target = null; cancel(p); }   // (with the rod out he stays where he is until he puts it away)
    if (p.burst) burst(p, dt);
    else if (p.fishing) angling(p, dt);
    else if (p.shift > 0) {
      p.shift = max(0, p.shift - dt);
      arthur.act = p.low ? 'Crouch down' : 'Rise'; arthur.phase = 1 - p.shift / (p.low ? DOWN_TIME : UP_TIME);
    } else if (p.haul) hauling(p, dt);
    else if (p.seq.length) acting(p, dt);
    else {
      const to = dx || dz ? { x: along(p, arthur.x + dx * 6), y: ground(p, arthur.y + dz * 3) } : p.target;
      if (p.low) arthur.act = 'Crouch';
      if (to) {
        const speed = p.low ? CREEP : p.holding ? (run ? CARRY_FAST : CARRY) : run ? RUN : WALK;
        const steered = !!(dx || dz), step = steered ? advance : (_: Body, ...a: [Spot, number, number, ArthurAct, number]) => go(p, 'arthur', ...a);
        let there = step(arthur, to, speed, dt, p.low ? 'Crouch walk' : p.holding ? 'Carry' : run ? 'Run' : 'Walk', p.low || p.holding ? 24 : run ? 54 : 32);
        if (p.target && p.hop === null) {
          p.balked = !there && dist(arthur, from) < speed * dt * .2 ? p.balked + dt : 0;
          if ((there && dist(arthur, p.target) > 1) || p.balked > 1.5) { p.target = null; p.balked = 0; there = false; }   // (there is no way to it)
        }
        if (there && p.target && (p.hop === null || p.target.kind === 'go')) {   // (he bends for the crate once he is down)
          if (p.target.kind !== 'go') { arthur.a = p.target.a; p.busy = p.target.kind === 'pick' ? 'Lift' : 'Lower'; arthur.act = p.busy; p.progress = arthur.phase = 0; }
          p.target = null;
        }
      } else if (p.stoop && !p.holding && !p.low && p.hop === null) { p.stoop = false; p.seq = ['Pick low']; p.t = 0; }
      if (arthur.act === rest || arthur.act === 'Crouch') arthur.phase = was === arthur.act ? (arthur.phase + dt * .4) % 1 : 0;
    }
  }
  if (!p.busy && !p.haul && !p.seq.length && !(p.fishing && p.fishing.stage !== 'walk')) collide(groundOf(p), arthur, from, heightOf(p));
  const gait = arthur.act;
  if (p.hop !== null) { arthur.act = 'Jump'; arthur.phase = p.hop; }
  else if (p.landing && gait === 'Idle') { arthur.act = 'Land'; arthur.phase = 1 - p.landing / LAND_TIME; }
  else p.landing = 0;   // (he runs straight on)
  // Bóbr rests when he does, where he is.
  if (RESTING.includes(arthur.act) && dist(arthur, p.bobr) < 90) { p.bobr.act = arthur.act; p.bobr.phase = arthur.phase; return; }
  if (!together(arthur.act) && !p.gather) follow(p, dt, stay, gait);
  bedtime(p, dt, !!(dx || dz));
}

/** His way to a door or a ladder, and through it. False: he has been called away. */
function through(p: Party, dt: number, steered: boolean, stay: boolean): boolean {
  const s = p.pass!, { arthur } = p;
  if (!s.approach) {
    const mine = !s.bobr.length;
    stepPass(s, arthur, p.bobr, dt, p.pace);
    if (mine && !s.arriving) follow(p, dt, stay, 'Idle');
    if (s.over && s.arriving) { p.pass = null; p.trail = []; arthur.phase = 0; arthur.act = p.holding ? 'Hold' : 'Idle'; }
    return true;
  }
  if (steered) { p.pass = null; return false; }
  const to = freeSpot(p, { x: along(p, s.approach.x), y: ground(p, s.approach.y) }), far = dist(arthur, to) > 70, from = { x: arthur.x, y: arthur.y };
  const speed = p.holding ? CARRY_FAST : far ? RUN * .75 : WALK * 1.2;
  const there = go(p, 'arthur', to, speed, dt, p.holding ? 'Carry' : far ? 'Run' : 'Walk', p.holding ? 24 : far ? 54 : 32);
  collide(groundOf(p), arthur, from);
  p.balked = !there && dist(arthur, from) < speed * dt * .2 ? p.balked + dt : 0;
  if (there || p.balked > 1) { s.approach = null; p.balked = 0; }   // (something stands on the spot: he goes from where he is)
  else follow(p, dt, stay, arthur.act);
  return true;
}

function bedtime(p: Party, dt: number, steered: boolean) {
  const still = !steered && !p.target && !p.fishing && !p.seq.length && !p.haul && !p.busy && !p.burst && !p.holding && p.hop === null;
  p.idle = still ? p.idle + dt : 0;
  if (p.drowsy && p.idle >= DOZE) { p.low = false; p.shift = 0; p.idle = 0; p.seq = ['Sit down', 'Lie down', 'Sleep']; p.t = 0; }
}

/** To the lip of the meadow, then the rod: the fishing itself is in fishing.ts. */
function angling(p: Party, dt: number) {
  const f = p.fishing!, { arthur } = p;
  if (f.stage === 'walk') {
    const to = freeSpot(p, { x: along(p, f.stand), y: edgeAt(p, along(p, f.stand)) }), far = dist(arthur, to) > 70, from = { x: arthur.x, y: arthur.y }, speed = far ? RUN * .75 : WALK * 1.2;
    const there = go(p, 'arthur', to, speed, dt, far ? 'Run' : 'Walk', far ? 54 : 32);
    p.balked = !there && dist(arthur, from) < speed * dt * .2 ? p.balked + dt : 0;
    if (!there && p.balked <= 1) return;
    p.balked = 0;
    // (something keeps him from the edge: he does not cast over the grass, nor so far or so near that it looks wrong)
    if (edgeAt(p, arthur.x) - arthur.y > 8 || abs(f.spot - arthur.x) > 100 || (f.spot - arthur.x) * f.side < 28) { cancel(p); return; }
    f.stand = arthur.x;
    startCast(f);
  }
  const over = stepFishing(f, dt), high = f.stage === 'show' || f.stage === 'back';
  const face = high ? .3 * f.side : 1.35 * f.side;
  arthur.a += clamp(turn(arthur.a, face), -dt * 14, dt * 14);
  arthur.act = high ? 'Show catch' : 'Fish';
  arthur.phase = high ? f.t * .4 % 1 : rodPhase(f);
  if (over) cancel(p);
}

function burst(p: Party, dt: number) {
  const b = p.burst!, { time, run } = BURST[b.act], { arthur } = p, step = run / time * dt;
  b.t += dt;
  arthur.x = along(p, arthur.x + sin(arthur.a) * step); arthur.y = ground(p, arthur.y + cos(arthur.a) * step / 2);
  arthur.act = b.act; arthur.phase = min(1, b.t / time);
  if (b.t >= time) p.burst = null;
}

function acting(p: Party, dt: number) {
  const { arthur, bobr } = p, act = p.seq[0];
  if (p.gather) {
    const spot = { x: along(p, arthur.x + 24 * sin(arthur.a)), y: arthur.y };
    bobr.act = 'Idle';
    if (!advance(bobr, spot, 90, dt, 'Run', 21)) return;
    bobr.a = arthur.a + PI; bobr.act = 'Idle'; p.gather = false; p.trail = []; p.t = 0;
  }
  p.t += dt;
  arthur.act = act; arthur.phase = min(1, p.t * 24 / TICKS[act]);
  if (arthur.phase < 1) return;
  p.t = 0;
  if (act === 'Sleep' && p.drowsy && p.seq.length === 1) return;   // (he sleeps on)
  p.seq.shift();
}

/** Bedtime begins or ends; asleep when it ends, he wakes and gets up. */
export function setDrowsy(p: Party, on: boolean) {
  if (p.drowsy === on) return;
  p.drowsy = on;
  if (on) p.idle = DOZE - NOD;
  else if (p.seq[0] === 'Sleep' && p.seq.length === 1) { p.seq = ['Wake up', 'Stand up']; p.t = 0; }
}

function hauling(p: Party, dt: number) {
  const h = p.haul!, { arthur, crate } = p, { reach, stride, ticks } = HAULS[h.kind];
  const face = (h.kind === 'Drag' ? -h.side : h.side) * PI / 2;
  if (!h.ready) {
    const to = { x: crate.x - h.side * reach, y: crate.y }, from = { x: arthur.x, y: arthur.y };
    const there = go(p, 'arthur', to, 80, dt, 'Walk', 32);
    p.balked = !there && dist(arthur, from) < dt * 16 ? p.balked + dt : 0;
    if ((there && dist(arthur, to) > 1) || p.balked > 1.5) { p.haul = null; p.balked = 0; return; }   // (no room on that side of it)
    if (there) { arthur.a = face; crate.a = h.side * PI / 2; h.ready = true; arthur.act = 'Idle'; }
    return;
  }
  const d = min(h.left, dt * stride * 24 / ticks), g = groundOf(p, false), x = along(p, crate.x + d * h.side * (h.kind === 'Push' ? 1 : -1));
  const into = (at: number, was: number) => hit(g, at, crate.y, .5) && !hit(g, was, crate.y, .5);
  if (into(x, crate.x) || into(x - h.side * reach, arthur.x)) { p.haul = null; return; }   // (up against something)
  crate.x = x;
  arthur.x = along(p, crate.x - h.side * reach); arthur.y = crate.y; arthur.a = face; arthur.act = h.kind;
  h.travel += d; h.left -= d; arthur.phase = (h.travel / stride) % 1;
  if (h.left < .001) p.haul = null;
}
