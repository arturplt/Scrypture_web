/**
 * The forms a tree can take beyond the upright one the parts make by themselves: leaning, bent, forked, pollarded... Pure. A form is a plan for the
 * generator: one or more stems, each with how its trunk pieces step sideways (whole pixels; the pieces are never rotated) and how its crown outline
 * is reshaped. The plan draws from its own random stream, so a seed's upright tree is the same whatever forms exist.
 */
import type { SpeciesName } from './design';

export const FORM_NAMES = ['upright', 'leaning', 'sbend', 'windswept', 'forked', 'multi', 'pollard', 'broken', 'spreading', 'stunted'] as const;
export type FormName = (typeof FORM_NAMES)[number];

/** How a species takes a form, after the reference photographs: most are suitable; the rest are rare or do not happen. */
const AVOID: Partial<Record<SpeciesName, readonly FormName[]>> = {
  pine: ['pollard'], spruce: ['pollard', 'spreading', 'multi'], poplar: ['spreading'],
};
const RARE: Partial<Record<SpeciesName, readonly FormName[]>> = {
  birch: ['pollard'], poplar: ['sbend', 'multi', 'windswept', 'pollard', 'stunted'], ash: [],
};
export const formsOf = (species: SpeciesName): FormName[] => FORM_NAMES.filter(f => !AVOID[species]?.includes(f));
export const isRare = (species: SpeciesName, form: FormName) => !!RARE[species]?.includes(form);

/** One stem of a tree: where its foot stands, how it bends and how its crown is cut. */
export interface Stem {
  /** pixels from the middle of the roots */ dx: number;
  /** the sideways step of each joint from the roots up to the crown (`n` joints), in pixels */ steps(n: number): number[];
  /** how much of the crown's half width stays on each side, and of its height above and below the fork (1: as the species has it) */ left: number; right: number; above: number; below: number;
  /** how many of the fewer trunk lengths and branches it has (1: all) */ lengths: number; share: number;
  /** how many of the aims that fill the middle of the crown are used (4: all; fewer leaves the top bare or broken) */ top: number;
}
const stem = (s: Partial<Stem> = {}): Stem => ({ dx: 0, steps: () => [], left: 1, right: 1, above: 1, below: 1, lengths: 0, share: 1, top: 4, ...s });

/** A form's stems for a seed. `r`: its own random numbers. */
export function formStems(form: FormName, r: () => number): Stem[] {
  const side = r() < 0.5 ? -1 : 1, amp = 0.8 + 0.5 * r();
  const lean = (px: number) => (n: number) => Array.from({ length: n }, () => Math.round(side * px * amp));
  switch (form) {
    case 'leaning': return [stem({ steps: lean(3.2), left: side > 0 ? 0.8 : 1, right: side > 0 ? 1 : 0.8 })];
    case 'sbend': return [stem({ steps: n => Array.from({ length: n }, (_, j) => Math.round(side * amp * (j % 2 ? -7 : 5))) })];
    case 'windswept': return [stem({ steps: lean(1.6), left: side > 0 ? 0.55 : 1, right: side > 0 ? 1 : 0.55, above: 0.85 })];
    case 'forked': return [-1, 1].map(k => stem({ dx: k * 8, steps: n => Array.from({ length: n }, (_, j) => (j === n - 1 ? k * 3 : k)), left: k < 0 ? 0.7 : 0.45, right: k < 0 ? 0.45 : 0.7, lengths: k < 0 ? 0 : 1, share: 0.62, top: 3 }));
    case 'multi': return [-1, 0, 1].map(k => stem({ dx: k * 15, steps: n => Array.from({ length: n }, (_, j) => (j === n - 1 ? k * 3 : 0)), left: 0.4, right: 0.4, above: k ? 0.8 : 1, lengths: k ? 1 : 0, share: 0.46, top: 2 }));
    case 'pollard': return [stem({ above: 0.5, left: 0.88, right: 0.88, top: 2 })];
    case 'broken': return [stem({ above: 0.75, left: side > 0 ? 1 : 0.7, right: side > 0 ? 0.7 : 1, top: 1 })];
    case 'spreading': return [stem({ above: 0.62, below: 1.15, left: 1.14, right: 1.14 })];
    case 'stunted': return [stem({ above: 0.55, below: 0.8, left: 0.8, right: 0.8, lengths: 1 })];
    default: return [stem()];
  }
}
