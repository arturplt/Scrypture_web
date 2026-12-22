import { VALLEY_PW, valleyDelta, wrapValley, type Built, type Flora } from './valley';

/**
 * A spatial index over the valley's wild flora: one cell per pen width per row, so a row query looks at the few cells around the view instead of
 * every placement (docs/archive/PEN_ENVIRONMENT_ROADMAP.md, step 1). Pure and immutable: build it once per layout. It returns exactly what the plain scan
 * returns (same inclusion rule, `valleyDelta`, and the same order: the layout's own), so callers can swap one for the other.
 */
/** the valley's four depth rows, and the row of a depth (the same as ui/penValley.ts's `ROWS` and `rowOf`: a test keeps them equal) */
export const VALLEY_ROWS = 4;
export const rowOfDepth = (depth: number) => Math.min(VALLEY_ROWS - 1, Math.max(0, Math.floor(depth * VALLEY_ROWS)));

export interface PlaceIndex<T> { items: readonly T[]; xOf: (t: T) => number; cells: number[][][] }
export type WildIndex = PlaceIndex<Flora>;

export function buildIndex<T>(items: readonly T[], xOf: (t: T) => number, depthOf: (t: T) => number, rowOf: (depth: number) => number, rows: number): PlaceIndex<T> {
  const cells: number[][][] = Array.from({ length: rows }, () => Array.from({ length: Math.ceil(VALLEY_PW) }, () => []));
  items.forEach((t, i) => { cells[rowOf(depthOf(t))][Math.floor(wrapValley(xOf(t))) % cells[0].length].push(i); });
  return { items, xOf, cells };
}
export const buildWildIndex = (flora: readonly Flora[], rowOf: (depth: number) => number, rows: number): WildIndex => buildIndex(flora, f => f[0], f => f[1], rowOf, rows);
/** the player's placed things (indexed again whenever the list changes: its identity changes with every edit) */
export const buildPlacedIndex = (built: readonly Built[], rowOf: (depth: number) => number, rows: number): PlaceIndex<Built> => buildIndex(built, b => b.x, b => b.depth, rowOf, rows);

/** the flora indices of one row within `span` pen widths of `pos` along the loop, in the layout's order */
export function queryIndex<T>(ix: PlaceIndex<T>, row: number, pos: number, span: number): number[] {
  const n = ix.cells[row].length, out: number[] = [];
  const lo = Math.floor(pos - span) - 1, hi = Math.floor(pos + span) + 1;   // (a cell is [k, k+1): one cell of slack each side)
  const seen = hi - lo + 1 >= n ? n : hi - lo + 1;   // (a whole-loop query visits each cell once)
  for (let k = 0; k < seen; k++) {
    for (const i of ix.cells[row][(((lo + k) % n) + n) % n]) if (Math.abs(valleyDelta(ix.xOf(ix.items[i]), pos)) <= span) out.push(i);
  }
  return out.sort((a, b) => a - b);
}
export const queryWild = queryIndex<Flora>;
