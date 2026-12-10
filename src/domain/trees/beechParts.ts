/**
 * The European beech's modular parts (public/assets/trees/beech: pack T07 at its native size). Joints, in the part's own pixels (top-left origin),
 * were marked by hand on 7x grids; nudge a number to move one. Bare branches from the pack, its leaf plumes on the branch ends, shoots as twigs. No
 * collar in the pack: the first odd trunk piece stands in.
 */
import type { Species, WoodPart } from './generate';

type P = readonly [number, number];
const wood = (file: string, w: number, h: number, base: P, sockets: WoodPart['sockets'] = {}): WoodPart => ({ file: `wood/${file}.png`, w, h, base, sockets });
const foliage = (name: string, w: number, h: number) => ({ file: `foliage/${name}.png`, w, h });

const ODD = wood('trunk_middle_odd', 15, 56, [7, 55], { trunk: [[7, 2]], fork: [[7, 2]], low: [[2, 16], [12, 24], [2, 34], [12, 42]] });
const EVEN = wood('trunk_middle_even', 15, 56, [7, 55], { trunk: [[7, 2]], fork: [[7, 2]], low: [[2, 14], [12, 22], [2, 32], [12, 40]] });

export const BEECH: Species = {
  id: 'beech',
  dir: '/assets/trees/beech',
  canvas: [224, 300],
  ground: [112, 298],
  // a broad dome of dense leaves over a smooth grey trunk
  crown: { above: 66, below: 115, half: 76, widest: 0.45, clear: 55 },
  leader: { height: 72, top: 0.18 },
  leafGap: 13,
  droop: -10,
  roots: wood('roots_base', 47, 34, [21, 32], { trunk: [[21, 3]] }),
  collar: ODD,
  middle: [EVEN, ODD],
  lengths: [0, 1],
  shoot: wood('branch_secondary_02_bare', 34, 31, [2, 29], { tip: [[31, 3]] }),
  foot: [0],
  fork: wood('trunk_top_crown_connector', 27, 52, [14, 51], {
    limb: [[2, 3], [24, 3], [5, 9], [21, 9]],
    leader: [[9, 10], [18, 10]],
    low: [[8, 33], [19, 30]],
    crown: [[3, 2], [24, 2], [9, 9], [18, 9], [1, 2], [26, 1]],
  }),
  primary: [
    { ...wood('branch_main_01_bare', 33, 59, [2, 57], { mid: [[8, 46], [14, 30]], tip: [[26, 1], [17, 5], [29, 24]] }), dir: 1 },
    { ...wood('branch_main_02_bare', 46, 58, [2, 56], { mid: [[10, 44], [24, 28]], tip: [[38, 2], [44, 9], [41, 26]] }), dir: 1 },
    { ...wood('branch_main_03_bare', 54, 65, [2, 63], { mid: [[14, 50], [32, 40]], tip: [[50, 1], [53, 19], [47, 41], [30, 31]] }), dir: 1 },
    { ...wood('branch_main_04_bare', 53, 59, [2, 55], { mid: [[14, 50], [34, 42]], tip: [[47, 2], [51, 14], [48, 31]] }), dir: 1 },
  ],
  secondary: [
    { ...wood('branch_secondary_01_bare', 29, 28, [1, 26], { tip: [[26, 1], [16, 6]] }), dir: 1 },
    { ...wood('branch_secondary_02_bare', 34, 31, [2, 29], { tip: [[31, 3], [28, 11]] }), dir: 1 },
    { ...wood('branch_secondary_03_bare', 30, 29, [2, 27], { tip: [[26, 1], [23, 11]] }), dir: 1 },
    { ...wood('branch_secondary_04_bare', 26, 30, [3, 28], { tip: [[22, 1], [22, 10]] }), dir: 1 },
    { ...wood('branch_secondary_05_bare', 19, 31, [3, 29], { tip: [[14, 1], [12, 10]] }), dir: 1 },
  ],
  twig: [
    { ...wood('twig_shoot_01', 28, 39, [3, 37], { tip: [[24, 1]] }), dir: 1 },
    { ...wood('twig_shoot_02', 29, 39, [10, 38], { tip: [[14, 2]] }), dir: 1 },
    { ...wood('twig_shoot_03', 27, 42, [4, 41], { tip: [[22, 2]] }), dir: 1 },
    { ...wood('twig_shoot_04', 27, 43, [2, 42], { tip: [[24, 2]] }), dir: 1 },
  ],
  foliage: {
    small: [foliage('foliage_small_01', 22, 25), foliage('foliage_small_02', 22, 26), foliage('foliage_small_03', 23, 26), foliage('foliage_medium_01', 23, 27)],
    medium: [foliage('foliage_medium_01', 23, 27), foliage('foliage_medium_02', 22, 30), foliage('foliage_medium_03', 23, 31), foliage('foliage_medium_04', 22, 31)],
    large: [foliage('foliage_large_01', 33, 39), foliage('foliage_large_02', 32, 44), foliage('foliage_large_03', 29, 42), foliage('foliage_large_04', 31, 44)],
  },
};
