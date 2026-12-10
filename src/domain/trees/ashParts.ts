/**
 * The European ash's modular parts (public/assets/trees/ash: pack T06 at its native size). Joints, in the part's own pixels (top-left origin), were
 * marked by hand on 7x grids; nudge a number to move one. Bare branches from the pack, its leaf plumes on the branch ends, shoots as twigs. No collar
 * in the pack: the first odd trunk piece stands in.
 */
import type { Species, WoodPart } from './generate';

type P = readonly [number, number];
const wood = (file: string, w: number, h: number, base: P, sockets: WoodPart['sockets'] = {}): WoodPart => ({ file: `wood/${file}.png`, w, h, base, sockets });
const foliage = (name: string, w: number, h: number) => ({ file: `foliage/${name}.png`, w, h });

const ODD = wood('trunk_middle_odd', 15, 56, [7, 55], { trunk: [[7, 2]], fork: [[7, 2]], low: [[2, 16], [12, 24], [2, 34], [12, 42]] });
const EVEN = wood('trunk_middle_even', 15, 56, [7, 55], { trunk: [[7, 2]], fork: [[7, 2]], low: [[2, 14], [12, 22], [2, 32], [12, 40]] });

export const ASH: Species = {
  id: 'ash',
  dir: '/assets/trees/ash',
  canvas: [224, 300],
  ground: [112, 298],
  // an upright oval, clear of the ground on a straight trunk
  crown: { above: 80, below: 110, half: 66, widest: 0.5, clear: 55 },
  leader: { height: 60, top: 0.18 },
  leafGap: 14,
  droop: -10,
  roots: wood('roots_base', 44, 33, [21, 31], { trunk: [[21, 3]] }),
  collar: ODD,
  middle: [EVEN, ODD],
  lengths: [0, 1],
  shoot: wood('branch_secondary_02_bare', 26, 30, [2, 28], { tip: [[24, 1]] }),
  foot: [0],
  fork: wood('trunk_top_crown_connector', 25, 55, [11, 54], {
    limb: [[2, 2], [23, 2], [5, 8], [19, 8]],
    leader: [[8, 8], [16, 8]],
    low: [[7, 35], [16, 30]],
    crown: [[3, 2], [22, 2], [8, 9], [16, 9], [2, 4], [24, 1]],
  }),
  primary: [
    { ...wood('branch_main_01_bare', 32, 57, [1, 55], { mid: [[10, 40], [14, 28]], tip: [[29, 1], [17, 4], [29, 21]] }), dir: 1 },
    { ...wood('branch_main_02_bare', 44, 59, [2, 57], { mid: [[12, 42], [20, 28]], tip: [[34, 2], [42, 5], [40, 17], [33, 34]] }), dir: 1 },
    { ...wood('branch_main_03_bare', 49, 60, [2, 58], { mid: [[8, 42], [22, 35]], tip: [[45, 2], [47, 17], [40, 32]] }), dir: 1 },
    { ...wood('branch_main_04_bare', 50, 58, [2, 55], { mid: [[14, 48], [26, 42]], tip: [[46, 2], [48, 12], [48, 34]] }), dir: 1 },
  ],
  secondary: [
    { ...wood('branch_secondary_01_bare', 23, 26, [1, 24], { tip: [[20, 1], [14, 3]] }), dir: 1 },
    { ...wood('branch_secondary_02_bare', 26, 30, [2, 28], { tip: [[24, 1], [19, 9]] }), dir: 1 },
    { ...wood('branch_secondary_03_bare', 24, 26, [1, 24], { tip: [[22, 1], [20, 8]] }), dir: 1 },
    { ...wood('branch_secondary_04_bare', 24, 29, [2, 27], { tip: [[20, 1], [22, 12]] }), dir: 1 },
    { ...wood('branch_secondary_05_bare', 17, 28, [1, 26], { tip: [[16, 2], [15, 12]] }), dir: 1 },
  ],
  twig: [
    { ...wood('twig_shoot_01', 27, 34, [2, 33], { tip: [[22, 2]] }), dir: 1 },
    { ...wood('twig_shoot_02', 24, 36, [9, 35], { tip: [[13, 2]] }), dir: 1 },
    { ...wood('twig_shoot_03', 23, 39, [8, 38], { tip: [[13, 2]] }), dir: 1 },
    { ...wood('twig_shoot_04', 25, 43, [1, 42], { tip: [[16, 2]] }), dir: 1 },
  ],
  foliage: {
    small: [foliage('foliage_small_01', 19, 25), foliage('foliage_small_02', 21, 26), foliage('foliage_small_03', 21, 29), foliage('foliage_medium_01', 23, 31)],
    medium: [foliage('foliage_medium_01', 23, 31), foliage('foliage_medium_02', 22, 31), foliage('foliage_medium_03', 24, 31), foliage('foliage_medium_04', 19, 31)],
    large: [foliage('foliage_large_01', 34, 38), foliage('foliage_large_02', 31, 45), foliage('foliage_large_03', 28, 43), foliage('foliage_large_04', 28, 48)],
  },
};
