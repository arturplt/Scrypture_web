/** A tree as someone shaped it in Floralite, and the four that stand in Bóbr's pen until they are changed. Pure, so saved data can be checked. */

/** What may be asked of the generator beyond the seed; anything left out (or null) the seed decides. */
import type { FormName } from './forms';
import { FORM_NAMES, formsOf } from './forms';

export interface TreeShape { /** the form it takes (upright: what the parts make by themselves) */ form?: FormName; /** trunk lengths between the collar and the crown */ lengths?: number; /** limbs above the low pair */ limbs?: number | null; /** arms on top of the crown */ arms?: number | null; /** lower limbs: on the trunk under the fork */ low?: number; /** share of the leaf clumps kept, 0..1 */ leaves?: number }

export type SpeciesName = 'oak' | 'birch' | 'pine' | 'poplar' | 'ash' | 'beech' | 'spruce' | 'willow' | 'dead';
export const SPECIES_NAMES: readonly SpeciesName[] = ['oak', 'birch', 'pine', 'poplar', 'ash', 'beech', 'spruce', 'willow', 'dead'];

export interface TreeDesign extends Required<TreeShape> { /** which species (older saves have none: an oak) */ species: SpeciesName; seed: number; /** how big it stands in the pen, 1: as its spot has it */ size: number; /** which version of the generator the tree was made with: a save keeps the number it was made with (none: 0), so a later change to how trees grow can leave the old ones as they were */ gen: number }

/** The generator's version now. Raise it with any change that makes the same design grow a different tree, and branch on a design's `gen` for the old way. */
export const GEN = 1;

export const SHAPE_LIMITS = { lengths: [0, 3], limbs: [0, 2], arms: [2, 6], low: [0, 8], leaves: [0, 1], size: [0.7, 1.2], seed: [0, 999999] } as const;

/** The most trunk lengths a species takes: the tall ones (a poplar's plumes reach 130 px above its fork) would push their limbs off the top of the canvas. */
export const maxLengths = (species: SpeciesName) => (species === 'oak' || species === 'dead' ? SHAPE_LIMITS.lengths[1] : species === 'poplar' || species === 'ash' || species === 'beech' ? 1 : 2);

/** A new tree of a species with the shape that suits it: a birch is tall, so its trunk is long and bare limbs hang along it. */
export const defaultDesign = (species: SpeciesName, seed: number): TreeDesign =>
  ({ species, form: species === 'dead' ? 'broken' : 'upright', seed, lengths: species === 'oak' || species === 'willow' ? 0 : species === 'dead' ? 2 : species === 'spruce' ? 2 : species === 'poplar' || species === 'ash' || species === 'beech' ? 1 : 2, limbs: species === 'spruce' ? 0 : null, arms: species === 'spruce' ? 2 : null, low: species === 'birch' || species === 'poplar' || species === 'ash' || species === 'beech' ? 6 : species === 'pine' ? 4 : species === 'spruce' ? 6 : 2, leaves: species === 'birch' ? 0.4 : species === 'willow' ? 0.5 : 1, size: 1, gen: GEN });
export const DEFAULT_TREES: readonly TreeDesign[] = [defaultDesign('oak', 6), defaultDesign('birch', 3), defaultDesign('pine', 2), defaultDesign('poplar', 5)];

const num = (v: unknown, [lo, hi]: readonly [number, number], d: number, step = 1) =>
  (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v / step) * step)) : d);

export function sanitizeDesign(raw: unknown, d: TreeDesign): TreeDesign {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const free = (v: unknown, lim: readonly [number, number]) => (typeof v === 'number' && Number.isFinite(v) ? num(v, lim, 0) : null);
  const species = SPECIES_NAMES.find(n => n === o.species) ?? (raw && typeof raw === 'object' ? 'oak' : d.species);   // (a saved tree from before there were species is an oak)
  // (a species that is not the spot's own starts from its own defaults, not the spot's: a birch asked for with no lengths is not given an oak's)
  if (species !== d.species) d = { ...defaultDesign(species, d.seed), size: d.size };
  return {
    species,
    form: FORM_NAMES.find(f => f === o.form && formsOf(species).includes(f)) ?? 'upright',   // (older saves are upright; a form the species does not take, like a spruce's pollard, is too)
    seed: num(o.seed, SHAPE_LIMITS.seed, d.seed),
    lengths: Math.min(maxLengths(species), num(o.lengths, SHAPE_LIMITS.lengths, d.lengths)),
    limbs: free(o.limbs, SHAPE_LIMITS.limbs),
    arms: free(o.arms, SHAPE_LIMITS.arms),
    low: num(o.low, SHAPE_LIMITS.low, d.low),
    leaves: num(o.leaves, SHAPE_LIMITS.leaves, d.leaves, 0.05),
    size: num(o.size, SHAPE_LIMITS.size, d.size, 0.05),
    gen: num(o.gen, [0, GEN], raw && typeof raw === 'object' ? 0 : d.gen),   // (a save from before versions is 0; one from a newer app is held to the newest this one knows)
  };
}

/** Always one design for each spot. */
export const sanitizeTrees = (raw: unknown): TreeDesign[] => DEFAULT_TREES.map((d, i) => sanitizeDesign(Array.isArray(raw) ? raw[i] : undefined, d));
