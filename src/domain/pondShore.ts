import { REGION_PW, VALLEY_PW, wrapValley } from './valley';
import { pondScale } from './ponds';
import { VALE_REGION_COUNT } from './vale';

/**
 * Where a pond's water is, so plants and animals can stand on its shore, float on it or sit in its shallows instead of floating beside it
 * (docs/archive/PEN_ENVIRONMENT_ROADMAP.md, phase 4). Each pond picture (public/assets/ponds, 320x80) comes with `upper` and `lower` per column: the
 * row of its farthest and nearest water edge, from column `start` to `end` (they match the water layer's pixels to within one). Pure: the data
 * is passed in (fetched once by the caller), and the world position is in pen widths along the valley, like everything else.
 */
export interface PondRegionData { id: string; name: string; start: number; end: number; upper: number[]; lower: number[] }
export interface PondData { size: [number, number]; pivot: [number, number]; regions: PondRegionData[] }

/** Where on the pond a plant or animal belongs: in the far or near shallows, floating in the middle, or on the bank beyond either edge */
export type ShoreKind = 'far-bank' | 'far-shallows' | 'float' | 'near-shallows' | 'near-bank';
/** A point on the pond: `x`, `y` in picture pixels (feet / root), `front`: drawn over the swimmers (near side) rather than behind them. */
export interface ShoreAnchor { x: number; y: number; front: boolean }

/** the pond of a region in the world: its middle and its width, in pen widths */
export function pondSpan(region: number): { mid: number; width: number } {
  return { mid: (region + 0.5) * REGION_PW, width: pondScale(region) };
}

/** the region whose pond is under a world position, and how far across the pond picture it is (0..1), or null on dry ground between ponds */
export function pondAt(worldPw: number): { region: number; t: number } | null {
  const x = wrapValley(worldPw), region = Math.min(VALE_REGION_COUNT - 1, Math.floor(x / REGION_PW)), { mid, width } = pondSpan(region);
  const t = (x - (mid - width / 2)) / width;
  return t >= 0 && t <= 1 ? { region, t } : null;
}

/** the water's edges in column `col` of a pond picture, or null where there is none */
export function waterColumn(d: PondData, region: number, col: number): { top: number; bottom: number } | null {
  const r = d.regions[region];
  if (!r || col < r.start || col > r.end) return null;
  const i = col - r.start, top = r.upper[i], bottom = r.lower[i];
  return typeof top === 'number' && typeof bottom === 'number' && bottom >= top ? { top, bottom } : null;
}

/**
 * The anchor for `kind` at `t` (0..1) across the pond's water. Nearby columns without water are skipped, so it always lands on a column that
 * has some: for the shallows and the float it is on water; for a bank it is just past the edge.
 */
export function shoreAnchor(d: PondData, region: number, kind: ShoreKind, t: number): ShoreAnchor | null {
  const r = d.regions[region]; if (!r) return null;
  const want = Math.round(r.start + Math.min(1, Math.max(0, t)) * (r.end - r.start));
  for (let k = 0; k <= r.end - r.start; k++) {
    for (const col of k === 0 ? [want] : [want - k, want + k]) {
      const w = waterColumn(d, region, col); if (!w) continue;
      const depth = w.bottom - w.top;
      switch (kind) {
        case 'far-bank': return { x: col, y: Math.max(0, w.top - 1), front: false };
        case 'far-shallows': return { x: col, y: w.top + Math.min(2, depth), front: false };
        case 'float': return { x: col, y: Math.round((w.top + w.bottom) / 2), front: false };
        case 'near-shallows': return { x: col, y: w.bottom - Math.min(2, depth), front: true };
        case 'near-bank': return { x: col, y: Math.min(d.size[1] - 1, w.bottom + 1), front: true };
      }
    }
  }
  return null;
}

/** the pond picture's pixel to the world position (pen widths) it stands over */
export function pondWorldX(region: number, col: number, d: PondData): number {
  const { mid, width } = pondSpan(region);
  return wrapValley(mid - width / 2 + (col / d.size[0]) * width + VALLEY_PW);
}
