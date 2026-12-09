/**
 * The silver birch's modular parts (public/assets/trees/birch, T02 from the sprite pack at its native size): where each joins its parent and where others
 * join it, in the part's own pixels (top-left origin). Joints were marked by hand on 8x grids of the sprites; nudge a number to move one.
 * The pack has no collar: the roots are followed by trunk lengths (odd, even, odd...), and the first odd one stands in as the collar.
 */
import type { Species, WoodPart } from './generate';

type P = readonly [number, number];
const wood = (file: string, w: number, h: number, base: P, sockets: WoodPart['sockets'] = {}): WoodPart => ({ file: `wood/${file}.png`, w, h, base, sockets });

const ODD = wood('trunk_middle_odd', 18, 44, [9, 43], { trunk: [[9, 2]], fork: [[9, 2]], low: [[4, 12], [13, 18], [4, 28], [13, 34]] });
const EVEN = wood('trunk_middle_even', 18, 49, [9, 48], { trunk: [[9, 2]], fork: [[9, 2]], low: [[4, 14], [13, 22], [4, 32], [13, 40]] });

export const BIRCH: Species = {
  id: 'birch',
  dir: '/assets/trees/birch',
  canvas: [224, 300],
  ground: [112, 298],
  // a slender oval: the leaves hang from the fork down along the trunk, and the trunk stays bare near the ground
  crown: { above: 40, below: 150, half: 46, widest: 0.5, clear: 40 },
  roots: wood('roots_base', 54, 38, [26, 37], { trunk: [[26, 2]] }),
  collar: ODD,
  middle: [EVEN, ODD],
  lengths: [1, 2],
  shoot: wood('branch_secondary_02', 39, 28, [3, 26], { tip: [[17, 1]] }),
  // the pack's pieces overlap by a few rows already: the fork's foot is cut straight
  foot: [0],
  droop: 14,
  curtain: { chance: 0.35, depth: 3, long: 3 },
  fork: wood('trunk_top_crown_connector', 40, 35, [18, 34], {
    limb: [[9, 24], [27, 26], [9, 16], [27, 17]],
    leader: [[6, 3], [34, 3]],
    low: [[9, 29], [27, 30]],
    crown: [[5, 2], [34, 2], [12, 10], [27, 10], [2, 4], [38, 3]],
  }),
  primary: [
    { ...wood('branch_main_01', 86, 81, [4, 78], { mid: [[32, 36], [22, 52]], tip: [[73, 1], [82, 8], [84, 34], [47, 10], [31, 24], [66, 52]] }), dir: 1 },
    { ...wood('branch_main_02', 58, 83, [4, 80], { mid: [[28, 38], [18, 58]], tip: [[47, 1], [27, 6], [7, 16], [55, 12], [56, 33], [42, 40]] }), dir: 1 },
    { ...wood('branch_main_03', 105, 63, [3, 60], { mid: [[25, 42], [42, 38]], tip: [[68, 1], [82, 9], [102, 28], [76, 50], [47, 12]] }), dir: 1 },
    { ...wood('branch_main_04', 60, 87, [4, 83], { mid: [[33, 50], [16, 68]], tip: [[44, 1], [43, 10], [5, 15], [22, 5], [48, 28], [58, 62]] }), dir: 1 },
  ],
  secondary: [
    { ...wood('branch_secondary_01', 44, 36, [3, 33], { tip: [[32, 1], [18, 9], [43, 8]] }), dir: 1 },
    { ...wood('branch_secondary_02', 39, 28, [3, 26], { tip: [[17, 1], [28, 4], [38, 11]] }), dir: 1 },
    { ...wood('branch_secondary_03', 54, 35, [3, 33], { tip: [[37, 1], [24, 8], [53, 9]] }), dir: 1 },
    { ...wood('branch_secondary_04', 46, 34, [2, 32], { tip: [[16, 1], [30, 9], [44, 13]] }), dir: 1 },
    { ...wood('branch_secondary_05', 48, 32, [2, 30], { tip: [[24, 3], [41, 6], [47, 12]] }), dir: 1 },
  ],
  // the hanging leafy sprigs stand in for twigs: their stem is at the top
  twig: [
    { ...wood('leafy_sprig_01', 26, 61, [23, 1], { tip: [[10, 58]] }), dir: 1 },
    { ...wood('leafy_sprig_02', 20, 61, [13, 1], { tip: [[10, 58]] }), dir: 1 },
    { ...wood('leafy_sprig_03', 18, 61, [14, 1], { tip: [[9, 58]] }), dir: 1 },
    { ...wood('leafy_sprig_04', 15, 54, [8, 1], { tip: [[7, 50]] }), dir: 1 },
    { ...wood('leafy_sprig_05', 11, 36, [5, 1], { tip: [[5, 33]] }), dir: 1 },
    { ...wood('leafy_sprig_06', 15, 33, [7, 1], { tip: [[7, 30]] }), dir: 1 },
  ],
  foliage: {
    small: [[30, 24], [32, 26], [36, 31]].map(([w, h], i) => ({ file: `foliage/foliage_small_0${i + 1}.png`, w, h })),
    medium: [[66, 41], [75, 48], [72, 46], [75, 41]].map(([w, h], i) => ({ file: `foliage/foliage_medium_0${i + 1}.png`, w, h })),
    large: [[123, 79], [104, 78], [127, 79], [134, 82]].map(([w, h], i) => ({ file: `foliage/foliage_large_0${i + 1}.png`, w, h })),
  },
};
