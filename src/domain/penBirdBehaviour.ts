import { BIRDS, FLARE_FRAME, FLIGHT_CYCLE, FRAME, GLIDE_FRAME, WALK_FRAMES, type BirdSpecies } from './birds';
import { BACK, FRONT, MID, meadowBack } from './penMeadow';
import { departed, type Mind } from './penMind';
import type { Activity, Chunk, Point, Resident } from './penWorld';

function styleOf(b: BirdSpecies) {
  if (['b61', 'b62'].includes(b.id) || b.group === 'waders') return 'wade';
  if (['water', 'marsh'].includes(b.group) || ['b116', 'b117'].includes(b.id)) return 'paddle';
  if (b.group === 'aerial' && b.id !== 'b57') return 'swoop';
  if (b.group === 'raptors' || b.group === 'owls' || b.id === 'b58') return 'hunt';
  if (b.group === 'gulls' || b.group === 'seabirds') return 'coast';
  if (['pigeons', 'moor', 'crows'].includes(b.group) || b.id === 'b13') return 'stride';
  return 'hop';
}
const styles = new Map(BIRDS.map(b => [b.id, styleOf(b)]));
const groundNest = new Set(['b40', 'b41', 'b42', 'b93', 'b94', 'b99']);
export function treeBird(id: string) {
  const style = styles.get(id);
  return style !== 'paddle' && style !== 'wade' && style !== 'coast' && !groundNest.has(id);
}

// A leg ends at a real destination. Only the short-lived motion lives outside the resident.
type Leg = {
  from: Point; duration: number; lift: number; then: Activity; hold: number; near: readonly [from: number, to: number]; depth: readonly [from: number, to: number];
};
const legs = new WeakMap<Resident, Leg>();
const clampX = (x: number) => Math.max(20, Math.min(236, x));

const GROUNDED = ['feed', 'roam', 'rest', 'forage'];
/** the part of the floor a height stands for */
const nearAt = (y: number) => -y < MID ? 1 : 0;

/** Trees stand 34 up the floor, and a nest's foot is 14 below the bird in it: it sits just in front of either. */
const homeDepth = (a: Resident) => a.perch ? 33 : -a.path[a.path.length - 1].y - 15;
/** the sky it flies in is over the back of the floor, and a low pass over the front of it */
const SKY = BACK, PASS = 22;
/** How far up the floor from its front edge a bird is, however high it flies: what stands nearer than that hides it, and it hides what stands farther. */
export function birdDepth(a: Resident) {
  if (legs.has(a)) return a.depth ?? SKY;
  if (['perch', 'groom', 'sleep'].includes(a.state)) return homeDepth(a);
  return GROUNDED.includes(a.state) || a.state === 'swim' ? -a.y : a.depth ?? SKY;
}

export function resetBird(a: Resident) {
  legs.delete(a);
  a.depth = undefined;
  a.near = a.perch || a.state === 'fly' ? 0 : nearAt(a.y);
}

