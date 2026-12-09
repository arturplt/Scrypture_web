/**
 * The dead tree's (a snag's) modular parts (public/assets/trees/dead: pack T09 at its native size). Joints, in the part's own pixels (top-left origin),
 * were marked by hand on 5-7x grids; nudge a number to move one. No leaves by design: the foliage lists are empty and the tree is all wood.
 */
import type { Species, WoodPart } from './generate';

type P = readonly [number, number];
const wood = (file: string, w: number, h: number, base: P, sockets: WoodPart['sockets'] = {}): WoodPart => ({ file: `wood/${file}.png`, w, h, base, sockets });

const ODD = wood('trunk_middle_odd', 16, 23, [8, 22], { trunk: [[8, 2]], fork: [[8, 2]], low: [[3, 8], [12, 16]] });
const EVEN = wood('trunk_middle_even', 16, 23, [8, 22], { trunk: [[8, 2]], fork: [[8, 2]], low: [[12, 8], [3, 16]] });

export const DEAD: Species = {
  id: 'dead',
  dir: '/assets/trees/dead',
  canvas: [232, 300],
  ground: [116, 298],
  // a ragged, open crown: the snag's limbs stay sparse
  sparse: 0.5,
  crown: { above: 110, below: 80, half: 58, widest: 0.6, clear: 40 },
  roots: wood('roots_base', 49, 34, [24, 33], { trunk: [[24, 2]] }),
  collar: ODD,
  middle: [EVEN, ODD],
  lengths: [1, 3],
  shoot: wood('twig_01', 24, 35, [2, 33], { tip: [[21, 1]] }),
  foot: [0],
  fork: wood('trunk_top_crown_connector', 24, 30, [12, 29], {
    limb: [[2, 11], [21, 3], [5, 14], [18, 5]],
    leader: [[3, 10], [22, 2]],
    low: [[6, 24], [18, 24]],
    crown: [[2, 10], [22, 2], [16, 3], [5, 12]],
  }),
  primary: [
    { ...wood('branch_main_01', 56, 69, [4, 62], { mid: [[18, 40], [24, 26]], tip: [[24, 1], [55, 11], [1, 26], [49, 10]] }), dir: 1 },
    { ...wood('branch_main_02', 68, 69, [3, 62], { mid: [[20, 45], [40, 35]], tip: [[55, 1], [66, 26], [40, 8], [27, 20]] }), dir: 1 },
    { ...wood('branch_main_03', 70, 74, [3, 67], { mid: [[25, 52], [45, 35]], tip: [[55, 1], [68, 30], [26, 14], [43, 52]] }), dir: 1 },
    { ...wood('branch_main_04', 55, 84, [3, 80], { mid: [[22, 66], [36, 46]], tip: [[46, 1], [54, 19], [52, 44], [24, 48]] }), dir: 1 },
  ],
  secondary: [
    { ...wood('branch_secondary_01', 37, 36, [2, 32], { tip: [[31, 1], [36, 13]] }), dir: 1 },
    { ...wood('branch_secondary_02', 38, 38, [2, 36], { tip: [[36, 1], [36, 13], [15, 2]] }), dir: 1 },
    { ...wood('branch_secondary_03', 37, 36, [2, 32], { tip: [[35, 1], [35, 13]] }), dir: 1 },
    { ...wood('branch_secondary_04', 37, 40, [4, 36], { tip: [[27, 1], [36, 6]] }), dir: 1 },
    { ...wood('branch_secondary_05', 36, 47, [3, 44], { tip: [[13, 1], [34, 17]] }), dir: 1 },
  ],
  twig: [
    { ...wood('twig_01', 24, 35, [2, 33], { tip: [[21, 1], [23, 10]] }), dir: 1 },
    { ...wood('twig_02', 26, 37, [11, 36], { tip: [[20, 1], [2, 3]] }), dir: 1 },
    { ...wood('twig_03', 27, 39, [7, 38], { tip: [[25, 1], [2, 10]] }), dir: 1 },
    { ...wood('twig_04', 24, 40, [3, 38], { tip: [[22, 1], [23, 13]] }), dir: 1 },
  ],
  foliage: { small: [], medium: [], large: [] },
};
