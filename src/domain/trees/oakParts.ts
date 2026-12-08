/**
 * The oak's modular parts (public/assets/trees/oak: the taller pack, halved): where each joins its parent and where others join it, in the part's own pixels (top-left
 * origin). The source pack has no joints, so these were marked by hand on the sprites; nudge a number here to move a joint.
 */
import type { Species, WoodPart } from './generate';

type P = readonly [number, number];
const wood = (file: string, w: number, h: number, base: P, sockets: WoodPart['sockets'] = {}): WoodPart => ({ file: `wood/${file}.png`, w, h, base, sockets });

export const OAK: Species = {
  id: 'oak',
  dir: '/assets/trees/oak',
  canvas: [224, 300],
  ground: [112, 298],
  crown: { above: 142, below: 44, half: 92, widest: 0.42, clear: 22 },
  // the trunk is a stack: roots, a flared collar, then trunk lengths (odd, even in turn), then the crown connector
  roots: wood('roots_base', 79, 22, [38, 21], { trunk: [[38, 10]] }),
  collar: wood('trunk_collar', 35, 25, [17, 24], { trunk: [[17, 4]], fork: [[17, 10]], low: [[12, 7], [22, 8], [12, 14], [22, 15]] }),
  middle: [
    wood('trunk_middle_odd', 27, 45, [13, 44], { trunk: [[13, 4]], fork: [[13, 10]], low: [[10, 16], [17, 22], [10, 30], [17, 36]] }),
    wood('trunk_middle_even', 26, 45, [12, 44], { trunk: [[12, 4]], fork: [[12, 10]], low: [[9, 16], [16, 22], [9, 30], [16, 36]] }),
  ],
  lengths: [0, 0],
  fork: wood('trunk_top_crown_connector', 59, 39, [27, 38], {
    // limbs: pairs of left and right, low first; crown: the thinner arms on top
    limb: [[14, 19], [43, 20], [19, 15], [40, 16]],
    leader: [[27, 8], [34, 8]],
    low: [[20, 29], [36, 30]],   // (boughs that leave the bole under the fork)
    crown: [[10, 7], [28, 5], [36, 4], [48, 7], [4, 13], [53, 13]],
  }),
  // every branch is listed with the way it grows (1 right, -1 left): it is mirrored to be used on the other side
  primary: [
    { ...wood('branch_main_01', 75, 44, [13, 41], { mid: [[34, 22], [16, 22]], tip: [[2, 12], [22, 3], [31, 3], [56, 2], [72, 5], [71, 27]] }), dir: 1 },
    { ...wood('branch_main_02', 72, 44, [6, 41], { mid: [[30, 28], [16, 21]], tip: [[12, 7], [27, 2], [49, 4], [56, 4], [70, 8], [69, 21]] }), dir: 1 },
    { ...wood('branch_main_03', 74, 36, [20, 33], { mid: [[28, 24], [42, 18]], tip: [[37, 9], [56, 3], [64, 3], [72, 7], [66, 32]] }), dir: 1 },
    { ...wood('branch_main_04', 67, 35, [62, 32], { mid: [[38, 20], [26, 15]], tip: [[3, 16], [5, 8], [22, 3], [29, 2], [48, 4], [55, 4]] }), dir: -1 },
  ],
  secondary: [
    { ...wood('branch_small_01', 26, 25, [2, 22], { tip: [[2, 5], [9, 3], [18, 2], [23, 3], [22, 13]] }), dir: 1 },
    { ...wood('branch_small_03', 31, 24, [3, 21], { tip: [[6, 3], [22, 2], [29, 8]] }), dir: 1 },
    { ...wood('branch_small_04', 30, 24, [14, 21], { tip: [[2, 7], [7, 3], [22, 2], [27, 3]] }), dir: 1 },
    { ...wood('branch_small_05', 33, 23, [3, 21], { tip: [[8, 5], [13, 3], [27, 5], [31, 11]] }), dir: 1 },
  ],
  twig: [
    { ...wood('twig_01', 15, 17, [2, 15], { tip: [[9, 2]] }), dir: 1 },
    { ...wood('twig_02', 15, 18, [3, 16], { tip: [[8, 3]] }), dir: 1 },
    { ...wood('twig_03', 10, 18, [3, 16], { tip: [[2, 2]] }), dir: 1 },
    { ...wood('twig_04', 13, 17, [4, 15], { tip: [[11, 2]] }), dir: 1 },
    { ...wood('twig_05', 12, 17, [3, 15], { tip: [[8, 2]] }), dir: 1 },
    { ...wood('twig_06', 11, 16, [4, 14], { tip: [[6, 2]] }), dir: 1 },
  ],
  foliage: {
    small: [[25, 19], [30, 20], [31, 19]].map(([w, h], i) => ({ file: `foliage/foliage_small_0${i + 1}.png`, w, h })),
    medium: [[68, 35], [64, 36], [67, 33], [61, 31]].map(([w, h], i) => ({ file: `foliage/foliage_medium_0${i + 1}.png`, w, h })),
    large: [[86, 59], [90, 55], [82, 48], [90, 52]].map(([w, h], i) => ({ file: `foliage/foliage_large_0${i + 1}.png`, w, h })),
  },
};
