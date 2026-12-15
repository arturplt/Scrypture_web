/**
 * Level of detail for the pen's generated trees: how much work a tree is worth, from how big it is on the screen.
 * `k` is the tree's size on screen against its own canvas (device px of height per canvas px of height): 1 is a tree drawn at its own size, a far oak is well under that.
 *
 *   0  near: wind steps 10 times a second, with its ripple, full canvas
 *   1  mid: 5 times a second, steady lean and ripple (cheaper to hold than to see)
 *   2  small: 2.5 times a second, lean only, painted on a half-size canvas (drawn at under half its size, the other pixels were never seen)
 *   3  tiny: painted at rest on a half-size canvas; looked at every two seconds, and repainted only when it has grown to look different
 *
 * The quality governor raises the thresholds (`bias` 1 .. about 2), so a slow device reaches the cheap tiers sooner. A tier changes only when `k` is 10% past its threshold, so a tree sliding over a threshold does not flip back and forth.
 * `?pen=lod0` .. `lod3` pins a tier (penPerf.ts).
 */
export type LodTier = 0 | 1 | 2 | 3;

/** Below these (times the governor's bias) a tree is in tier 1, 2, 3. */
export const LOD_AT: readonly [number, number, number] = [1.0, 0.6, 0.35];
const HYST = 0.1;

export interface LodSpec {
  /** wind steps a second (the pen's weather steps at this rate, divided) */ hz: number;
  /** ripple goes into the pose */ turb: boolean;
  /** the wind moves it at all */ wind: boolean;
  /** share of the full canvas it is painted at */ scale: 1 | 0.5;
}
export const LOD: readonly LodSpec[] = [
  { hz: 10, turb: true, wind: true, scale: 1 },
  { hz: 5, turb: true, wind: true, scale: 1 },
  { hz: 2.5, turb: false, wind: true, scale: 0.5 },
  { hz: 0.5, turb: false, wind: false, scale: 0.5 },
];

/** The tier for a tree at size `k`, given the tier it was in (`current`: none yet). */
export function lodTier(k: number, bias = 1, current?: LodTier): LodTier {
  const at = LOD_AT.map(a => a * bias);
  // the plain tier: the smallest whose threshold is above k
  let tier: LodTier = 0;
  for (let i = 0; i < 3; i++) if (k < at[i]) tier = (i + 1) as LodTier;
  if (current === undefined || tier === current) return tier;
  // stay in the current tier until k is clearly past the threshold between the two
  if (tier > current) { const edge = at[current]; return k < edge * (1 - HYST) ? tier : current; }
  const edge = at[tier];
  return k > edge * (1 + HYST) ? tier : current;
}

/** the wind step a tree in this tier is painted for: `step` counts at the pen's weather rate, a tier steps more slowly */
export const lodStep = (tier: LodTier, step: number, weatherHz: number) => Math.floor(step * Math.min(1, LOD[tier].hz / weatherHz));
