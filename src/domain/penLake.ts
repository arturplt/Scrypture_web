import { REGION_PW } from './valley';
import { type Chunk, generateChunk, randomStream, wrapChunk } from './penWorld';
import banks from './lakebanks.json';

// The shape of the water below the ground, the lake's (Lakes and Wetlands) and the sea's (Fjords, both oceans and Palm Beach): its uneven bed, the
// banks where it meets the land and what lies on the bottom. The picture (ui/penLake.ts) and the fish both read it from here.
/** Where the pieces of each water region are on its atlas (x, y, width, height, pivot), and the top row of each column of its bed tiles. Made by scripts/build-lakebanks.mjs. */
export const LAKE_ART: Record<number, { rects: Record<string, number[]>; beds: string[] }> = banks;
/** the top of the bed's tiles below the ground; the bed itself lies some 7 rows further down */
export const BED_TOP = 123;
/** how far a bank reaches in from the end of the water: soil, then the wall of stones */
export const BANK_SOIL = 10, BANK_W = 32, BANK_LINE = BANK_SOIL + 20;
export const BED_W = 48, BEDS = 6;

const isWater = (id: number) => Math.floor(wrapChunk(id) / REGION_PW) in LAKE_ART;
/** the dry land at either end of the water, where this chunk touches it */
export function lakeShores(c: Chunk): { left?: Chunk; right?: Chunk } {
  if (!c.water) return {};
  return { ...(isWater(c.id - 1) ? {} : { left: generateChunk(c.id - 1) }), ...(isWater(c.id + 1) ? {} : { right: generateChunk(c.id + 1) }) };
}
/** the open water between the banks (the whole width further out) */
export const openWater = (c: Chunk): [number, number] => c.water ? [isWater(c.id - 1) ? 0 : BANK_LINE, isWater(c.id + 1) ? 256 : 256 - BANK_LINE] : [0, 256];
/** Where a fish may be: what was meant for the whole width, fitted between the banks. */
export function swimX(c: Chunk, x: number) {
  const [a, b] = openWater(c), lo = a ? a + 28 : 18, hi = b < 256 ? b - 28 : 238;
  return lo === 18 && hi === 238 ? x : Math.round(lo + (Math.max(18, Math.min(238, x)) - 18) / 220 * (hi - lo));
}

/** How far the middle of a fish may go to either side of `x` (native pixels along the valley) before it is in a bank: looked for as far as `reach`. */
export function fishRoom(x: number, reach: number): [number, number] {
  const at = Math.floor(x / 256), end = (dir: 1 | -1) => {
    for (let i = at; ; i += dir) {
      const [a, b] = openWater(generateChunk(wrapChunk(i))), stop = dir < 0 ? a && i * 256 + a + 28 : b < 256 && i * 256 + b - 28;
      if (stop !== false && stop !== 0) return stop;
      if (Math.abs((i + (dir > 0 ? 1 : 0)) * 256 - x) >= reach) return x + dir * reach;
    }
  };
  return [Math.max(x - reach, end(-1)), Math.min(x + reach, end(1))];
}

/** which bed tile lies at place `k` along a region: never the same one twice running */
export const bedTile = (k: number) => (k % 2) * 3 + Math.floor(randomStream(Math.imul(k + 11, 7919) ^ 0x1a4e)() * 3);
/** The bed at `x` in a chunk: its tile, and the column of it. A region is 42 tiles and 32 pixels wide: the level end of every fifth tile is drawn out by 4, so that each region begins and ends with a whole one. */
export function bedAt(c: Chunk, x: number): { tile: number; col: number } {
  const at = c.id % REGION_PW * 256 + x, group = Math.floor(at / 244), rest = at - group * 244;
  return rest < 240 ? { tile: bedTile(group * 5 + Math.floor(rest / BED_W)), col: rest % BED_W } : { tile: bedTile(group * 5 + 4), col: BED_W - 4 + rest - 240 };
}
/** how far down the bed is at `x` in a chunk */
export function bedY(c: Chunk, x: number) {
  const { tile, col } = bedAt(c, Math.max(0, Math.min(255, Math.round(x))));
  return BED_TOP + parseInt(LAKE_ART[c.region].beds[tile][col], 36);
}

/** What suits each region: the large things, the weeds, and the small things. */
const THINGS: Record<number, { big: string[]; weeds: string[]; small: string[] }> = {
  0: { big: ['moss_rocks', 'coral', 'arch', 'shale', 'coral'], weeds: ['ribbon', 'fronds'], small: ['gravel', 'tuft', 'gravel'] },
  1: { big: ['moss_rocks', 'shale', 'arch'], weeds: ['ribbon', 'fronds'], small: ['conch', 'gravel', 'tuft'] },
  7: { big: ['moss_rocks', 'shale', 'arch', 'fork', 'stump', 'branch', 'log'], weeds: ['ribbon', 'fronds'], small: ['gravel', 'broadleaf', 'tuft'] },
  8: { big: ['reeds', 'log', 'stump', 'reeds', 'fork', 'moss_rocks', 'branch'], weeds: ['fronds', 'ribbon'], small: ['tuft', 'broadleaf', 'gravel'] },
  14: { big: ['basalt', 'shale', 'arch', 'moss_rocks', 'basalt'], weeds: ['ribbon', 'tuft'], small: ['gravel', 'tuft', 'gravel'] },
  15: { big: ['kelp', 'arch', 'shale', 'kelp', 'moss_rocks'], weeds: ['ribbon', 'fronds'], small: ['gravel', 'tuft', 'broadleaf'] },
};
export interface LakeThing { art: string; x: number; /** its foot */ y: number }
/** What lies on the bed: something large every so often, with weed and small things beside it, clear of the burrows' doors (`doors`: where they are). */
export function lakeThings(c: Chunk, doors: readonly { x: number }[]): LakeThing[] {
  const out: LakeThing[] = [], r = randomStream(c.seed ^ 0x6c616b65), [lo, hi] = openWater(c), { big, weeds, small } = THINGS[c.region];
  const put = (art: string, x: number, half: number) => {
    if (x - half < (lo || 2) || x + half > (hi < 256 ? hi : 254) || doors.some((d) => Math.abs(d.x - x) < half + 17)) return;
    // It stands on the lowest ground under its middle, so no corner hangs in the water.
    let y = 0;
    for (let i = -half + 4; i <= half - 4; i += 2) y = Math.max(y, bedY(c, x + i));
    out.push({ art, x, y: y + 1 });
  };
  for (let i = 0; i < 3; i++) {
    const x = 42 + i * 86 + Math.floor(r() * 21) - 10, side = r() < .5 ? -1 : 1, weed = Math.floor(r() * 3), low = Math.floor(r() * 3), bare = r() < .2;
    put(weeds[weed % 2], x + side * 25, 10);
    if (!bare) put(big[(c.id * 3 + i) % big.length], x, 18);   // (each kind in its turn along the water)
    put(small[low], x - side * 30, 11);
  }
  return out;
}
