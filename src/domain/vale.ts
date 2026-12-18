/**
 * The Long Vale (Scrypture Environment Studio 2.4): a seeded side-scrolling world of 16 regions, here only as backdrops for Bóbr's pen.
 * scripts/build-vale-backdrops.mjs renders each region's mountain ranges and landscape (with and without buildings) by day into
 * public/assets/vale; the pen swaps them in for its own mountains and tree line (ui/PenScene.tsx). The order is the Vale's route.
 */
export const VALE_REGIONS = [
  'westOcean', 'palmBeach', 'desert', 'redCanyon', 'savanna', 'meadow', 'forest', 'lakes',
  'wetlands', 'autumnWoods', 'taiga', 'highlands', 'tundra', 'iceFields', 'fjords', 'eastOcean',
] as const;
export type ValeRegion = (typeof VALE_REGIONS)[number];
export const VALE_REGION_COUNT = 16;

/** the i18n key of a region's name */
export const valeNameKey = (r: number) => `vale.${VALE_REGIONS[r]}` as const;

/** The two pictures of a region's backdrop: its far ranges, and its landscape (with its buildings, or without). Both are cut to the same rows (`VALE_ROWS`). */
export function valeUrls(r: number, buildings = true): { ranges: string; land: string; path: string } {
  const id = `r${String(r).padStart(2, '0')}`;
  return { ranges: `/assets/vale/${id}_ranges.png`, land: `/assets/vale/${id}_land${buildings ? '' : '_wild'}.png`, path: `/assets/vale/${id}_path.png` };
}

/** How tall each region's ground-and-path picture is, in its pixels (path.json `height`; scripts/build-vale-path.mjs renders them from the Valley Viewer's foreground). */
export const PATH_ROWS = 61;
/** How tall every backdrop picture is, in its pixels (vale.json `height`). */
export const VALE_ROWS = 122;
/** How far down every picture its landscape is solid (the meadow covers it from there). The deepest of the regions; vale.json has each one's `ground`. */
export const VALE_GROUND = 113;
