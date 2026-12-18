import { LIFE_STAGES } from './lifeStages';
import { type Chunk, type Point, randomStream, type Resident, residents, setBed } from './penWorld';
import { departed, mindOf } from './penMind';
import type { Env } from './penSeason';
import { clearOf, effort, soilFeatures } from './penSoil';
import type { ColonySave } from './valley';

const normalName = (s: string) =>
  s.toLowerCase().replace(/^(common|european) /, '').replace(/ butterfly$/, '').replace(/^barn swallow$/, 'swallow');
const young = new Map(
  LIFE_STAGES.filter((s) => s.kind === 'Nests and young' || s.kind === 'Pond life cycles' || s.kind === 'Insect development')
    .map((s) => [normalName(s.name), s]),
);
export const stagesFor = (a: Resident) => young.get(normalName(a.species.name));
const GROWN = 180;

export const WARREN_STAGES = 3;
const STAGE_SECONDS = 60;
export interface WarrenWork {
  points: Point[];
  radius: number;
  /** the chamber at the end of the new passage; absent for a loop or a way out */
  chamber?: { rx: number; ry: number };
  /** where the passage comes out on the ground (or on the lake floor), when it does */
  surface?: Point;
  /** how many times longer than plain soil this takes to dig (stones, roots, wet seams, depth) */
  effort: number;
  /** the chamber floor sits in groundwater */
  wet?: boolean;
}

// What a pair digs, in order, by what the chunk's home is. Rabbits: a nursery off
// the first gallery, a second chamber, a bolt-hole. Badgers (sett): a deep cub
// chamber, a loop that joins it back to the fork so the chambers interconnect,
// then another way out. Foxes (den): a cub chamber, a hidden back exit, a larder.
// Pure in the chunk seed.
export function warrenWorks(c: Chunk): WarrenWork[] {
  const r = randomStream(c.seed ^ 0x7a22e5), pick = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const clamp = (x: number) => Math.max(34, Math.min(222, x));
  const [, mid, fork] = c.route, bed = c.route[c.route.length - 1];
  const side = mid.x < 128 ? 1 : -1;
  const nursery = { x: clamp(mid.x + side * pick(36, 70)), y: mid.y + pick(26, 44) };
  const lower = { x: clamp(fork.x - side * pick(30, 64)), y: Math.max(bed.y, fork.y) + pick(30, 52) };
  const out = { x: clamp(bed.x + side * pick(30, 60)), y: 0 };
  const bend = (a: Point, b: Point) => ({ x: Math.round((a.x + b.x) / 2) + pick(-9, 9), y: Math.round((a.y + b.y) / 2) + pick(-6, 6) });
  type Plan = Omit<WarrenWork, 'effort' | 'wet'>;
  let list: Plan[];
  if (c.water) {
    // Lake dwellers: a dry nursery in the bank, a second door from the lake floor, a cache chamber for stores.
    const dry = { x: clamp(fork.x + side * pick(34, 62)), y: fork.y + pick(20, 34) };
    const door = { x: clamp(mid.x - side * pick(50, 90)), y: pick(128, 136) };
    const cache = { x: clamp(mid.x + side * pick(40, 70)), y: mid.y + pick(26, 40) };
    list = [
      { points: [fork, bend(fork, dry), dry], radius: 10, chamber: { rx: 29, ry: 16 } },
      { points: [bed, bend(bed, door), { x: door.x, y: door.y + 28 }, door], radius: 10, surface: door },
      { points: [mid, bend(mid, cache), cache], radius: 9, chamber: { rx: 22, ry: 14 } },
    ];
  } else if (c.home === 'sett') {
    const deep = { x: clamp(bed.x - side * pick(30, 70)), y: bed.y + pick(44, 62) };
    const way = { x: clamp(mid.x + side * pick(70, 110)), y: 0 };
    list = [
      { points: [bed, bend(bed, deep), deep], radius: 11, chamber: { rx: 31, ry: 18 } },
      { points: [deep, bend(deep, fork), fork], radius: 10 },
      { points: [fork, bend(fork, way), { x: way.x, y: 36 }, way], radius: 9, surface: way },
    ];
  } else if (c.home === 'den') {
    const cubs = { x: clamp(bed.x + side * pick(34, 58)), y: bed.y + pick(28, 44) };
    const back = { x: clamp(bed.x - side * pick(50, 90)), y: 0 };
    const larder = { x: clamp(mid.x + side * pick(30, 60)), y: mid.y + pick(30, 46) };
    list = [
      { points: [bed, bend(bed, cubs), cubs], radius: 8, chamber: { rx: 26, ry: 16 } },
      { points: [bed, bend(bed, back), { x: back.x, y: 34 }, back], radius: 7, surface: back },
      { points: [mid, bend(mid, larder), larder], radius: 8, chamber: { rx: 20, ry: 13 } },
    ];
  } else {
    list = [
      { points: [mid, bend(mid, nursery), nursery], radius: 9, chamber: { rx: 27, ry: 17 } },
      { points: [fork, bend(fork, lower), lower], radius: 9, chamber: { rx: 24, ry: 16 } },
      { points: [lower, bend(lower, out), { x: out.x, y: out.y + 40 }, out], radius: 7, surface: out },
    ];
  }
  const round = (q: Point) => ({ x: Math.round(q.x), y: Math.round(q.y) });
  const seam = soilFeatures(c).seam;
  return list.map((w) => {
    // Stones are dug round: every new waypoint moves clear of them, but the old gallery it starts from and the surface stay put.
    const last = w.points.length - 1;
    const points = w.points.map((q, i) => i === 0 || (w.surface && i === last) ? round(q) : clearOf(c, q, w.chamber && i === last ? w.chamber.rx * .5 : w.radius + 2));
    const end = points[last], wet = !!(w.chamber && seam && end.y + w.chamber.ry - 11 >= seam.y && end.y + w.chamber.ry - 11 <= seam.y + seam.h + 8);
    return { ...w, points, ...(w.surface ? { surface: points[last] } : {}), effort: effort(c, points, w.radius), ...(wet ? { wet } : {}) };
  });
}
// Who digs: rabbits, badgers and foxes in the soil, beavers and otters into the lake bank.
export const isDigger = (c: Chunk, parent?: Resident) =>
  !!parent && (c.water ? c.home === 'lodge' && /beaver|otter/i.test(parent.species.name) : /rabbit|badger|red fox/i.test(parent.species.name));

