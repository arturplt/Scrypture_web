import { REGION_PW } from './valley';
import { type Chunk, generateChunk, randomStream, wrapChunk } from './penWorld';

// The shape of the lake: its uneven bed, the banks at its two ends and what lies on the bottom. The picture (ui/penLake.ts), the plants
// drawn over it and the fish all read it from here.
/** the top of the bed's tiles below the ground; the bed itself lies some 7 rows further down */
export const BED_TOP = 123;
/** how far a bank reaches in from the end of the lake: soil, then the wall of stones */
export const BANK_SOIL = 10, BANK_W = 32, BANK_LINE = BANK_SOIL + 20;
export const BED_W = 48, BEDS = 6;

const LAKE_AT = 7 * REGION_PW;
const isLake = (id: number) => { const r = Math.floor(wrapChunk(id) / REGION_PW); return r === 7 || r === 8; };
export const hasLake = (c: Chunk) => c.water && !c.marine;
/** the dry land at either end of the lake, where this chunk touches it */
export function lakeShores(c: Chunk): { left?: Chunk; right?: Chunk } {
  if (!hasLake(c)) return {};
  return { ...(isLake(c.id - 1) ? {} : { left: generateChunk(c.id - 1) }), ...(isLake(c.id + 1) ? {} : { right: generateChunk(c.id + 1) }) };
}
/** the open water between the banks (the whole width out in the lake) */
export const openWater = (c: Chunk): [number, number] => hasLake(c) ? [isLake(c.id - 1) ? 0 : BANK_LINE, isLake(c.id + 1) ? 256 : 256 - BANK_LINE] : [0, 256];
/** Where a fish may be: what was meant for the whole width, fitted between the banks. */
export function swimX(c: Chunk, x: number) {
  const [a, b] = openWater(c), lo = a ? a + 28 : 18, hi = b < 256 ? b - 28 : 238;
  return lo === 18 && hi === 238 ? x : Math.round(lo + (Math.max(18, Math.min(238, x)) - 18) / 220 * (hi - lo));
}

/** how far into the lake a chunk begins: the bed's tiles run on across chunks */
export const lakeX = (c: Chunk) => (c.id - LAKE_AT) * 256;
/** which bed tile lies at place `k` along the lake: never the same one twice running */
export function bedTile(k: number) {
  const roll = (n: number) => Math.floor(randomStream(Math.imul(n + 11, 7919) ^ 0x1a4e)() * 3);
  return ((k % 2 + 2) % 2) * 3 + roll(k);
}
const wave = (i: number, n: number) => Math.sin(i * Math.PI * 2 / n);
/** the bed's top row in tile `a`, `x` pixels in (as the tiles were drawn: art/lakebank) */
export const bedRow = (a: number, x: number) => 7 + Math.round(wave(x, 94) ** 2 * (4 * wave(x + a * 6, 47) + 1.5 * wave(x + 2 * a, 17)));
/** how far down the lake's bed is at `x` in a chunk */
export function bedY(c: Chunk, x: number) {
  const at = lakeX(c) + Math.round(x), k = Math.floor(at / BED_W);
  return BED_TOP + bedRow(bedTile(k), at - k * BED_W);
}

export const BIG = ['moss_boulders', 'shale_stack', 'stone_arch', 'forked_log', 'stump', 'branch', 'hollow_log'] as const;
export const SMALL = ['ribbon_grass', 'hornwort', 'cobbles', 'red_pondweed', 'tuft'] as const;
export interface LakeThing { art: typeof BIG[number] | typeof SMALL[number]; x: number; /** its foot */ y: number }
/** What lies on the bed: a stone or sunken log every so often, with weed and cobbles beside it, clear of the burrows' doors (`doors`: where they are). */
export function lakeThings(c: Chunk, doors: readonly { x: number }[]): LakeThing[] {
  const out: LakeThing[] = [], r = randomStream(c.seed ^ 0x6c616b65), [lo, hi] = openWater(c);
  const put = (art: LakeThing['art'], x: number, half: number) => {
    if (x - half < (lo || 2) || x + half > (hi < 256 ? hi : 254) || doors.some((d) => Math.abs(d.x - x) < half + 17)) return;
    // It stands on the lowest ground under its middle, so no corner hangs in the water.
    let y = 0;
    for (let i = -half + 4; i <= half - 4; i += 2) y = Math.max(y, bedY(c, x + i));
    out.push({ art, x, y: y + 1 });
  };
  for (let i = 0; i < 3; i++) {
    const x = 42 + i * 86 + Math.floor(r() * 21) - 10, side = r() < .5 ? -1 : 1, plant = Math.floor(r() * 3), low = Math.floor(r() * 3), bare = r() < .2;
    put(SMALL[plant % 2], x + side * 25, 10);
    if (!bare) put(BIG[(c.id * 3 + i) % BIG.length], x, 18)   /* (each kind in its turn along the lake) */;
    put(SMALL[2 + low], x - side * 30, 11);
  }
  return out;
}
