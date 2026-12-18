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

/** The strips of the ground that are a dirt path in the middle of the pen (indices into the 15 grass strips, far to near): a few grass strips stand behind it and in front of it. */
export const PATH_STRIPS = [] as const;
/** The path's colour in each region (brown earth in the meadow, sand on the beach, snow-grey in the ice, boards on the quay...), as 0..255 RGB. */
export const PATH_COLOURS: readonly (readonly [number, number, number])[] = [
  [139, 90, 60], [217, 185, 122], [211, 154, 90], [168, 96, 63], [169, 138, 74], [138, 90, 44], [122, 82, 48], [138, 106, 60],
  [106, 90, 54], [138, 74, 34], [90, 70, 48], [122, 100, 96], [138, 122, 110], [184, 212, 236], [106, 122, 138], [122, 106, 114],
];
/** The path's tint for a layer (what the shader takes: the grass's brightness coloured towards rgb; the values run past 1 so that the grass's mid brightness lands on the colour) blended like the tiles are. */
export function pathTint(region: number, other: number, mix: number): [number, number, number, number] {
  const a = PATH_COLOURS[region], b = PATH_COLOURS[other], k = 2.1 / 255;
  return [(a[0] + (b[0] - a[0]) * mix) * k, (a[1] + (b[1] - a[1]) * mix) * k, (a[2] + (b[2] - a[2]) * mix) * k, 0.92];
}

/** The row (y) of a strip's tile in each of the 16 regions, in region order: what the shader picks from, a pixel at a time, to blend the biomes across the strip. */
export const tileRows = (index: number): number[] => groundRegions.map(r => r.tiles[index].rect[1]);
/** How far (in pen widths) the biomes' ground is dithered into each other, either side of a boundary: the shader's band. */
export const BLEND_BAND_PW = GROUND_BLEND_PW;
/** The paths' colours as the shader's table takes them: 16 rgb triples, brightness scaled past 1 (see `pathTint`). */
export const pathTable = (): number[] => PATH_COLOURS.flatMap(c => [c[0] * 2.1 / 255, c[1] * 2.1 / 255, c[2] * 2.1 / 255]);
