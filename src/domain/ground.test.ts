import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { groundAtlas, groundBlend, groundRegion, groundRegions } from './ground';
import { VALE_REGIONS } from './vale';
import { regionMiddle, VALLEY_PW } from './valley';
import { PACK, packed } from '../ui/penWorkerProto';

describe('Vale ground', () => {
  it('selects all four strips at each destination across the world seam', () => {
    expect(groundRegions).toHaveLength(VALE_REGIONS.length);
    VALE_REGIONS.forEach((name, i) => {
      const region = groundRegions[i];
      expect(region.name.replace(/ /g, '').toLowerCase()).toBe(name.toLowerCase());
      for (const depth of [0, 0.33, 0.67, 1]) {
        expect(groundRegion(regionMiddle(i) - VALLEY_PW, depth)).toBe(region);
      }
    });
    expect(groundRegions[VALE_REGIONS.indexOf('iceFields')]).toMatchObject({kind: 'ice', sway: false});
    expect(packed).toHaveLength(PACK);
    expect(packed.slice(15)).toEqual(['tileY', 'swayKind', 'world', 'ppw', 'extra']);
  });

  it('packs 64 distinct native strips into the renderer atlas without cropping', async () => {
    const atlas = sharp('public' + groundAtlas);
    const seen = new Set<string>();
    for (const region of groundRegions) {
      expect(region.tiles.map(t => t.rect.slice(2))).toEqual([[155,9],[160,15],[155,21],[173,26]]);
      for (const {file, rect: [left, top, width, height]} of region.tiles) {
        const pixels = await sharp('public/assets/ground/' + file).raw().toBuffer();
        const tile = await atlas.clone().extract({left, top, width, height}).raw().toBuffer();
        expect(tile.equals(pixels), file).toBe(true);
        seen.add(pixels.toString('base64'));
      }
    }
    expect(seen.size).toBe(64);
  });

  it('blends the neighbour in near a boundary, half and half on it, and not at all in the middle', () => {
    const edge = 8 * 5;   // the start of region 5
    expect(groundBlend(edge + 4, 0.5)).toEqual({ region: 5, other: 5, mix: 0 });
    const just = groundBlend(edge + 0.001, 0.5), before = groundBlend(edge - 0.001, 0.5);
    expect(just.region).toBe(5); expect(just.other).toBe(4); expect(just.mix).toBeCloseTo(0.5, 1);
    expect(before.region).toBe(4); expect(before.other).toBe(5); expect(before.mix).toBeCloseTo(0.5, 1);
    expect(groundBlend(edge + 0.2, 0.5).mix).toBeLessThan(just.mix);
  });
});
