/** The air over the pen: which part of the atmosphere the view is in on its way up to the stars, and how high that is in the real one. */
export const AIR = [{ key: 'troposphere', km: 12 }, { key: 'stratosphere', km: 50 }, { key: 'mesosphere', km: 85 }, { key: 'thermosphere', km: 100 }] as const;
/** The heights of the air, in picture heights: the band with the clouds, and the thinning blue above it. Its top is well over the picture while the view is at the ground, so the high clouds are only met on the way up. */
export const CLOUD_BAND = 1.05, THIN_AIR = .6;
/** how far through the thinning blue (0..1) each of the last three ends */
const ENDS = [.4, .75, 1];

/**
 * `up`: how far over the horizon the middle of the picture is; `clouds`: how tall the band with the clouds is, which is the troposphere; `thin`: how
 * far above that the blue goes on until the sky is black. There, 100 km up, space begins: null.
 */
export function airAt(up: number, clouds: number, thin: number): { layer: number; /** how far up in it, 0..1 */ part: number; km: number } | null {
  const over = (up - clouds) / thin;
  if (over >= 1) return null;
  const layer = over < 0 ? 0 : 1 + ENDS.findIndex((e) => over < e), from = layer < 2 ? 0 : ENDS[layer - 2];
  const part = layer ? (over - from) / (ENDS[layer - 1] - from) : Math.max(0, up / clouds), low = layer ? AIR[layer - 1].km : 0;
  return { layer, part, km: low + (AIR[layer].km - low) * part };
}
