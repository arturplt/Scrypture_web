/** The animals' state machines. One shared machine, one table of states; what differs per kind is in SPECIES (speeds, diet, fear) and in which transitions `decide` may take. Pure: it talks to the world only through `Sense`. */
import { SPECIES, SPEED_K, isAdult, type Food, type Kind, type Pose, type StateId } from './species';

export interface Agent {
  id: number; kind: Kind; /** which sprite draws it (set by the pen) */ art: string;
  x: number; /** height above the ground (a bird in flight) */ h: number; dir: 1 | -1;
  energy: number; age: number; alive: boolean;
  state: StateId; pose: Pose; /** seconds in this state */ t: number; /** when the state's timer is up */ until: number;
  tx: number; fromX: number; target: number; /** seconds until it can breed again */ cool: number; /** 0 male, 1 female */ sex: 0 | 1;
}

/** everything an animal may ask of, or do to, the world */
export interface Sense {
  rnd(): number; width: number; night: number;
  /** the nearest living animal of `kinds` within `range`, not counting `self` (sleepers only within half the range) */
  nearest(self: Agent, kinds: readonly Kind[], range: number): Agent | undefined;
  byId(id: number): Agent | undefined;
  /** how many of a kind are alive */
  count(kind: Kind): number;
  /** x the animal may roam: the room, or for a frog the pond and a leash around it */
  bounds(a: Agent): [number, number];
  /** the patch with the most `food` within `range`, as its centre x and how much is there */
  richest(a: Agent, food: Food, range: number): { x: number; amount: number } | undefined;
  bite(a: Agent, food: Food, dt: number): number;
  kill(hunter: Agent, prey: Agent): void;
  breed(mother: Agent): void;
}

const MARGIN = 14;
const clampX = (s: Sense, a: Agent, x: number) => { const [lo, hi] = s.bounds(a); return Math.min(hi - MARGIN, Math.max(lo + MARGIN, x)); };

/** walks `a` towards `tx` at `speed`; true once it is there */
function go(a: Agent, tx: number, speed: number, dt: number): boolean {
  const d = tx - a.x, step = speed * SPEED_K * dt;
  if (Math.abs(d) > 0.5) a.dir = d >= 0 ? 1 : -1;
  if (Math.abs(d) <= step) { a.x = tx; return true; }
  a.x += Math.sign(d) * step;
  return false;
}

function enter(a: Agent, s: StateId, sn: Sense, until = 0): void {
  a.state = s; a.t = 0; a.until = until; a.target = -1; a.h = 0;
  a.pose = s === 'sleep' ? 'sleep' : s === 'flee' || s === 'chase' ? 'run' : s === 'fly' ? 'fly' : s === 'wander' || s === 'stalk' || s === 'forage' || s === 'mate' ? 'walk' : 'idle';
  void sn;
}

/** the fox is the only one up by night; everyone else sleeps once it is dark (and wakes before dawn), unless it is too hungry to sleep */
const sleepy = (a: Agent, sn: Sense) => a.kind !== 'fox' && a.energy > 0.3 * SPECIES[a.kind].maxE && (a.state === 'sleep' ? sn.night > 0.45 : sn.night > 0.55);

/** the thing to do next, in priority order: sleep, hunt or forage when hungry, breed, then amble */
function decide(a: Agent, sn: Sense): void {
  const sp = SPECIES[a.kind];
  if (sleepy(a, sn)) return enter(a, 'sleep', sn);
  if (a.energy < sp.hungry * sp.maxE) {
    if (sp.preys.length) {
      const prey = sn.nearest(a, sp.preys.filter(k => sn.count(k) > SPECIES[k].min), sp.sight);   // it leaves the last few alone
      if (prey) { enter(a, 'stalk', sn); a.target = prey.id; return; }
    } else {
      const spot = bestFood(a, sn);
      if (spot) { enter(a, 'forage', sn); a.target = spot.food === 'plants' ? -2 : -3; a.tx = clampX(sn, a, spot.x + (sn.rnd() - 0.5) * 60); return; }
    }
  } else if (sp.preys.length && a.state !== 'rest' && sn.night < 0.3 && a.energy >= sp.full * sp.maxE) {
    // a fed predator by day lies up
    return enter(a, 'rest', sn, 6 + sn.rnd() * 8);
  }
  if (a.sex === 1 && a.cool <= 0 && isAdult(a.kind, a.age) && a.energy >= sp.breedE) {
    const mate = sn.nearest(a, [a.kind], 260);
    if (mate && mate.sex === 0 && isAdult(mate.kind, mate.age)) { enter(a, 'mate', sn); a.target = mate.id; return; }
  }
  const r = sn.rnd();
  if (a.kind === 'bird' && r < 0.18) {
    const [lo, hi] = sn.bounds(a), to = clampX(sn, a, a.x + (sn.rnd() - 0.5) * 400);
    enter(a, 'fly', sn, Math.max(0.8, Math.abs(to - a.x) / (60 * SPEED_K)));
    a.fromX = a.x; a.tx = Math.min(hi - MARGIN, Math.max(lo + MARGIN, to)); a.dir = a.tx >= a.x ? 1 : -1;
    return;
  }
  if (r < 0.55) { enter(a, 'wander', sn); const far = sn.rnd() < 0.3, reach = (far ? 70 + sn.rnd() * 60 : 20 + sn.rnd() * 40) * SPEED_K; a.tx = clampX(sn, a, a.x + (sn.rnd() < 0.5 ? -1 : 1) * reach); a.until = far ? 1 : 0; return; }
  enter(a, 'idle', sn, 1 + sn.rnd() * 3);
}

