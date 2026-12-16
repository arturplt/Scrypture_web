import ground from './groundTiles.json';
import { REGION_PW, regionAt } from './valley';

export const groundAtlas = '/assets/ground/' + ground.atlas;
export const groundRegions = ground.regions;

/** Move the boundary across the depth of the ground over half a pen width. */
export function groundRegion(pos: number, depth = 0.5) {
  return groundRegions[regionAt(pos + (0.5 - depth) * 0.5).region];
}

/** How wide (in pen widths) the dithered blend between two biomes' ground is, either side of their boundary. */
export const GROUND_BLEND_PW = 0.4;
/**
 * Near the boundary of two regions the ground of both shows, one dithered into the other, so the strip does not change all at once: the region `pos` (shifted by the depth, like `groundRegion`) is in, the neighbour that shows through, and how much of it (0 to 0.5: half at the boundary itself, so crossing it is continuous), in sixteenths.
 */
export function groundBlend(pos: number, depth = 0.5) {
  const { region, across } = regionAt(pos + (0.5 - depth) * 0.5), n = groundRegions.length;
  const back = across * REGION_PW, ahead = (1 - across) * REGION_PW;
  let other = region, mix = 0;
  if (back < GROUND_BLEND_PW) { other = (region + n - 1) % n; mix = 0.5 * (1 - back / GROUND_BLEND_PW); }
  else if (ahead < GROUND_BLEND_PW) { other = (region + 1) % n; mix = 0.5 * (1 - ahead / GROUND_BLEND_PW); }
  return { region, other, mix: Math.round(mix * 16) / 16 };
}
