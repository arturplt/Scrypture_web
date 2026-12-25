import { grazingBack, meadowBack } from './penMeadow';
import { resetBird, stepBird } from './penBirdBehaviour';
import { tunnels } from './penTunnels';
import { BIRDS, type GroupName } from './birds';
import { WILDLIFE } from './wildlifeBook';
import { LEPIDOPTERA } from './lepidoptera';
import { FISHING } from './fishingBook';
import { REGION_PW, VALE_PX_PER_PW, VALLEY_PW } from './valley';
import { swimX } from './penLake';
import { VALE_REGIONS, type ValeRegion } from './vale';

export const CHUNK = VALE_PX_PER_PW;
export const wrapChunk = (x: number) => ((x % VALLEY_PW) + VALLEY_PW) % VALLEY_PW;
/** `zoom` steps the magnification up (bigger pixels, a closer view) or down (never below one device pixel). */
export function grid(w: number, h: number, dpr: number, zoom = 0) {
  const magnification = Math.max(1, Math.round(dpr) + zoom);
  const unit = magnification / dpr;
  return { unit, width: Math.ceil(w / unit), height: Math.ceil(h / unit) };
}

// Independent random streams keep the terrain stable as the cast changes.
export function randomStream(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const woods = [6, 9, 10], field = [4, 5, 6, 9, 11], wet = [7, 8], coast = [0, 1, 14, 15];
const groups: Record<GroupName, number[]> = {
  garden: [5, 6, 9],
  thrushes: woods,
  finches: field,
  woods,
  crows: [...field, 3, 10, 12],
  pigeons: field,
  meadows: field,
  aerial: [...field, 1, 7, 8],
  water: [...wet, 14],
  marsh: wet,
  waders: [...wet, ...coast, 12],
  raptors: [2, 3, 4, 6, 10, 11, 12],
  owls: [...woods, 5, 11, 12],
  moor: [10, 11, 12],
  gulls: [...coast, 7, 13],
  seabirds: [...coast, 13],
};
type Zone = 'land' | 'bird' | 'air' | 'soil' | 'water' | 'shore';
export interface Species {
  id: string;
  name: string;
  zone: Zone;
  regions: number[];
  nocturnal: boolean;
  hunter: boolean;
}
function profile(id: string, name: string, zone: Zone, regions: number[]): Species {
  return {
    id,
    name,
    zone,
    regions,
    nocturnal:
      /bat$|pipistrelle|noctule|owl|badger|hedgehog|moth|glow-worm|dormouse|fox|beaver|otter|woodcock|mouse|rat$|toad|eel$|crayfish|earthworm|slug|wildcat|polecat|marten/i
        .test(name),
    hunter: /red fox|wildcat|polecat|weasel|stoat|marten|adder|snake/i.test(name),
  };
}
export const roster: Species[] = [
  ...BIRDS.map((b) => profile(b.id, b.name, 'bird', groups[b.group])),
  ...FISHING.filter((f) => f.id.startsWith('FISH-')).map((f) =>
    profile(f.id, f.name, 'water', f.kind === 'Coastal fish' ? coast : wet)
  ),
  ...LEPIDOPTERA.map((l) => ({ ...profile(l.id, l.name, 'air', field), nocturnal: l.group === 'moths' })),
  ...WILDLIFE.map(({ id, name, category }) => {
    const make = (zone: Zone, regions: number[]) => profile(id, name, zone, regions);
    if (id.startsWith('ACT-N04')) return make('water', wet);
    if (category === 'Amphibians' || id.startsWith('ACT-M01') || /raft spider|grass snake/i.test(name)) {
      return make('shore', wet);
    }
    if (/bat$|pipistrelle|noctule/i.test(name)) return make('air', [3, 6, 7, 9]);
    if (/mole$|earthworm|compost worm|woodlouse|millipede|centipede|springtail/i.test(name)) {
      return make('soil', [5, 6, 9, 10]);
    }
    if (/mountain hare/i.test(name)) return make('land', [11, 12]);
    if (/deer|squirrel|boar|marten|wildcat|dormouse/i.test(name)) return make('land', [...woods, 11]);
    if (category === 'Reptiles') return make('land', [1, 2, 3, 4, 5, 11]);
    if (/ACT-I05|mosquito|mayfly/.test(id + ' ' + name.toLowerCase())) return make('air', wet);
    if (/^ACT-I0[12]|bee$|wasp|hornet|hoverfly|crane fly/i.test(id + ' ' + name)) return make('air', field);
    if (/ant$|tiger beetle|wolf spider|jumping spider/i.test(name)) return make('land', [...field, 2, 3]);
    return make('land', field);
  }),
];
export interface Point {
  x: number;
  y: number;
}
export type Home = 'warren' | 'sett' | 'den' | 'gallery' | 'cavern' | 'lodge' | 'reef';
export function generateChunk(index: number, seed = 0x42524143) {
  const id = wrapChunk(index), region = Math.floor(id / REGION_PW), biome: ValeRegion = VALE_REGIONS[region];
  const rnd = randomStream(seed ^ Math.imul(id + 1, 7919));
  const marine = coast.includes(region), water = marine || wet.includes(region);
  const home: Home = marine
    ? 'reef'
    : water
    ? 'lodge'
    : region === 5 || region === 6 || region === 9
    ? (['sett', 'gallery', 'den', 'warren'] as const)[region === 5 ? id % 4 : Math.floor(rnd() * 4)]
    : 'cavern';
  const edge = (n: number) => 282 + Math.floor(randomStream(seed ^ Math.imul(wrapChunk(n) + 1, 104729))() * 111);
  const network = tunnels(home, rnd, edge(id), edge(id + 1));
  const building = !marine && (id % 4 === 0 || (region === 5 && id % 4 === 2))
    ? water ? 'lodge' : region === 5 ? (id % 8 === 2 ? 'shed' : id % 8 === 6 ? 'barn' : 'cottage') : region === 6 ? 'oak' : [
      'moss',
      'sandstone',
      'sandstone',
      'mine',
      'sun',
      'roots',
      'moss',
      'grotto',
      'grotto',
      'roots',
      'keep',
      'basalt',
      'glacier',
      'glacier',
      'keep',
    ][region]
    : '';
  const foodStream = randomStream(seed + id * 73);
  const food = Array.from(
    { length: 3 },
    (_, i) => ({ x: 32 + 80 * i + Math.floor(foodStream() * 28), y: -meadowBack((i + foodStream()) / 3), amount: 1 }),
  );
  return { id, region, biome, water, marine, home, ...network, building, door: 78, seed: seed ^ id, food };
}
export type Chunk = ReturnType<typeof generateChunk>;
export type Activity =
  | 'forage'
  | 'perch'
  | 'rest'
  | 'roam'
  | 'feed'
  | 'alert'
  | 'flee'
  | 'stalk'
  | 'chase'
  | 'return'
  | 'enter'
  | 'sleep'
  | 'exit'
  | 'swim'
  | 'fly'
  | 'dig'
  | 'groom'
  | 'stretch';
export interface Resident extends Point {
  species: Species;
  state: Activity;
  dir: number;
  phase: number;
  remaining: number;
  target: Point;
  hunger: number;
  patch: number;
  /** Surface travel is independent of altitude and tunnel coordinates. */
  back?: number;
  targetBack?: number;
  perch?: Point;
  /** a bird: 1 in the front half of the floor, 0 in the back half or in the trees and the sky behind it, and in between on its way from one to the other */
  near?: number;
  /** a bird on the wing: how far into the floor the place it is over lies, whatever its height (penBirdBehaviour's birdDepth) */
  depth?: number;
  shelter: 'burrow' | 'nest' | 'cover' | 'water' | 'soil';
  path: Point[];
  node: number;
  seenUntil: number;
  random: () => number;
  slot: number;
}
const pools = VALE_REGIONS.map((_, r) => roster.filter((s) => s.regions.includes(r)));
export function residents(c: Chunk, visit = 0): Resident[] {
  const out: Resident[] = [];
  const add = (zone: Zone, count: number, preferred?: string) => {
    const pool = pools[c.region].filter((s) => s.zone === zone);
    for (let i = 0; i < Math.min(count, pool.length); i++) {
      const slot = out.length, random = randomStream(Math.imul(c.id + 17, 397) + slot * 997 + visit * 73);
      const species = (i === 0 && preferred && pool.find((s) => s.name === preferred)) ||
        pool[(c.id * 7 + visit * count + i) % pool.length];
      if (out.some((a) => a.species === species)) continue;
      const point = zone === 'soil' ? { ...c.route[c.route.length - 2] } : {
        x: 28 + random() * 200,
        y: zone === 'water' ? 30 + random() * 51 : zone === 'air' || zone === 'bird' ? -38 - random() * 65 : 0,
      };
      const shelter = zone === 'bird'
        ? 'nest'
        : zone === 'water'
        ? 'water'
        : zone === 'soil'
        ? 'soil'
        : !c.routes.length || zone === 'air' || /deer|boar|hare|squirrel|butterfly|moth/i.test(species.name)
        ? 'cover'
        : 'burrow';
      const path = shelter === 'burrow'
        ? c.routes[i % c.routes.length]
        : shelter === 'soil'
        ? c.route.slice(-2)
        : shelter === 'water'
        ? [{ x: i % 2 ? 220 : 44, y: 108 }]
        : [c.food[i % c.food.length]];
      out.push({
        shelter,
        path: [...path],
        ...point,
        ...(zone === 'land' || zone === 'shore' ? { back: grazingBack(species.name, randomStream(c.seed + slot * 397)()) } : {}),
        species,
        slot,
        random,
        hunger: random() * .62,
        patch: -1,
        dir: 1,
        phase: 0,
        remaining: random() * 2,
        seenUntil: 0,
        node: 2,
        target: point,
        state: zone === 'water' ? 'swim' : zone === 'air' || zone === 'bird' ? 'fly' : 'rest',
      });
    }
  };
  add('bird', 3);
  add('air', 2);
  add('water', 3);
  add('shore', 2, c.id % 2 ? 'European otter' : 'Eurasian beaver');
  add('land', 3, ({ warren: 'European rabbit', sett: 'European badger', den: 'Red fox' } as Record<string, string>)[c.home]);
  add('soil', 1, c.home === 'gallery' ? 'European mole' : undefined);
  spaceBeds(out);
  // Fish keep to the water between the lake's banks.
  for (const a of out) if (a.shelter === 'water') {
    a.x = swimX(c, a.x);
    a.target = { x: a.x, y: a.y };
    a.path = a.path.map((p) => ({ ...p, x: swimX(c, p.x) }));
  }
  return out;
}

// Initialise offscreen arrivals in their shelters. Live changes of light use the
// return/enter/exit states instead, so the same animal travels both ways.
export function settleResidents(animals: Resident[], night: boolean) {
  for (const a of animals) {
    if (a.species.zone === 'bird') resetBird(a);
    if (a.species.nocturnal === night) {
      if (a.state === 'sleep') {
        a.state = 'rest';
        a.remaining = 0;
        a.node = 0;
        a.x = a.path[0].x;
        a.y = a.path[0].y;
        a.target = a.path[0];
      }
      continue;
    }
    if (a.back !== undefined) a.back = a.targetBack = 0;
    a.node = a.path.length - 1;
    a.target = a.path[a.node];
    a.x = a.target.x;
    a.y = a.target.y;
    a.state = 'sleep';
    a.remaining = 0;
  }
}

// Only the last point belongs to the individual. Never edit the shared tunnel geometry.
export function setBed(a: Resident, bed: Point) {
  const last = a.path.length - 1;
  a.path[last] = bed;
  if (a.state === 'sleep') {
    a.x = bed.x;
    a.y = bed.y;
    a.target = bed;
  } else if ((a.state === 'return' && last === 0) || (a.state === 'enter' && a.node === last)) a.target = bed;
}

export function spaceBeds(animals: Resident[]) {
  const groups = new Map<string, Resident[]>();
  for (const a of animals) {
    const p = a.path[a.path.length - 1];
    const key = p.x + ',' + p.y;
    const group = groups.get(key) ?? [];
    group.push(a);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.forEach((a, i) => {
      if (!i) return;
      const p = a.path[a.path.length - 1];
      const spread = a.shelter === 'water' ? 32 : a.shelter === 'cover' ? 20 : 14;
      setBed(a, { x: Math.min(238, Math.max(18, p.x + spread * (i % 2 ? 1 : -1))), y: p.y - (i > 2 ? 10 : 0) });
    });
  }
}

import { departed, mindOf, tickNeeds, wanderX } from './penMind';
import { type Env, statusOf } from './penSeason';
export function stepResidents(c: Chunk, animals: Resident[], night: boolean, dt: number, env?: Env) {
  for (const p of c.food) p.amount = Math.min(1, p.amount + dt / 42 * (env?.foodRate ?? 1));
  for (const a of animals) {
    const { species: s, random: r } = a, zone = s.zone;
    // Visitors that have left are not here at all; sleepers of the cold months stay down.
    const status = env ? statusOf(s, env.month) : 'active';
    if (status === 'away' || departed.has(a)) continue;
    const active = s.nocturnal === night && status === 'active';
    const path = a.path;
    const set = (state: Activity, time: number, point: Point & { back?: number } = a) => {
      a.state = state;
      a.remaining = time;
      a.target = { x: point.x, y: point.y };
      if (a.back !== undefined) {
        if (state === 'roam' || state === 'flee') a.targetBack = grazingBack(s.name, r());
        else if (state === 'forage') a.targetBack = -point.y;
        else if (state === 'return' || state === 'enter' || state === 'exit') a.targetBack = 0;
        else if (state === 'chase' || state === 'stalk') a.targetBack = point.back ?? a.back;
        else a.targetBack = a.back;
      }
    };
    // A cover bed has a negative screen offset. Transfer it to walking
    // depth on waking so returning to level ground causes no visible jump.
    if (a.back !== undefined && a.y < 0 && a.state !== 'return' && a.state !== 'sleep') {
      a.back = a.targetBack = -a.y;
      a.y = 0;
      a.target = { x: a.target.x, y: 0 };
    }
    const canGraze = !s.hunter && (zone === 'land' || zone === 'shore');
    const mind = mindOf(a), ground = zone === 'land' || zone === 'shore';
    tickNeeds(mind, a, animals, dt, env?.thirstRate ?? 1);
    a.hunger = Math.min(1, a.hunger + dt * (a.state === 'sleep' ? .004 : .021));
    if (a.state === 'feed') {
      const p = c.food[a.patch], bite = Math.min(a.hunger, dt * .34, p?.amount ?? 1);
      a.hunger -= bite;
      if (p) {
        p.amount -= bite;
        if (p.amount <= 0.01) a.remaining = 0;
      }
    } else if (a.state !== 'forage') a.patch = -1;
    if (zone === 'bird') {
      stepBird(c, a, animals, active, dt, mind);
      continue;
    }
    const underground = ['enter', 'exit', 'sleep', 'dig'].includes(a.state);
    const distanceTo = (b: Point & { back?: number }) => Math.hypot(b.x - a.x, b.y - (b.back ?? 0) - a.y + (a.back ?? 0));
    const danger = zone === 'land' && !s.hunter && !underground &&
      animals.find((b) => b.species.hunter && b.state !== 'sleep' && b.y <= 0 && distanceTo(b) < 46 * (1.35 - .7 * mind.bold));
    a.remaining -= dt;
    const arrived = Math.hypot(a.x - a.target.x, a.y - a.target.y, (a.targetBack ?? a.back ?? 0) - (a.back ?? 0)) < 0.5;
    if (a.state === 'sleep') {
      if (active && a.remaining <= 0 && mind.energy > .7) {
        if (a.shelter === 'burrow') {
          a.node = path.length - 2;
          set('exit', Infinity, path[a.node]);
        } else if (zone === 'air') set('fly', 5, { x: 24 + r() * 208, y: -38 - r() * 65 });
        else set('rest', .1);
      }
    } else if (a.state === 'enter' || a.state === 'exit') {
      if (arrived) {
        const entering = a.state === 'enter';
        if (entering && a.node === path.length - 1) set('sleep', active ? 3 + r() * 4 : 0, path[a.node]);
        else if (!entering && a.node === 0) set(ground ? 'stretch' : 'rest', ground ? 1.1 : .3);
        else {
          a.node += entering ? 1 : -1;
          set(a.state, Infinity, path[a.node]);
        }
      }
    } else if (a.state === 'return') {
      if (arrived) {
        if (path.length === 1 || zone === 'soil') set('sleep', 0);
        else {
          a.node = 1;
          set('enter', Infinity, path[1]);
        }
      }
    } else if (!active) {
      set('return', Infinity, zone === 'soil' ? path[path.length - 1] : path[0]);
    } else if (zone === 'soil') {
      if (arrived || a.state !== 'dig') {
        a.node = a.node === 1 ? 0 : 1;
        set('dig', Infinity, path[a.node]);
      }
    } else if (ground && a.shelter === 'burrow' && mind.energy < .1 && !danger && a.state !== 'flee' && a.state !== 'alert') {
      // Spent: go below for a nap.
      set('return', Infinity, path[0]);
    } else if ((danger || (mind.fear > .6 && ground)) && a.state !== 'flee' && a.state !== 'alert') {
      mind.fear = Math.max(mind.fear, danger ? .7 : 0);
      set('alert', 0.25 + (1 - mind.bold) * .1);
    } else if (a.state === 'alert' && a.remaining <= 0) {
      set('flee', 1.6, { x: danger && danger.x > a.x ? 20 : 236, y: 0 });
      mind.fear = 1;
    } else if (a.state === 'flee' && (arrived || a.remaining <= 0) && /rabbit|mouse|vole|rat|shrew/i.test(s.name)) {
      set('return', Infinity, path[0]);
    } else if (a.state === 'forage' && arrived) {
      set('feed', 2.4);
    } else if (a.remaining <= 0 || (arrived && ['roam', 'fly', 'swim', 'stalk', 'chase', 'flee'].includes(a.state))) {
      const prey = s.hunter && a.hunger > .32 &&
        animals.find((b) =>
          b.species.zone === 'land' && b.state !== 'sleep' && !b.species.hunter && b.y <= 0 &&
          distanceTo(b) < 95
        );
      // A shared patch can be exhausted. Pick the nearest one with a meal left.
      let patch = -1, best = Infinity;
      const wary = mind.fear > .5 && a.hunger < .85;
      if (canGraze && (a.hunger > .58 || mind.thirst > .62) && !wary) {
        for (let i = 0; i < c.food.length; i++) {
          const p = c.food[i], distance = distanceTo(p);
          if (p.amount > .35 && distance < best) {
            best = distance;
            patch = i;
          }
        }
      }
      const x = ground ? wanderX(mind, a, animals, r) : 24 + r() * 208;
      const drink = patch === -1 && ground && c.water && mind.thirst > .62 && !wary;
      if (drink) {
        // Down to the water's edge: the bank at either end of a lake.
        set('forage', Infinity, { x: a.x < 128 ? 26 : 230, y: 0 });
        a.patch = -1;
      } else if (patch !== -1) {
        a.patch = patch;
        set('forage', Infinity, c.food[patch]);
      } else if (prey && distanceTo(prey) <= 6) set('feed', 2.5);
      else if (prey) set(distanceTo(prey) < 52 ? 'chase' : 'stalk', 0.45, prey);
      else if (zone === 'water') set('swim', 6, { x: swimX(c, x), y: 28 + r() * 55 });
      else if (zone === 'air') set('fly', 4, { x, y: -30 - r() * 82 });
      else if (r() < 0.55 || a.y < -20) set('roam', 5, { x, y: 0 });
      else if (ground && r() < .3) set(r() < .65 ? 'groom' : 'stretch', 1.4 + r() * 2);
      else set(canGraze ? 'rest' : r() < 0.4 ? 'feed' : 'rest', 1 + r() * 4);
    }
    // Walkers belong on the ground line: a food patch or a
    // roaming point above it only sets how far along they go, never how high.
    if (
      ground &&
      ['feed', 'rest', 'roam', 'forage', 'stalk', 'chase', 'alert', 'groom', 'stretch'].includes(a.state) && a.target.y < 0
    ) a.target = { x: a.target.x, y: 0 };
    const dx = a.target.x - a.x, dy = a.target.y - a.y, db = (a.targetBack ?? a.back ?? 0) - (a.back ?? 0), d = Math.hypot(dx, dy, db);
    const speed = ['return', 'enter', 'exit'].includes(a.state)
      ? (zone === 'air' ? 64 : 35)
      : a.state === 'chase' || a.state === 'flee'
      ? 72
      : a.state === 'fly' || a.state === 'perch'
      ? 44
      : a.state === 'dig'
      ? 6
      : a.state === 'stalk'
      ? 9
      : 19 * (ground ? .55 + .45 * Math.min(1, mind.energy / .4) : 1);
    if (d > 0) {
      const step = Math.min(dt * speed, d);
      a.x += dx * step / d;
      a.y += dy * step / d;
      if (a.back !== undefined) a.back += db * step / d;
      if (Math.abs(dx) > 0.1) a.dir = Math.sign(dx);
      a.phase += step / (zone === 'air' ? 5 : 18);
    }
  }
}