// The way down to a dug chamber: the parent's own route up to where the new passage branches off.
function pathVia(c: Chunk, work: WarrenWork) {
  const at = c.route.findIndex((q) => q.x === work.points[0].x && q.y === work.points[0].y);
  return [...c.route.slice(0, at < 0 ? 1 : at), ...work.points];
}

function relative(c: Chunk, parent: Resident, slot: number, nursery?: WarrenWork) {
  const bed = parent.path[parent.path.length - 1];
  const dug = slot === 15 && nursery?.chamber ? nursery.points[nursery.points.length - 1] : undefined;
  const point = dug ?? { x: Math.min(242, Math.max(14, bed.x + (slot === 15 ? 15 : -15))), y: bed.y + (slot === 15 ? 5 : 0) };
  const a: Resident = {
    ...parent,
    slot,
    path: dug ? pathVia(c, nursery!) : [...parent.path],
    ...point,
    target: point,
    random: randomStream(slot * 811 + parent.slot),
    remaining: 0,
    state: 'rest',
    phase: 0,
    seenUntil: 0,
    hunger: .2,
    patch: -1,
    dir: -1,
  };
  setBed(a, point);
  if (a.shelter === 'burrow') {
    a.state = 'sleep';
    a.node = a.path.length - 1;
  }
  return a;
}

