/**
 * The Scots pine's modular parts (public/assets/trees/pine: pack T04, halved nearest like the oak's, with the bits of neighbouring sprites left in
 * the branch pictures cleaned off). Joints, in the part's own pixels (top-left origin), were marked by hand on 8x grids; nudge a number to move one.
 * No collar in the pack: the first odd trunk piece stands in. Its pads of needles are the foliage, set on the branch ends; needle sprays are the twigs.
 */
import type { Species, WoodPart } from './generate';

type P = readonly [number, number];
const wood = (file: string, w: number, h: number, base: P, sockets: WoodPart['sockets'] = {}): WoodPart => ({ file: `wood/${file}.png`, w, h, base, sockets });
const foliage = (name: string, w: number, h: number) => ({ file: `foliage/${name}.png`, w, h });

const ODD = wood('trunk_middle_odd', 23, 61, [11, 60], { trunk: [[11, 3]], fork: [[11, 3]], low: [[3, 18], [19, 24], [3, 38], [19, 46]] });
const EVEN = wood('trunk_middle_even', 22, 59, [11, 58], { trunk: [[11, 3]], fork: [[11, 3]], low: [[3, 16], [18, 24], [3, 36], [18, 44]] });

export const PINE: Species = {
  id: 'pine',
  dir: '/assets/trees/pine',
  canvas: [224, 300],
  ground: [112, 298],
  // a bare trunk, then flat pads of needles that are widest low in the crown and narrow to a cap
  crown: { above: 40, below: 125, half: 82, widest: 0.3, clear: 62 },
  leafGap: 24,
  droop: -4,
  roots: wood('roots_base', 77, 41, [38, 40], { trunk: [[38, 3]] }),
  collar: ODD,
  middle: [EVEN, ODD],
  lengths: [1, 2],
  shoot: wood('branch_secondary_02', 25, 21, [2, 19], { tip: [[11, 1]] }),
  foot: [0],
  fork: wood('trunk_top_crown_connector', 52, 51, [22, 50], {
    limb: [[6, 24], [45, 14], [4, 9], [47, 6]],
    leader: [[22, 3], [29, 6]],
    low: [[16, 36], [30, 32]],
    crown: [[22, 2], [3, 7], [49, 5], [29, 6], [3, 24], [50, 14]],
  }),
  primary: [
    { ...wood('branch_main_01_foliage', 66, 48, [2, 41], { mid: [[22, 32], [34, 24]], tip: [[14, 14], [50, 25], [62, 15]] }), dir: 1 },
    { ...wood('branch_main_02', 53, 47, [2, 41], { mid: [[20, 28], [22, 18]], tip: [[24, 1], [36, 2], [49, 10], [10, 12], [44, 26]] }), dir: 1 },
    { ...wood('branch_main_03', 71, 44, [2, 36], { mid: [[15, 30], [28, 22]], tip: [[26, 2], [40, 3], [66, 14], [50, 26], [16, 8]] }), dir: 1 },
    { ...wood('branch_main_04_foliage', 65, 31, [2, 26], { mid: [[18, 18], [30, 19]], tip: [[8, 2], [50, 4], [62, 8], [46, 23]] }), dir: 1 },
  ],
  secondary: [
    { ...wood('branch_secondary_01', 37, 25, [1, 23], { tip: [[34, 1], [7, 5], [28, 8]] }), dir: 1 },
    { ...wood('branch_secondary_02', 25, 21, [2, 19], { tip: [[11, 1], [22, 3]] }), dir: 1 },
    { ...wood('branch_secondary_03', 35, 18, [1, 6], { tip: [[23, 1], [33, 7], [22, 14]] }), dir: 1 },
    { ...wood('branch_secondary_04', 43, 16, [1, 14], { tip: [[38, 1], [42, 5], [26, 14]] }), dir: 1 },
    { ...wood('branch_secondary_05', 38, 13, [1, 9], { tip: [[27, 1], [36, 3], [32, 8]] }), dir: 1 },
  ],
  // needle sprays, stem at the bottom left
  twig: [
    { ...wood('needle_spray_01', 21, 25, [3, 24], { tip: [[19, 2]] }), dir: 1 },
    { ...wood('needle_spray_02', 25, 25, [3, 24], { tip: [[22, 3]] }), dir: 1 },
    { ...wood('needle_spray_03', 25, 21, [2, 20], { tip: [[22, 3]] }), dir: 1 },
    { ...wood('needle_spray_04', 13, 19, [2, 18], { tip: [[11, 2]] }), dir: 1 },
    { ...wood('needle_spray_05', 13, 18, [2, 17], { tip: [[11, 2]] }), dir: 1 },
  ],
  foliage: {
    small: [foliage('foliage_small_01', 38, 23), foliage('foliage_small_02', 27, 18), foliage('foliage_medium_02', 44, 29), foliage('needle_cluster_01', 37, 26)],
    medium: [foliage('foliage_medium_01', 61, 32), foliage('foliage_medium_02', 44, 29)],
    large: [foliage('foliage_large_01', 105, 53), foliage('foliage_large_02', 73, 46)],
  },
};