export function stepBird(c: Chunk, a: Resident, others: Resident[], active: boolean, dt: number, mind: Mind) {
  const style = styles.get(a.species.id), r = a.random, bed = a.path[a.path.length - 1];
  const swimmer = style === 'paddle' && c.water;
  const hunter = style === 'hunt', aerial = style === 'swoop', coastal = style === 'coast';
  const home = a.perch ?? bed;
  const hold = (state: Activity, seconds: number) => {
    legs.delete(a);
    a.state = state;
    a.remaining = seconds;
    a.target = { x: a.x, y: a.y };
  };
  a.near ??= a.perch || a.state === 'fly' ? 0 : nearAt(a.y);
  /** somewhere on the floor, from its front edge to its back one (by the water, on the water now and then) */
  const ground = () => c.water && r() < .4 ? 0 : -meadowBack(r());
  // The trees and the open sky are at the back.
  const go = (state: Activity, to: Point, speed: number, lift: number, then: Activity, seconds = 0, near = then === 'fly' || to === a.perch ? 0 : nearAt(to.y)) => {
    const dx = to.x - a.x, d = Math.hypot(dx, to.y - a.y);
    if (Math.abs(dx) > 1) a.dir = Math.sign(dx);
    const depth: Leg['depth'] = [birdDepth(a), then === 'fly' ? near ? PASS : SKY : then === 'perch' || then === 'sleep' ? homeDepth(a) : -to.y];
    a.depth = depth[0];
    a.target = to;
    a.state = state;
    a.remaining = Math.max(.15, d / speed);
    legs.set(a, { from: { x: a.x, y: a.y }, duration: a.remaining, lift, then, hold: seconds, near: [a.near!, state === 'roam' || state === 'swim' ? a.near! : near], depth });
  };
  if (a.state === 'sleep') {
    legs.delete(a);
    if (!active) return;
    hold('perch', .3 + r());
  }
  if (!active && (a.state !== 'return' || !legs.has(a))) {
    go('return', bed, 85, 22, 'sleep');
  }
  const down = GROUNDED.includes(a.state), low = a.y > -35 || down;
  const threat = active && !hunter && low && a.state !== 'flee' &&
    others.find(b => b.species.hunter && !departed.has(b) && b.state !== 'sleep' && b.y <= 0 &&
      Math.hypot(b.x - a.x, down && !c.water ? (b.back ?? -a.y) + a.y : 0) < 58 - mind.bold * 26);
  if (threat || (active && mind.fear > .6 && low && a.state !== 'flee')) {
    const dir = threat ? (threat.x < a.x ? 1 : -1) : a.dir;
    go('flee', { x: clampX(a.x + dir * 110), y: -110 }, 155, 25, 'fly');
    mind.fear = 1;
    a.patch = -1;
  }

  a.remaining -= dt;
  const leg = legs.get(a);
  if (leg) {
    const t = Math.min(1, 1 - a.remaining / leg.duration);
    const landing = leg.then !== 'fly' && a.state !== 'roam' && a.state !== 'swim';
    const u = landing ? t * (1.6 - .6 * t) : t;
    a.x = leg.from.x + (a.target.x - leg.from.x) * u;
    a.y = leg.from.y + (a.target.y - leg.from.y) * u - 4 * leg.lift * t * (1 - t);
    // It grows as it comes to the front of the floor and shrinks as it leaves it, in the middle of the flight.
    const over = Math.max(0, Math.min(1, (t - .2) / .6));
    a.near = leg.near[0] + (leg.near[1] - leg.near[0]) * over;
    a.depth = a.state === 'roam' ? -a.y : leg.depth[0] + (leg.depth[1] - leg.depth[0]) * over;
    if (a.state === 'swim') a.y -= Math.sin(t * 4 * Math.PI);
    if (t < 1) return;
    a.x = a.target.x;
    a.y = a.target.y;
    hold(leg.then, leg.hold);
    if (leg.then === 'sleep' || leg.hold > 0) return;
    // Insect eaters catch their meal on the low pass.
    if (aerial && a.y > -65) {
      a.hunger = Math.max(0, a.hunger - .18);
      mind.thirst = Math.max(0, mind.thirst - .12);
    }
  } else if (a.state !== 'fly' && a.remaining > 0) return;

  /** a few steps nearer or farther as it walks, within the half of the floor it is in */
  const stroll = () => {
    if (-a.y < FRONT) return a.y;   // (on the water)
    const [from, to] = a.near ? [FRONT, MID - 1] : [MID, BACK];
    return -Math.max(from, Math.min(to, -a.y + (r() - .5) * 26));
  };
  const hungry = a.hunger > .5 || mind.thirst > .6;
  const across = a.x < 128 ? 165 + r() * 65 : 26 + r() * 65;
  const perched = a.state === 'perch' || a.state === 'groom';
  const flying = a.state === 'fly';
  const tired = mind.energy < .24;
  if (perched && a.state === 'perch' && !hungry && r() < .38) {
    a.dir *= -1;
    hold('groom', 1 + r());
  } else if (flying && (tired || (!hungry && r() < (aerial ? .06 : hunter ? .32 : .22)))) {
    go('fly', home, 85, 12, 'perch', tired ? 8 : 2 + r() * 4);
  } else if (aerial) {
    // (over the floor and up again into the sky behind it)
    const low = a.y < -65;
    go('fly', { x: across, y: low ? -30 - r() * 34 : -95 - r() * 46 }, 148, low ? -14 : 18, 'fly', 0, low ? 1 : 0);
  } else if ((coastal || hunter) && !c.water && a.state === 'feed' && !hungry && r() < (hunter ? .25 : .55)) {
    const x = clampX(a.x + (a.x < 128 ? 1 : -1) * (14 + r() * 18));
    go('roam', { x, y: stroll() }, a.near ? 18 : 11, 0, 'rest', .6);
  } else if ((hunter || coastal) && (!hungry || !flying)) {
    const height = a.species.nocturnal ? 52 : coastal ? 72 : 115;
    go('fly', { x: across, y: -height - r() * 34 }, coastal ? 80 : 68, 12, 'fly');
  } else if (hunter || coastal) {
    go('chase', { x: across, y: ground() }, 165, -12, 'feed', 2.6);
  } else if (!flying && !perched && !hungry && (tired || r() < (swimmer ? .09 : .28))) {
    go('fly', home, 88, 25, 'perch', tired ? 8 : 2 + r() * 3);
  } else if (swimmer) {
    go(flying || perched ? 'fly' : 'swim', { x: clampX(a.x + (a.x < 128 ? 1 : -1) * (30 + r() * 60)), y: 0 },
      flying || perched ? 80 : 18, flying || perched ? 10 : 0, 'feed', 1 + r() * 2);
  } else if ((flying || perched) && !hungry && r() < .6) {
    // Down anywhere on the floor, to see what there is.
    go('forage', { x: 26 + r() * 204, y: ground() }, 92, 14, 'feed', 1.4 + r());
  } else if (flying || perched || hungry) {
    // (one already down goes to the nearest patch; from above, any of them will do)
    let patch = -1, best = Infinity;
    for (const [i, p] of c.food.entries()) {
      const distance = flying || perched ? r() : Math.hypot(p.x - a.x, p.y - a.y);
      if (p.amount > .3 && distance < best) { best = distance; patch = i; }
    }
    a.patch = patch;
    const p = c.food[patch];
    const to = { x: p?.x ?? across, y: p?.y ?? ground() };
    if (!flying && !perched && best < 3) hold('feed', 1.8 + r());
    else go('forage', to, 92, 14, 'feed', 1.8 + r());
  } else {
    const wade = style === 'wade';
    const dir = a.x < 50 ? 1 : a.x > 206 ? -1 : r() < .22 ? -a.dir : a.dir;
    const x = clampX(a.x + dir * (15 + r() * 18));
    go('roam', { x, y: stroll() }, (wade ? 11 : 23) * (a.near ? 1 : .6), 0,
      r() < .55 ? 'feed' : 'rest', .4 + r() * (wade ? 2.5 : 1));
  }
}

