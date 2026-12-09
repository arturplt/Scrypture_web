/**
 * The columnar poplar's modular parts (public/assets/trees/poplar: pack T05 at its native size). Joints, in the part's own pixels (top-left origin),
 * were marked by hand on 6x and 8x grids; nudge a number to move one. The branches are the pack's bare versions; the leaves are its upright plumes,
 * set on the branch ends, and the leafy twig sprites. No collar in the pack: the first odd trunk piece stands in.
 */
import type { Species, WoodPart } from './generate';

type P = readonly [number, number];
const wood = (file: string, w: number, h: number, base: P, sockets: WoodPart['sockets'] = {}): WoodPart => ({ file: `wood/${file}.png`, w, h, base, sockets });
const foliage = (name: string, w: number, h: number) => ({ file: `foliage/${name}.png`, w, h });

const ODD = wood('trunk_middle_odd', 18, 50, [9, 49], { trunk: [[9, 2]], fork: [[9, 2]], low: [[3, 16], [14, 24], [3, 32], [14, 40]] });
const EVEN = wood('trunk_middle_even', 18, 50, [9, 49], { trunk: [[9, 2]], fork: [[9, 2]], low: [[3, 14], [14, 22], [3, 30], [14, 38]] });

export const POPLAR: Species = {
  id: 'poplar',
  dir: '/assets/trees/poplar',
  canvas: [224, 300],
  ground: [112, 298],
  // a narrow column: the limbs start low on the trunk and all point up
  crown: { above: 30, below: 150, half: 34, widest: 0.45, clear: 30 },
  leafGap: 14,
  droop: -12,
  roots: wood('roots_base', 37, 42, [17, 41], { trunk: [[17, 3]] }),
  collar: ODD,
  middle: [EVEN, ODD],
  lengths: [1, 1],
  shoot: wood('branch_secondary_02_bare', 29, 42, [1, 40], { tip: [[27, 1]] }),
  foot: [0],
  fork: wood('trunk_top_crown_connector', 25, 61, [11, 60], {
    limb: [[5, 18], [21, 17], [4, 9], [17, 5]],
    leader: [[10, 4], [16, 3]],
    low: [[10, 40], [16, 36]],
    crown: [[10, 3], [17, 2], [3, 6], [22, 13], [6, 18], [16, 8]],
  }),
  primary: [
    { ...wood('branch_main_01_bare', 45, 57, [1, 55], { mid: [[12, 42], [22, 30]], tip: [[21, 1], [43, 1], [38, 9]] }), dir: 1 },
    { ...wood('branch_main_02_bare', 60, 52, [1, 49], { mid: [[20, 40], [34, 30]], tip: [[58, 1], [50, 8], [48, 25]] }), dir: 1 },
    { ...wood('branch_main_03_bare', 21, 66, [10, 65], { mid: [[10, 48], [12, 30]], tip: [[12, 1], [2, 30], [20, 28]] }), dir: 1 },
    { ...wood('branch_main_04_bare', 37, 61, [1, 59], { mid: [[10, 48], [20, 36]], tip: [[35, 1], [26, 9], [28, 38]] }), dir: 1 },
  ],
  secondary: [
    { ...wood('branch_secondary_01_bare', 21, 35, [2, 33], { tip: [[20, 1], [18, 14]] }), dir: 1 },
    { ...wood('branch_secondary_02_bare', 29, 42, [1, 40], { tip: [[27, 1], [26, 15]] }), dir: 1 },
    { ...wood('branch_secondary_03_bare', 22, 32, [1, 30], { tip: [[20, 1], [19, 14]] }), dir: 1 },
    { ...wood('branch_secondary_04_bare', 23, 43, [3, 41], { tip: [[19, 1], [11, 6]] }), dir: 1 },
    { ...wood('branch_secondary_05_bare', 28, 42, [1, 40], { tip: [[26, 1], [22, 14]] }), dir: 1 },
  ],
  twig: [
    { ...wood('twig_01_foliage', 19, 41, [10, 40], { tip: [[9, 2]] }), dir: 1 },
    { ...wood('twig_02_foliage', 19, 34, [9, 33], { tip: [[9, 2]] }), dir: 1 },
    { ...wood('twig_03_foliage', 18, 37, [9, 36], { tip: [[9, 2]] }), dir: 1 },
    { ...wood('twig_04_foliage', 22, 39, [10, 38], { tip: [[10, 2]] }), dir: 1 },
  ],
  foliage: {
    small: [foliage('foliage_small_01', 20, 28), foliage('foliage_small_02', 20, 24), foliage('foliage_small_03', 23, 33), foliage('foliage_medium_01', 27, 41)],
    medium: [foliage('foliage_medium_01', 27, 41), foliage('foliage_medium_02', 28, 45), foliage('foliage_medium_03', 29, 49)],
    large: [foliage('foliage_large_01', 38, 60), foliage('foliage_large_02', 38, 60), foliage('foliage_large_03', 43, 68), foliage('foliage_large_04', 39, 71)],
  },
};