/** the richest patch it can eat from, and which pool it came for (remembered in `target`: -2 plants, -3 insects) */
function bestFood(a: Agent, sn: Sense): { x: number; amount: number; food: Food } | undefined {
  let best: { x: number; amount: number; food: Food } | undefined;
  for (const f of SPECIES[a.kind].eats) { const r = sn.richest(a, f, SPECIES[a.kind].sight * 2.5); if (r && r.amount >= 8 && (!best || r.amount > best.amount)) best = { ...r, food: f }; }
  return best;
}

/** one tick of one animal. The caller has already added `dt` to `a.age` and `a.t`. */
export function think(a: Agent, sn: Sense, dt: number): void {
  if (!a.alive) return;
  const sp = SPECIES[a.kind];
  // fear first: any enemy close by breaks whatever it was doing
  if (a.state !== 'flee' && a.state !== 'dead' && sp.fearedBy.length) {
    const foe = sn.nearest(a, sp.fearedBy, a.state === 'sleep' ? sp.fleeR * 0.5 : sp.fleeR);
    if (foe) { enter(a, 'flee', sn); a.target = foe.id; a.fromX = a.x; if (a.kind === 'bird') a.pose = 'fly'; }
  }
  const [lo, hi] = sn.bounds(a);
  switch (a.state) {
    case 'idle': case 'rest':
      a.pose = 'idle';
      if (a.t >= a.until) decide(a, sn);
      break;
    case 'wander': {
      const run = a.until > 0;
      a.pose = run ? 'run' : 'walk';
      if (go(a, a.tx, run ? sp.run : sp.walk, dt)) enter(a, 'idle', sn, 1 + sn.rnd() * 3);
      break;
    }
    case 'forage': {
      if (a.pose === 'eat') {
        const food: Food = a.target === -3 ? 'insects' : 'plants';
        const got = sn.bite(a, food, dt);
        if (got <= 0 || a.energy >= sp.full * sp.maxE) decide(a, sn);
        break;
      }
      a.pose = 'walk';
      if (go(a, a.tx, sp.walk, dt)) a.pose = 'eat';
      break;
    }
    case 'flee': {
      const foe = sn.byId(a.target);
      const away = foe && foe.alive ? (a.x >= foe.x ? 1 : -1) : a.dir;
      a.dir = away; a.pose = a.kind === 'bird' ? 'fly' : 'run';
      const speed = (a.kind === 'bird' ? 60 : sp.run) * SPEED_K;
      const x = a.x + away * speed * dt;
      a.x = Math.min(hi - 4, Math.max(lo + 4, x));
      if (a.kind === 'bird') a.h = Math.min(24, a.t * 30);
      const cornered = a.x <= lo + 4.01 || a.x >= hi - 4.01;
      if (cornered && a.kind !== 'bird') a.pose = 'idle';   // frozen against the wall
      if (a.t > 2.5 && !(foe && foe.alive && Math.abs(foe.x - a.x) < sp.fleeR * 1.4)) { a.h = 0; enter(a, 'idle', sn, 1 + sn.rnd() * 2); }
      break;
    }
    case 'fly': {
      const k = Math.min(1, a.t / a.until);
      a.x = a.fromX + (a.tx - a.fromX) * (k * k * (3 - 2 * k));
      a.h = Math.sin(Math.PI * k) * 16; a.pose = 'fly';
      if (k >= 1) enter(a, 'idle', sn, 1 + sn.rnd() * 2);
      break;
    }
    case 'stalk': case 'chase': {
      const prey = sn.byId(a.target);
      if (!prey || !prey.alive || prey.state === 'dead') { enter(a, 'idle', sn, 1); break; }
      const d = Math.abs(prey.x - a.x);
      if (a.state === 'stalk') {
        a.pose = 'walk';
        if (d > sp.sight * 1.2) { enter(a, 'idle', sn, 1); break; }
        go(a, prey.x, sp.walk, dt);
        if (d < 70) { const id = a.target; enter(a, 'chase', sn); a.target = id; }
      } else {
        a.pose = 'run';
        go(a, prey.x, sp.run * 1.7, dt);   // a burst: faster than any prey for a moment
        if (Math.abs(prey.x - a.x) < 6) { if (sn.rnd() < sp.catchP * (prey.pose === 'fly' ? 0.2 : 1)) { sn.kill(a, prey); enter(a, 'rest', sn, 4); a.pose = 'eat'; } else enter(a, 'rest', sn, 8); }
        else if (a.t > 2.5) enter(a, 'rest', sn, 8);
      }
      break;
    }
    case 'sleep':
      a.pose = 'sleep';
      if (!sleepy(a, sn)) decide(a, sn);
      break;
    case 'mate': {
      const mate = sn.byId(a.target);
      if (!mate || !mate.alive || a.cool > 0 || a.t > 20) { enter(a, 'idle', sn, 1); break; }
      a.pose = 'walk';
      if (go(a, clampX(sn, a, mate.x + (a.x < mate.x ? -8 : 8)), sp.walk, dt)) { sn.breed(a); enter(a, 'idle', sn, 3); }
      break;
    }
    case 'dead': break;
  }
  if (a.pose === 'eat' && a.state === 'rest' && a.t >= 3) a.pose = 'idle';
}

export { enter as enterState };
