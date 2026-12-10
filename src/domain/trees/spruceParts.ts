/**
 * The Norway spruce's modular parts (public/assets/trees/spruce: pack T08, halved nearest like the oak's, branch pictures cleaned to their largest
 * piece). Joints, in the part's own pixels (top-left origin), were marked by hand on 5x grids; nudge a number to move one. The pack's branches are
 * whole drooping boughs, so they are the crown; the small foliage clusters sit on their ends and the needle sprays are the twigs.
 */
import type { Species, WoodPart } from './generate';

type P = readonly [number, number];
const wood = (file: string, w: number, h: number, base: P, sockets: WoodPart['sockets'] = {}): WoodPart => ({ file: `wood/${file}.png`, w, h, base, sockets });
const foliage = (name: string, w: number, h: number) => ({ file: `foliage/${name}.png`, w, h });

const ODD = wood('trunk_middle_odd', 22, 47, [11, 46], { trunk: [[11, 2]], fork: [[11, 2]], low: [[3, 14], [19, 20], [3, 30], [19, 36]] });
const EVEN = wood('trunk_middle_even', 24, 47, [12, 46], { trunk: [[12, 2]], fork: [[12, 2]], low: [[3, 12], [20, 18], [3, 28], [20, 34]] });

export const SPRUCE: Species = {
  id: 'spruce',
  dir: '/assets/trees/spruce',
  canvas: [224, 300],
  ground: [112, 298],
  // a cone: widest low down, boughs drooping from a straight trunk to a pointed top
  crown: { above: 30, below: 150, half: 62, widest: 0.12, clear: 40 },
  leafGap: 16,
  tiers: 9,
  leader: { height: 112, top: 0.04, curve: 0.6, spike: 28 },
  roots: wood('roots_base', 69, 36, [34, 34], { trunk: [[34, 3]] }),
  collar: ODD,
  middle: [EVEN, ODD],
  lengths: [1, 2],
  shoot: wood('branch_secondary_04', 32, 23, [1, 1], { tip: [[30, 12]] }),
  foot: [0],
  fork: wood('trunk_top_crown_connector', 52, 47, [27, 46], {
    limb: [[2, 10], [49, 19], [5, 22], [44, 19]],
    leader: [[24, 2], [30, 2]],
    low: [[22, 32], [33, 30]],
    crown: [[27, 1], [2, 10], [49, 19], [8, 23], [40, 17], [22, 5]],
  }),
  // the boughs hang from the top left: base at the thick end
  primary: [
    { ...wood('branch_main_01', 78, 46, [1, 1], { mid: [[12, 9], [24, 15]], tip: [[75, 36], [50, 10], [40, 40], [15, 38]] }), dir: 1 },
    { ...wood('branch_main_02', 60, 44, [1, 1], { mid: [[10, 8], [20, 14]], tip: [[56, 26], [30, 40], [12, 28]] }), dir: 1 },
    { ...wood('branch_main_03', 67, 43, [1, 1], { mid: [[10, 7], [22, 12]], tip: [[64, 28], [40, 38], [62, 12], [20, 34]] }), dir: 1 },
    { ...wood('branch_main_04', 47, 36, [1, 1], { mid: [[8, 6], [16, 12]], tip: [[45, 26], [28, 34], [14, 28]] }), dir: 1 },
  ],
  secondary: [
    { ...wood('branch_secondary_01', 59, 30, [1, 1], { tip: [[56, 17], [40, 28], [25, 28]] }), dir: 1 },
    { ...wood('branch_secondary_02', 43, 29, [1, 1], { tip: [[40, 16], [26, 26], [10, 24]] }), dir: 1 },
    { ...wood('branch_secondary_03', 44, 26, [1, 1], { tip: [[40, 14], [24, 24], [8, 20]] }), dir: 1 },
    { ...wood('branch_secondary_04', 32, 23, [1, 1], { tip: [[30, 12], [16, 20]] }), dir: 1 },
    { ...wood('branch_secondary_05', 25, 23, [1, 1], { tip: [[22, 14], [10, 20]] }), dir: 1 },
  ],
  // needle sprays, stem at the bottom left
  twig: [
    { ...wood('needle_spray_01', 31, 28, [2, 26], { tip: [[29, 2]] }), dir: 1 },
    { ...wood('needle_spray_02', 23, 24, [2, 22], { tip: [[21, 2]] }), dir: 1 },
    { ...wood('needle_spray_03', 23, 26, [2, 24], { tip: [[21, 2]] }), dir: 1 },
    { ...wood('needle_spray_04', 30, 26, [2, 24], { tip: [[28, 2]] }), dir: 1 },
    { ...wood('needle_spray_05', 20, 22, [2, 20], { tip: [[18, 2]] }), dir: 1 },
  ],
  foliage: {
    small: [foliage('foliage_small_01', 25, 18), foliage('foliage_small_02', 23, 17), foliage('foliage_small_03', 23, 19), foliage('foliage_small_04', 19, 20)],
    medium: [foliage('foliage_medium_01', 42, 27), foliage('foliage_medium_02', 47, 28), foliage('foliage_medium_03', 44, 31), foliage('foliage_medium_04', 47, 28)],
    large: [foliage('foliage_large_01', 73, 43), foliage('foliage_large_02', 62, 41), foliage('foliage_large_03', 55, 45), foliage('foliage_large_04', 64, 37)],
  },
};