// One household per chunk. Retain the adults and one grown offspring so
// revisiting a well-fed colony cannot cause unbounded population growth.
export const LARDER_MAX = 4;
const STOCK_SECONDS = 25;
/** The dug chamber that holds the stores: the last one dug (the den's larder, the lodge's cache), once it exists. */
export function larderWork(works: WarrenWork[], warren: number) {
  for (let i = Math.min(works.length, Math.floor(warren)) - 1; i >= 0; i--) if (works[i].chamber) return works[i];
  return undefined;
}
const DAY_MS = 24 * 3600 * 1000;
export const ABANDON_AFTER = 3 * DAY_MS;
export function createColony(c: Chunk, saved?: ColonySave, initialVisit = 0, now = Date.now()) {
  const visit = saved?.visit ?? initialVisit;
  const animals = residents(c, visit);
  const eligible = animals.filter((a) => stagesFor(a));
  const owner = eligible.find((a) => a.species.id === saved?.family?.parent);
  // A burrow left alone for days is abandoned: another burrower of the neighbourhood moves into the dug rooms and starts its own family there.
  const strangers = eligible.filter((a) => a.shelter === 'burrow' && isDigger(c, a) && a.species.id !== saved?.family?.parent);
  const moved = saved?.moved ?? 0;
  const squatter = saved && owner && (saved.warren ?? 0) >= 1 && now - saved.at > ABANDON_AFTER && strangers.length ? strangers[moved % strangers.length] : undefined;
  const parent = squatter ?? owner ?? eligible.find((a) => a.shelter === 'burrow') ?? eligible[0];
  const age = !squatter && parent && saved?.family?.parent === parent.species.id ? saved.family.age : 0;
  const warren = isDigger(c, parent) ? Math.min(WARREN_STAGES, saved?.warren ?? 0) : 0;
  const larder = Math.min(LARDER_MAX, saved?.larder ?? 0), stock = 0;
  const tenants = moved + (squatter ? 1 : 0);
  // The old owner is gone for good once another family lives there.
  const leaver = squatter ? owner : moved > 0 ? animals.find((a) => a.species.id === saved?.left && a !== parent) : undefined;
  if (leaver) departed.add(leaver);
  const idle = saved ? Math.max(0, (now - saved.at) / DAY_MS) : 0;
  const partner = parent ? relative(c, parent, 14) : undefined;
  if (partner) animals.push(partner);
  if (parent && age >= GROWN) animals.push(relative(c, parent, 15, warren >= 1 ? warrenWorks(c)[0] : undefined));
  animals.forEach((a, i) => {
    a.hunger = saved?.hunger[i] ?? a.hunger;
  });
  c.food.forEach((p, i) => {
    p.amount = saved?.food[i] ?? p.amount;
  });
  const mole = animals.find((a) => a.species.id === 'ACT-M02-01');
  const dig = saved?.dig ?? 0;
  if (mole) {
    const bed = digTip(c, 0);
    setBed(mole, bed);
    mole.path[0] = digTip(c, dig);
    mole.x = bed.x;
    mole.y = bed.y;
    mole.target = bed;
  }
  return { animals, visit, parent, partner, age, mole, dig, warren, tenants, larder, stock, takenOver: !!squatter, idle, left: leaver?.species.id ?? saved?.left, works: isDigger(c, parent) ? warrenWorks(c) : [] };
}
export type Colony = ReturnType<typeof createColony>;

export function colonySave(c: Chunk, p: Colony, at: number): ColonySave {
  return {
    at,
    visit: p.visit,
    dig: p.dig,
    ...(p.warren ? { warren: Math.round(p.warren * 1000) / 1000 } : {}),
    ...(p.tenants ? { moved: p.tenants } : {}),
    ...(p.larder ? { larder: p.larder } : {}),
    ...(p.left ? { left: p.left } : {}),
    food: c.food.map((f) => Math.round(f.amount * 1000) / 1000),
    hunger: p.animals.map((a) => Math.round(a.hunger * 1000) / 1000),
    ...(p.parent ? { family: { parent: p.parent.species.id, age: p.age } } : {}),
  };
}

export function digTip(c: Chunk, progress: number) {
  const start = c.route[c.route.length - 1];
  const dx = start.x > 128 ? -1 : 1;
  return { x: start.x + dx * Math.round(progress * 112), y: start.y + Math.round((207 - start.y) * progress) };
}

/** How readily a colony raises young: the season, the weather, how much there is to eat, and whether a hunter is about. */
export function breedingRate(c: Chunk, p: Colony, env?: Env) {
  if (!env) return 1;
  const fed = c.food.reduce((n, f) => n + f.amount, 0) / Math.max(1, c.food.length);
  const hunted = p.animals.some((a) => a.species.hunter && a.species !== p.parent?.species && a.state !== 'sleep' && a.y <= 0 && Math.abs(a.x - (p.parent?.x ?? 0)) < 95);
  return env.breeding * (.4 + .6 * fed) * (hunted ? .5 : 1);
}

