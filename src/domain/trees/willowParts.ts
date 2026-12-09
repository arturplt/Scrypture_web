/**
 * The weeping willow's modular parts (public/assets/trees/willow: pack T03 with leaves, at its native size). Joints, in the part's own pixels
 * (top-left origin), were marked by hand on 5-6x grids; nudge a number to move one. The pack's branches are already leafy, so they are the crown; its
 * long foliage strands and sprigs are the twigs and hang in curtains from the branch ends, the small clusters sit on the ends.
 */
import type { Species, WoodPart } from './generate';

type P = readonly [number, number];
const wood = (file: string, w: number, h: number, base: P, sockets: WoodPart['sockets'] = {}): WoodPart => ({ file: `wood/${file}.png`, w, h, base, sockets });
const foliage = (name: string, w: number, h: number) => ({ file: `foliage/${name}.png`, w, h });

const ODD = wood('trunk_middle_odd', 36, 59, [22, 58], { trunk: [[22, 2]], fork: [[22, 2]], low: [[8, 20], [32, 40]] });
const EVEN = wood('trunk_middle_even', 27, 59, [13, 58], { trunk: [[13, 2]], fork: [[13, 2]], low: [[3, 22], [24, 42]] });
/** a hanging strand: its stem is at the top, its end at the bottom */
const strand = (n: number, w: number, h: number) => ({ ...wood(`foliage_strand_long_0${n}`, w, h, [Math.round(w / 2), 1], { tip: [[Math.round(w / 2), h - 3]] }), dir: 1 as const });
const sprig = (n: number, w: number, h: number) => ({ ...wood(`foliage_sprig_0${n}`, w, h, [Math.round(w / 2), 1], { tip: [[Math.round(w / 2), h - 3]] }), dir: 1 as const });

export const WILLOW: Species = {
  id: 'willow',
  dir: '/assets/trees/willow',
  canvas: [232, 300],
  ground: [116, 298],
  // a wide mound with the strands hanging far below the fork
  crown: { above: 40, below: 150, half: 66, widest: 0.7, clear: 26 },
  roots: wood('roots_base', 87, 40, [43, 38], { trunk: [[43, 2]] }),
  collar: ODD,
  middle: [EVEN, ODD],
  lengths: [0, 1],
  shoot: wood('branch_secondary_leafy_05', 42, 32, [2, 23], { tip: [[35, 2]] }),
  foot: [0],
  droop: 6,
  leafGap: 26,
  curtain: { chance: 0.3, depth: 2, long: 6 },
  fork: wood('trunk_top_crown_connector', 77, 44, [36, 43], {
    limb: [[4, 19], [74, 18], [12, 11], [63, 6], [30, 6], [5, 15]],
    leader: [[28, 6], [52, 2]],
    low: [[26, 30], [47, 30]],
    crown: [[28, 6], [52, 2], [12, 11], [63, 6], [5, 15], [71, 14]],
  }),
  primary: [
    { ...wood('branch_main_leafy_01', 92, 60, [89, 37], { mid: [[60, 24], [40, 22]], tip: [[36, 3], [60, 2], [82, 3], [5, 40], [40, 48]] }), dir: -1 },
    { ...wood('branch_main_leafy_02', 75, 63, [3, 50], { mid: [[25, 40], [45, 28]], tip: [[72, 6], [50, 8], [72, 50], [60, 60], [29, 60]] }), dir: 1 },
    { ...wood('branch_main_leafy_03', 79, 60, [77, 38], { mid: [[55, 28], [35, 20]], tip: [[2, 18], [10, 50], [40, 55], [30, 5], [55, 6]] }), dir: -1 },
    { ...wood('branch_main_leafy_04', 77, 68, [3, 48], { mid: [[22, 36], [40, 22]], tip: [[70, 8], [60, 5], [74, 40], [56, 62], [38, 10]] }), dir: 1 },
  ],
  secondary: [
    { ...wood('branch_secondary_leafy_01', 55, 32, [2, 12], { tip: [[30, 2], [50, 3], [54, 22]] }), dir: 1 },
    { ...wood('branch_secondary_leafy_02', 61, 38, [2, 14], { tip: [[40, 2], [58, 12], [56, 36]] }), dir: 1 },
    { ...wood('branch_secondary_leafy_03', 45, 29, [2, 17], { tip: [[30, 2], [42, 8], [40, 26]] }), dir: 1 },
    { ...wood('branch_secondary_leafy_04', 47, 33, [10, 7], { tip: [[46, 10], [30, 6], [6, 30]] }), dir: 1 },
    { ...wood('branch_secondary_leafy_05', 42, 32, [2, 23], { tip: [[35, 2], [40, 10], [30, 30]] }), dir: 1 },
  ],
  twig: [strand(1, 36, 106), strand(2, 33, 92), strand(3, 25, 88), strand(4, 32, 75), strand(5, 26, 69), strand(6, 16, 70), sprig(1, 12, 45), sprig(2, 14, 37), sprig(3, 13, 35), sprig(4, 12, 31)],
  foliage: {
    small: [[24, 25], [27, 26], [27, 31]].map(([w, h], i) => foliage(`foliage_small_0${i + 1}`, w, h)),
    medium: [[41, 42], [41, 47], [45, 54]].map(([w, h], i) => foliage(`foliage_medium_0${i + 1}`, w, h)),
    large: [[61, 78], [59, 70], [52, 78], [56, 71]].map(([w, h], i) => foliage(`foliage_large_0${i + 1}`, w, h)),
  },
};
