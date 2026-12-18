/** The closed ecosystem (domain/foodweb) in the pen: `?pen=eco`. The world runs on the page's clock; each ground-animal slot of the scene (a hare, the fox, a frog) binds to a living animal of its kind and is drawn where it is. A slot with no animal is empty (hidden); when its animal dies or is eaten it takes the next unbound one of the kind (a newborn, a newcomer made from the detritus). Birds still wander by the old rules and are not yet in the sim's picture. */
import type { Agent } from '../domain/foodweb/machine';
import { FLIGHT_CYCLE, FRAME } from '../domain/birds';
import { type Kind } from '../domain/foodweb/species';
import { World, type Stats } from '../domain/foodweb/world';

/** the sim's room, in its own units; a slot maps it onto its canvas */
export const ECO_WIDTH = 1200;
/** the pond in the room: frogs keep to it and a leash around it */
export const ECO_POND: [number, number] = [500, 620];

export interface PenEcology {
  world: World;
  /** advances to `secs` (the scene's clock) on a night 0..1; nothing while `still` */
  update(secs: number, night: number, still: boolean): void;
  /** the animal slot `slot` shows, if any */
  bind(slot: number, kind: Kind): Agent | undefined;
  stats(): Stats;
  /** one line for the readout */
  text(): string;
}

export function createPenEcology(seed = (Math.random() * 2 ** 32) >>> 0, art?: Partial<Record<Kind, string[]>>): PenEcology {
  const world = new World({ width: ECO_WIDTH, patches: 6, seed, art, start: { hare: 4, fox: 1, frog: 3, bird: 6 } });
  const bound = new Map<number, number>();   // slot -> agent id
  let last: number | undefined;
  return {
    world,
    update(secs, night, still) {
      const dt = last === undefined ? 0 : Math.min(1, Math.max(0, secs - last));
      last = secs;
      world.step(still ? 0 : dt, { night, pond: ECO_POND });
    },
    bind(slot, kind) {
      const cur = bound.get(slot) !== undefined ? world.byId(bound.get(slot)!) : undefined;
      if (cur && cur.alive && cur.kind === kind) return cur;
      const taken = new Set(bound.values());
      const next = world.agents.find(a => a.alive && a.kind === kind && !taken.has(a.id));
      if (next) bound.set(slot, next.id); else bound.delete(slot);
      return next;
    },
    stats: () => world.stats(),
    text() {
      const s = world.stats();
      return `hare ${s.counts.hare} fox ${s.counts.fox} frog ${s.counts.frog} bird ${s.counts.bird} | plants ${s.plants | 0} insects ${s.insects | 0} detritus ${s.detritus | 0} | born ${s.births} died ${s.deaths} eaten ${s.kills} rescued ${s.rescues}`;
    },
  };
}

/** a sim bird as the pose the bird's strip draws (penBirds.ts): its x in the canvas's pixels, a hop while it walks, the wing cycle in flight */
export function birdPose(a: Agent, secs: number, cvWidth: number): { x: number; h: number; dir: 1 | -1; pose: 'idle' | 'eat' | 'fly'; frame: number } {
  const x = 14 + (a.x / ECO_WIDTH) * (cvWidth - 28);
  if (a.pose === 'fly') return { x, h: a.h, dir: a.dir, pose: 'fly', frame: FLIGHT_CYCLE[Math.floor(secs * 10) % 4] };
  if (a.pose === 'eat') return { x, h: 0, dir: a.dir, pose: 'eat', frame: Math.floor(secs * 3) % 2 ? FRAME.idle : FRAME.eat };
  const moving = a.pose === 'walk' || a.pose === 'run';
  return { x, h: moving ? Math.abs(Math.sin(secs * 12)) * 2 : 0, dir: a.dir, pose: 'idle', frame: FRAME.idle };
}
