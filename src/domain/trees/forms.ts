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
  /** how far to the side (pixels) the trunk is a third, two thirds and all the way up to the crown: the control points of a smooth curve, like a pen tool's */ curve: readonly [number, number, number];
  /** how much of the crown's half width stays on each side, and of its height above and below the fork (1: as the species has it) */ left: number; right: number; above: number; below: number;
  /** how many of the fewer trunk lengths and branches it has (1: all) */ lengths: number; share: number;
  /** how many of the aims that fill the middle of the crown are used (4: all; fewer leaves the top bare or broken) */ top: number;
  /** how big it is among the others (1: as the species has it): the height and thickness of a young stem */ size: number;
  /** how long the tapering trunk top is, if the species has one (1: as it has it), and whether it ends bluntly, where it broke */ leader: number; blunt?: boolean;
  /** drawn in front of the other stems */ front?: boolean;
}
const stem = (s: Partial<Stem> = {}): Stem => ({ dx: 0, curve: [0, 0, 0], left: 1, right: 1, above: 1, below: 1, lengths: 0, share: 1, top: 4, size: 1, leader: 1, ...s });

/** A form's stems for a seed. `r`: its own random numbers. */
export function formStems(form: FormName, r: () => number): Stem[] {
  const side = r() < 0.5 ? -1 : 1, amp = 0.8 + 0.5 * r();
  const lean = (px: number): [number, number, number] => [0.1 * side * px * amp, 0.55 * side * px * amp, side * px * amp];
  switch (form) {
    case 'leaning': return [stem({ curve: lean(16), left: side > 0 ? 0.8 : 1, right: side > 0 ? 1 : 0.8 })];
    case 'sbend': return [stem({ curve: [side * 17 * amp, -side * 17 * amp, side * 4 * amp] })];
    case 'windswept': return [stem({ curve: lean(8), left: side > 0 ? 0.55 : 1, right: side > 0 ? 1 : 0.55, above: 0.85 })];
    // (every stem of a forked or many-stemmed tree differs: its height, thickness, lean, crown and where it stands)
    case 'forked': { const tall = r() < 0.5 ? 0 : 1; return [-1, 1].map((k, n) => { const v = () => 0.75 + 0.5 * r(); return stem({ dx: k * Math.round(8 + 4 * r()), curve: [0, k * 5 * v(), k * 11 * v()], left: k < 0 ? 0.7 : 0.45, right: k < 0 ? 0.45 : 0.7, above: 0.85 + 0.25 * r(), lengths: n === tall ? 0 : 1 + (r() < 0.4 ? 1 : 0), share: 0.62, top: 3, size: n === tall ? 1 : 0.75 + 0.1 * r() }); }); }
    // (the middle stem stands in front of the other two)
    case 'multi': { const tall = r() < 0.5 ? 0 : 2; return [-1, 0, 1].map((k, n) => { const v = () => 0.7 + 0.6 * r(); return stem({ dx: k * Math.round(15 + 5 * r()), curve: [0, k * 4 * v(), k * 10 * v()], left: 0.4, right: 0.4, above: k ? 0.65 + 0.3 * r() : 1, lengths: k ? 1 + (n === tall ? 0 : 1) * (r() < 0.5 ? 1 : 0) : 0, share: 0.46, top: 2, size: k ? 0.7 + 0.3 * r() : 1, front: !k }); }); }
    case 'pollard': return [stem({ above: 0.5, left: 0.88, right: 0.88, top: 2, leader: 0.6 })];
    case 'broken': return [stem({ above: 0.75, left: side > 0 ? 1 : 0.7, right: side > 0 ? 0.7 : 1, top: 1, leader: 0.45, blunt: true })];
    case 'spreading': return [stem({ above: 0.62, below: 1.15, left: 1.14, right: 1.14 })];
    case 'stunted': return [stem({ above: 0.55, below: 0.8, left: 0.8, right: 0.8, lengths: 1, leader: 0.55 })];
    default: return [stem()];
  }
}
