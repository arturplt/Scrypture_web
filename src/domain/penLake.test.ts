import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { LAKE_RECTS } from '../ui/penLake';
import { warrenWorks } from './penColony';
import { BANK_LINE, BED_TOP, BED_W, BEDS, bedRow, bedTile, bedY, hasLake, lakeShores, lakeThings, openWater, swimX } from './penLake';
import { generateChunk, residents, stepResidents } from './penWorld';

const lake = Array.from({ length: 16 }, (_, i) => generateChunk(56 + i));
describe('the lake', () => {
  it('has a bank only where it meets the land, and none in the sea', () => {
    expect(lake.every(hasLake)).toBe(true);
    expect(lake.map((c) => Object.keys(lakeShores(c)).join())).toEqual(['left', ...Array(14).fill(''), 'right']);
    expect(lakeShores(generateChunk(0))).toEqual({});
    expect(openWater(lake[0])).toEqual([BANK_LINE, 256]);
    expect(openWater(lake[15])).toEqual([0, 256 - BANK_LINE]);
    expect(openWater(generateChunk(3))).toEqual([0, 256]);
  });
  it('knows where the bed drawn in the atlas is', async () => {
    const { data, info } = await sharp('public/assets/lakebank/atlas.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let a = 0; a < BEDS; a++) for (let x = 0; x < BED_W; x++) {
      const [sx, sy, w, h] = LAKE_RECTS['bed_' + a];
      expect([w, h]).toEqual([BED_W, 32]);
      let y = 0;
      while (y < h && !data[((sy + y) * info.width + sx + x) * 4 + 3]) y++;
      const above = bedRow(a, x) - y;   // (a pebble may stand a little proud of it)
      expect(above, `bed_${a} at ${x}`).toBeGreaterThanOrEqual(0);
      expect(above, `bed_${a} at ${x}`).toBeLessThanOrEqual(3);
    }
  });
  it('runs on without a step from tile to tile and chunk to chunk', () => {
    for (let k = 0; k < 90; k++) expect(bedTile(k)).not.toBe(bedTile(k + 1));
    for (let i = 0; i < 15; i++) expect(Math.abs(bedY(lake[i], 255) - bedY(lake[i + 1], 0))).toBeLessThanOrEqual(2);
  });
  it('lays things on the bed, clear of the banks and of every burrow door', () => {
    const seen = new Set<string>();
    for (const c of lake) {
      const doors = [...c.entrances, ...warrenWorks(c).flatMap((w) => w.surface ?? [])], things = lakeThings(c, doors), [lo, hi] = openWater(c);
      expect(lakeThings(c, doors)).toEqual(things);
      for (const t of things) {
        seen.add(t.art);
        const [, , w, h, px, py] = LAKE_RECTS[t.art];
        expect(t.x - px).toBeGreaterThanOrEqual(lo ? lo - 2 : 0);
        expect(t.x - px + w).toBeLessThanOrEqual(hi < 256 ? hi + 2 : 256);
        for (const d of doors) expect(Math.abs(d.x - t.x)).toBeGreaterThan(20);
        expect(t.y - py + h).toBeLessThan(BED_TOP + 16);
      }
    }
    expect(seen.size).toBe(12);
  });
  it('keeps the fish between the banks', () => {
    expect(swimX(lake[5], 100)).toBe(100);
    for (const c of [lake[0], lake[15]]) {
      const [lo, hi] = openWater(c), fish = residents(c);
      for (let k = 0; k < 4000; k++) {
        stepResidents(c, fish, k % 2000 > 1000, .05);
        for (const a of fish) if (a.shelter === 'water') { expect(a.x).toBeGreaterThan(lo + 20); expect(a.x).toBeLessThan(hi - 20); }
      }
    }
  });
});
