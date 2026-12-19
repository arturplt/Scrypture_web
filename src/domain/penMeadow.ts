/** Native pixels measured uphill from the lip of the soil. */
export const GROUND_H = 131;
export const MEADOW_SPAN = Math.round(GROUND_H * .85);
export const FRONT = 3, BACK = FRONT + MEADOW_SPAN;
export const meadowBack = (depth: number) => BACK - Math.round(depth * MEADOW_SPAN);

/** Large grazers favour the far grass but can still come forward to feed. */
export function grazingBack(name: string, sample: number) {
  return meadowBack(/deer|boar/i.test(name) ? sample * .75 : sample);
}
