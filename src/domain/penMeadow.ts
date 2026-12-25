/** Native pixels measured uphill from the lip of the soil. */
export const GROUND_H = 107;
/** how far into it one can walk (the grass goes on for a little more, to where the farthest things stand) */
export const MEADOW_SPAN = GROUND_H - 20;
export const FRONT = 3, BACK = FRONT + MEADOW_SPAN;
export const meadowBack = (depth: number) => BACK - Math.round(depth * MEADOW_SPAN);
/** the middle of the floor: birds before it are drawn from the L1 art, those behind it from the L2 art, half the size */
export const MID = Math.round((FRONT + BACK) / 2);

/** Large grazers favour the far grass but can still come forward to feed. */
export function grazingBack(name: string, sample: number) {
  return meadowBack(/deer|boar/i.test(name) ? sample * .75 : sample);
}
/** how far up from the floor line the road's picture ends: the road runs through the middle of the ground, with as much meadow before it as behind */
export const ROAD_LIFT = 32;
/** the regions of open sea: water before the pier, not meadow */
export const SEA = [0, 15];
/** the rows of the sea's road picture where the pier's planks are: over them it is water, under them water round the piles */
export const PIER = [23, 53];
/** where the planks can be walked, into the meadow from its back: a boot's length in from both edges */
export const JETTY = [PIER[0] + 5, PIER[1] - 5].map((row) => row - 61 - ROAD_LIFT + BACK) as [number, number];
