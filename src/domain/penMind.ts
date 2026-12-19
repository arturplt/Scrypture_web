import type { Resident } from './penWorld';

// The inner life of a resident, kept beside it (never in saved state): needs that rise and fall,
// a personality drawn from who it is, and the ground it calls its own. Pure and deterministic.
export interface Mind {
  /** 0 timid .. 1 bold: how close a hunter may come before it runs */
  bold: number;
  /** 0 homebody .. 1 wanderer: how far it ranges from home */
  curious: number;
  /** herds, flocks and families keep together */
  gregarious: boolean;
  thirst: number;
  /** 1 rested .. 0 spent */
  energy: number;
  fear: number;
  /** grows alone, eases near its own kind */
  lonely: number;
  /** the middle of its territory and how far it ranges from it */
  home: number;
  range: number;
}

const minds = new WeakMap<Resident, Mind>();
const HERD = /deer|boar|hare|sheep|goat|vole|starling|swallow|goose|duck|mallard|swan|sparrow/i;

function hash(text: string, n: number) {
  let h = 2166136261 ^ n;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function mindOf(a: Resident): Mind {
  const hit = minds.get(a);
  if (hit) return hit;
  const h = hash(a.species.id, a.slot * 31 + 7), unit = (k: number) => ((h >>> k) & 255) / 255;
  const hunter = !!a.species.hunter;
  const mind: Mind = {
    bold: Math.min(1, .18 + unit(0) * .6 + (hunter ? .3 : 0)),
    curious: unit(8),
    gregarious: HERD.test(a.species.name) && unit(16) > .12,
    thirst: unit(24) * .4,
    energy: .6 + unit(4) * .4,
    fear: 0,
    lonely: 0,
    home: Math.max(30, Math.min(226, a.path[0]?.x ?? a.x)),
    range: 48 + unit(12) * 90 + (hunter ? 40 : 0),
  };
  minds.set(a, mind);
  return mind;
}

/** Move the needs on by dt seconds. `others` are the animals sharing the chunk. */
export function tickNeeds(m: Mind, a: Resident, others: Resident[], dt: number, thirstRate = 1) {
  const asleep = a.state === 'sleep', resting = ['rest', 'groom', 'stretch', 'feed', 'perch'].includes(a.state);
  m.thirst = Math.min(1, m.thirst + dt * thirstRate * (asleep ? .002 : .011));
  m.energy = asleep
    ? Math.min(1, m.energy + dt * .06)
    : resting
    ? Math.min(1, m.energy + dt * .02)
    : Math.max(0, m.energy - dt * (['flee', 'chase'].includes(a.state) ? .05 : .009));
  if (a.state === 'feed') m.thirst = Math.max(0, m.thirst - dt * .3);
  m.fear = Math.max(0, m.fear - dt * .35);
  // Alarm spreads: an animal of the same kind close by that bolts frightens the rest.
  if (others.some((b) => b !== a && b.species === a.species && b.state === 'flee' && Math.abs(b.x - a.x) < 70)) m.fear = Math.max(m.fear, .8);
  const company = others.some((b) => b !== a && b.species === a.species && b.state !== 'sleep' && Math.abs(b.x - a.x) < 60 && Math.abs(b.y - a.y) < 30);
  m.lonely = company ? Math.max(0, m.lonely - dt * .05) : Math.min(1, m.lonely + dt * .01);
}

/** Where a roaming animal heads: round its territory, or toward its herd when it is lonely and the herd is about. */
export function wanderX(m: Mind, a: Resident, others: Resident[], r: () => number) {
  const kin = others.filter((b) => b !== a && b.species === a.species && b.state !== 'sleep' && b.y <= 0);
  if (m.gregarious && kin.length && (m.lonely > .45 || r() < .6)) {
    const lead = kin.reduce((p, q) => q.slot < p.slot ? q : p);
    const centre = (lead.x + kin.reduce((n, q) => n + q.x, 0) / kin.length) / 2;
    return Math.max(24, Math.min(232, centre + (r() - .5) * 44));
  }
  return Math.max(24, Math.min(232, m.home + (r() * 2 - 1) * m.range));
}

/** Animals that have moved out of the chunk for good (an abandoned burrow's old owner): never stepped, never drawn, but still in the list so saved per-animal numbers keep their places. */
export const departed = new WeakSet<Resident>();
