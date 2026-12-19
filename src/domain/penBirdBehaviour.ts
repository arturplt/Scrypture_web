import { BIRDS, FLARE_FRAME, FLIGHT_CYCLE, FRAME, GLIDE_FRAME, type BirdSpecies } from './birds';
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
  from: Point; duration: number; lift: number; then: Activity; hold: number;
};
const legs = new WeakMap<Resident, Leg>();
const clampX = (x: number) => Math.max(20, Math.min(236, x));

export function resetBird(a: Resident) { legs.delete(a); }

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
  const go = (state: Activity, to: Point, speed: number, lift: number, then: Activity, seconds = 0) => {
    const dx = to.x - a.x, d = Math.hypot(dx, to.y - a.y);
    if (Math.abs(dx) > 1) a.dir = Math.sign(dx);
    a.target = to;
    a.state = state;
    a.remaining = Math.max(.15, d / speed);
    legs.set(a, { from: { x: a.x, y: a.y }, duration: a.remaining, lift, then, hold: seconds });
  };
  if (a.state === 'sleep') {
    legs.delete(a);
    if (!active) return;
    hold('perch', .3 + r());
  }
  if (!active && (a.state !== 'return' || !legs.has(a))) {
    go('return', bed, 85, 22, 'sleep');
  }
  const threat = active && !hunter && a.y > -35 && a.state !== 'flee' &&
    others.find(b => b.species.hunter && !departed.has(b) && b.state !== 'sleep' && b.y <= 0 &&
      Math.abs(b.x - a.x) < 58 - mind.bold * 26);
  if (threat || (active && mind.fear > .6 && a.y > -35 && a.state !== 'flee')) {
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
    const low = a.y < -65;
    go('fly', { x: across, y: low ? -28 - r() * 26 : -95 - r() * 46 }, 148, low ? -14 : 18, 'fly');
  } else if (coastal && !c.water && a.state === 'feed' && !hungry && r() < .55) {
    const x = clampX(a.x + (a.x < 128 ? 1 : -1) * (14 + r() * 18));
    go('roam', { x, y: a.y }, 18, 0, 'rest', .6);
  } else if ((hunter || coastal) && (!hungry || !flying)) {
    const height = a.species.nocturnal ? 52 : coastal ? 72 : 115;
    go('fly', { x: across, y: -height - r() * 34 }, coastal ? 80 : 68, 12, 'fly');
  } else if (hunter || coastal) {
    go('chase', { x: across, y: c.water ? 0 : -10 }, 165, -12, 'feed', 2.6);
  } else if (!flying && !perched && !hungry && (tired || r() < (swimmer ? .09 : .28))) {
    go('fly', home, 88, 25, 'perch', tired ? 8 : 2 + r() * 3);
  } else if (swimmer) {
    go(flying || perched ? 'fly' : 'swim', { x: clampX(a.x + (a.x < 128 ? 1 : -1) * (30 + r() * 60)), y: 0 },
      flying || perched ? 80 : 18, flying || perched ? 10 : 0, 'feed', 1 + r() * 2);
  } else if (flying || perched || hungry) {
    let patch = -1, best = Infinity;
    for (const [i, p] of c.food.entries()) {
      const distance = Math.abs(p.x - a.x);
      if (p.amount > .3 && distance < best) { best = distance; patch = i; }
    }
    a.patch = patch;
    const p = c.food[patch];
    const to = { x: p?.x ?? across, y: c.water ? 0 : p?.y ?? -10 };
    if (!flying && !perched && best < 3) hold('feed', 1.8 + r());
    else go('forage', to, 92, 14, 'feed', 1.8 + r());
  } else {
    const hop = style === 'hop', wade = style === 'wade';
    const dir = a.x < 50 ? 1 : a.x > 206 ? -1 : r() < .22 ? -a.dir : a.dir;
    const x = clampX(a.x + dir * (hop ? 9 + r() * 9 : 15 + r() * 18));
    go('roam', { x, y: a.y }, hop ? 54 : wade ? 11 : 23, hop ? 5 : 0,
      r() < .55 ? 'feed' : 'rest', .4 + r() * (wade ? 2.5 : 1));
  }
}

// Walk strips follow distance, so a planted foot holds its position even on slow frames.
export function birdWalkFrame(a: Resident, b: BirdSpecies) {
  if (a.state !== 'roam') return;
  const style = styles.get(b.id);
  if (style !== 'stride' && style !== 'wade' && style !== 'paddle' && style !== 'coast') return;
  const leg = legs.get(a);
  if (!leg) return;
  const stride = style === 'wade' && b.frame >= 80 ? 16 : 12;
  return Math.floor(Math.abs(a.x - leg.from.x) * 8 / stride) % 8;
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
