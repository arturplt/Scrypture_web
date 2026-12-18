/** The cast of the closed ecosystem in Bóbr's pen: one table of numbers per kind. Only animals that already have pen sprites are agents (hare, fox, frog, ground birds); plants, insects and detritus are food pools in the world's patches. Energy is the one currency: nothing is created or destroyed, it only moves between pools and animals. */

export type Kind = 'hare' | 'fox' | 'frog' | 'bird';
/** The speeds in the table are canvas px a second (the pen's own); the sim's room is this many times wider than a canvas (a slot draws the whole room on its canvas), so its animals move this much faster in room units and look right on screen. */
export const SPEED_K = 1200 / 162;
export const KINDS: readonly Kind[] = ['hare', 'fox', 'frog', 'bird'];
export type Food = 'plants' | 'insects';

/** the states of every animal's machine; not every kind visits every state ('fly' is a bird's, 'stalk' and 'chase' a hunter's) */
export type StateId = 'idle' | 'wander' | 'forage' | 'flee' | 'stalk' | 'chase' | 'rest' | 'sleep' | 'mate' | 'fly' | 'dead';
/** what the picture should show: the clip, not the state (eat -> peck, run -> run, sleep -> hidden) */
export type Pose = 'idle' | 'walk' | 'run' | 'eat' | 'fly' | 'sleep';

export interface Species {
  /** the most energy it can hold (also about its body size) */
  maxE: number;
  /** hungry below this share of maxE, full above `full` */
  hungry: number; full: number;
  /** what it eats from the patches (a predator has none) and what it hunts */
  eats: Food[]; preys: Kind[];
  /** energy taken from a pool a second while eating, and the share that becomes its own (the rest is waste) */
  bite: number; eff: number;
  /** energy burned a second at rest (walking costs more) */
  meta: number;
  /** speeds, canvas px a second (the pen's ANIMAL_SPEED for the three ground animals) */
  walk: number; run: number;
  /** it sees its food and its enemies this far; it bolts when one comes within `fleeR` */
  sight: number; fleeR: number; fearedBy: Kind[];
  /** a hunter's chance to land the kill when its burst reaches the prey */
  catchP: number;
  /** breeding: an adult with at least `breedE` energy, a litter paid from its own energy, seconds before it can again */
  adultAge: number; lifespan: number; breedE: number; birthCost: number; litter: [number, number]; cooldown: number;
  /** most animals of the kind at once, and the fewest before a newcomer is made from the detritus */
  cap: number; min: number;
  /** only by night (the fox) / how far from the pond a frog strays */
  nocturnal?: boolean; leash?: number;
}

export const SPECIES: Record<Kind, Species> = {
  hare: { maxE: 100, hungry: 0.6, full: 0.95, eats: ['plants'], preys: [], bite: 7, eff: 0.8, meta: 0.28, walk: 16, run: 40, sight: 160, fleeR: 80, fearedBy: ['fox'], catchP: 0,
    adultAge: 120, lifespan: 2400, breedE: 85, birthCost: 40, litter: [1, 2], cooldown: 150, cap: 9, min: 2 },
  fox: { maxE: 220, hungry: 0.55, full: 0.9, eats: [], preys: ['hare', 'frog'], bite: 0, eff: 0.6, meta: 0.12, walk: 14, run: 34, sight: 260, fleeR: 0, fearedBy: [], catchP: 0.25,
    adultAge: 200, lifespan: 4800, breedE: 190, birthCost: 70, litter: [1, 1], cooldown: 400, cap: 3, min: 1, nocturnal: true },
  frog: { maxE: 40, hungry: 0.6, full: 0.95, eats: ['insects'], preys: [], bite: 2.5, eff: 0.75, meta: 0.07, walk: 9, run: 28, sight: 100, fleeR: 45, fearedBy: ['fox'], catchP: 0,
    adultAge: 90, lifespan: 1800, breedE: 34, birthCost: 12, litter: [1, 3], cooldown: 120, cap: 8, min: 2, leash: 220 },
  bird: { maxE: 30, hungry: 0.6, full: 0.95, eats: ['plants', 'insects'], preys: [], bite: 1.6, eff: 0.8, meta: 0.05, walk: 14, run: 60, sight: 140, fleeR: 70, fearedBy: ['fox'], catchP: 0,
    adultAge: 80, lifespan: 2400, breedE: 26, birthCost: 9, litter: [1, 3], cooldown: 120, cap: 10, min: 3 },
};

export const isAdult = (kind: Kind, age: number) => age >= SPECIES[kind].adultAge;