export function growColony(c: Chunk, p: Colony, dt: number, env?: Env) {
  const { parent, partner, mole } = p;
  if (mole && mole.state === 'dig' && p.dig < 1) {
    const tip = mole.path[0];
    if (Math.hypot(mole.x - tip.x, mole.y - tip.y) < 3) {
      p.dig = Math.min(1, p.dig + dt / 54);
      mole.path[0] = digTip(c, p.dig);
      mole.node = 0;
      mole.target = mole.path[0];
    }
  }
  if (isDigger(c, parent) && partner && p.warren < WARREN_STAGES && (p.warren >= 1 || p.age > 0)) {
    // Both rabbits work the soil while they are up, fed and not frightened.
    const calm = [parent!, partner].every((a) => a.hunger < .5 && ['rest', 'roam', 'feed', 'forage', 'groom', 'stretch'].includes(a.state));
    if (calm) {
      const before = p.warren;
      p.warren = Math.min(WARREN_STAGES, p.warren + dt / STAGE_SECONDS / (p.works[Math.min(WARREN_STAGES - 1, Math.floor(p.warren))]?.effort ?? 1));
      // The first completed chamber becomes the nursery: the grown young sleep there.
      if (before < 1 && p.warren >= 1) {
        const kit = p.animals.find((a) => a.slot === 15);
        const work = warrenWorks(c)[0], end = work.points[work.points.length - 1];
        if (kit) {
          kit.path = pathVia(c, work);
          setBed(kit, end);
        }
      }
    }
  }
  if (parent && partner) {
    // Parents keep to the ground round the nursery while the young are in it.
    const young = p.age > 0 && p.age < GROWN, bed = parent.path[parent.path.length - 1];
    for (const a of [parent, partner]) {
      const m = mindOf(a);
      m.home = young ? bed.x : m.home;
      m.range = young ? Math.min(m.range, 46) : m.range;
    }
    // Stores: well-fed parents put food by in the larder; a hungry one eats from it before foraging.
    const larder = larderWork(p.works, p.warren);
    if (larder) {
      const fed = [parent, partner].every((a) => a.hunger < .3 && ['rest', 'roam', 'feed', 'groom', 'stretch'].includes(a.state));
      p.stock = fed ? p.stock + dt : 0;
      if (p.stock >= STOCK_SECONDS && p.larder < LARDER_MAX) {
        p.larder++;
        p.stock = 0;
      }
      const hungry = [parent, partner].find((a) => a.hunger > .72 && a.state !== 'flee');
      if (hungry && p.larder > 0) {
        hungry.hunger = Math.max(0, hungry.hunger - .45);
        p.larder--;
      }
    }
  }
  const rate = breedingRate(c, p, env);
  if (!parent || !partner || p.age >= GROWN || rate <= 0) return;
  if (p.age === 0) {
    if (
      [parent, partner].some((a) => a.hunger > .52 || a.state === 'sleep' || a.state === 'flee') ||
      Math.hypot(parent.x - partner.x, parent.y - partner.y) > 44
    ) return;
    const patch = c.food.find((f) => f.amount >= .65);
    if (!patch) return;
    patch.amount -= .3;
  }
  p.age = Math.min(GROWN, p.age + dt * rate);
  if (p.age === GROWN) {
    const child = relative(c, parent, 15, p.warren >= 1 ? warrenWorks(c)[0] : undefined);
    if (parent.state === 'sleep') child.state = 'sleep';
    p.animals.push(child);
  }
}

export function nursery(p: Colony, c: Chunk) {
  if (!p.parent || p.age <= 0 || p.age >= GROWN) return;
  const clip = stagesFor(p.parent);
  if (!clip) return;
  const dug = p.warren >= 1 && warrenWorks(c)[0];
  const bed = dug ? dug.points[dug.points.length - 1] : p.parent.path[p.parent.path.length - 1];
  const frame = Math.min(clip.steps.length - 2, Math.floor(p.age / GROWN * (clip.steps.length - 1)));
  return { clip, frame, x: bed.x, y: bed.y };
}