/** the art a bird is drawn from (L1 near, L2 far), and how much larger or smaller while it is between the two */
export const birdLevel = (a: Resident): 1 | 2 => (a.near ?? 1) >= .5 ? 1 : 2;
export const birdScale = (a: Resident) => (1 + (a.near ?? 1)) / (birdLevel(a) === 1 ? 2 : 1);

// Steps follow distance, so a planted foot holds its position even on slow frames.
export function birdWalkFrame(a: Resident) {
  const leg = legs.get(a);
  if (a.state !== 'roam' || !leg) return;
  // (the art's own stride, at its two sizes)
  const stride = birdLevel(a) === 1 ? 12 : 6;
  return Math.floor(Math.hypot(a.x - leg.from.x, a.y - leg.from.y) * WALK_FRAMES / stride) % WALK_FRAMES;
}

export function birdFrame(a: Resident, b: BirdSpecies, time: number) {
  const leg = legs.get(a), style = styles.get(b.id);
  const beat = time + a.slot * .37 + Number(b.id.slice(1)) * .13;
  if (a.state === 'sleep') return FRAME.idle;
  if (a.state === 'feed' || a.state === 'groom') {
    const rhythm = beat % (style === 'wade' ? 1.8 : 1.2);
    return rhythm < .23 || (style === 'hop' && rhythm > .38 && rhythm < .57) ? FRAME.eat : FRAME.idle;
  }
  if (a.state === 'roam' || a.state === 'swim') return FRAME.idle;
  if (!leg && a.state !== 'fly') return FRAME.idle;
  if (leg && leg.then !== 'fly' && a.remaining < .16) return FLARE_FRAME;
  const soaring = style === 'hunt' || style === 'coast';
  if (a.state !== 'flee' && (a.state === 'chase' ||
    (leg && leg.duration - a.remaining > .32 && beat % 2.1 < (soaring ? 1.7 : .55)))) return GLIDE_FRAME;
  return FLIGHT_CYCLE[Math.floor(beat * (a.state === 'flee' ? 17 : soaring ? 7 : b.frame > 48 ? 9 : 15)) % 4];
}
