import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { warrenWorks } from './penColony';
import { BANK_LINE, BED_TOP, BED_W, bedAt, bedTile, bedY, BEDS, fishRoom, LAKE_ART, lakeShores, lakeThings, openWater, swimX } from './penLake';
import { generateChunk, residents, stepResidents } from './penWorld';

const run = (from: number, n: number) => Array.from({ length: n }, (_, i) => generateChunk(from + i));
const lake = run(56, 16), sea = run(112, 32), all = [...lake, ...sea];
describe('the water below the ground', () => {
  it('has art for every region with water, and banks only where it meets the land', () => {
    for (let r = 0; r < 16; r++) expect(r in LAKE_ART, `region ${r}`).toBe(generateChunk(r * 8).water);
    for (const [water, n] of [[lake, 16], [sea, 32]] as const) {
      expect(water.map((c) => Object.keys(lakeShores(c)).join())).toEqual(['left', ...Array(n - 2).fill(''), 'right']);
      expect(openWater(water[0])).toEqual([BANK_LINE, 256]);
      expect(openWater(water[n - 1])).toEqual([0, 256 - BANK_LINE]);
    }
    expect(openWater(generateChunk(20))).toEqual([0, 256]);
  });
  it('knows where the bed drawn in each atlas is', async () => {
    for (const [r, { rects, beds }] of Object.entries(LAKE_ART)) {
      const { data, info } = await sharp(`public/assets/lakebank/r${r.padStart(2, '0')}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      for (const [k, [x, y, w, h]] of Object.entries(rects)) expect(x + w <= info.width && y + h <= info.height, r + k).toBe(true);
      for (let a = 0; a < BEDS; a++) for (let x = 0; x < BED_W; x++) {
        const [sx, sy] = rects['bed_' + a], top = parseInt(beds[a][x], 36), solid = (y: number) => data[((sy + y) * info.width + sx + x) * 4 + 3];
        expect(solid(top) && (!top || !solid(top - 1)), `r${r} bed_${a} at ${x}`).toBeTruthy();
      }
    }
  });
  it('runs on without a step from tile to tile, chunk to chunk and region to region', () => {
    for (let k = 0; k < 42; k++) expect(bedTile(k)).not.toBe(bedTile(k + 1));
    for (const water of [lake, sea]) for (let i = 0; i < water.length - 1; i++) expect(Math.abs(bedY(water[i], 255) - bedY(water[i + 1], 0)), `chunk ${water[i].id}`).toBeLessThanOrEqual(3);
    expect(bedAt(lake[0], 0).col).toBe(0);
    expect(bedAt(lake[7], 255).col).toBe(BED_W - 1);
  });
  it('lays things on the bed, clear of the banks and of every burrow door', () => {
    for (const c of all) {
      const doors = c.marine ? [] : [...c.entrances, ...warrenWorks(c).flatMap((w) => w.surface ?? [])], things = lakeThings(c, doors), [lo, hi] = openWater(c);
      expect(lakeThings(c, doors)).toEqual(things);
      for (const t of things) {
        const rect = LAKE_ART[c.region].rects[t.art];
        expect(rect, `${t.art} in region ${c.region}`).toBeDefined();
        const [, , w, h, px, py] = rect;
        expect(t.x - px).toBeGreaterThanOrEqual(lo ? lo - 2 : 0);
        expect(t.x - px + w).toBeLessThanOrEqual(hi < 256 ? hi + 2 : 256);
        for (const d of doors) expect(Math.abs(d.x - t.x)).toBeGreaterThan(20);
        expect(t.y - py + h).toBeLessThan(BED_TOP + 18);
      }
    }
  });
  it('knows how far a fish may go before a bank', () => {
    const lo = 56 * 256 + BANK_LINE + 28, hi = 72 * 256 - BANK_LINE - 28;
    expect(fishRoom(56 * 256 + 50, 300)).toEqual([lo, 56 * 256 + 350]);
    expect(fishRoom(72 * 256 - 60, 900)).toEqual([72 * 256 - 960, hi]);
    expect(fishRoom(60 * 256, 300)).toEqual([60 * 256 - 300, 60 * 256 + 300]);
    expect(fishRoom(64 * 256, 9000)).toEqual([lo, hi]);
    expect(fishRoom(128 * 256, 400)).toEqual([128 * 256 - 400, 128 * 256 + 400]);   // (the sea goes on round the end of the valley)
  });
  it('keeps the fish between the banks', () => {
    expect(swimX(lake[5], 100)).toBe(100);
    for (const c of [lake[0], lake[15], sea[0], sea[31]]) {
      const [lo, hi] = openWater(c), fish = residents(c);
      for (let k = 0; k < 4000; k++) {
        stepResidents(c, fish, k % 2000 > 1000, .05);
        for (const a of fish) if (a.shelter === 'water') { expect(a.x).toBeGreaterThan(lo + 20); expect(a.x).toBeLessThan(hi - 20); }
      }
    }
  });
});
