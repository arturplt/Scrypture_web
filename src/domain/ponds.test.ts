import { describe, expect, it } from 'vitest';
import { visiblePonds } from './ponds';
import { regionMiddle, VALLEY_PW } from './valley';
import { VALE_REGIONS } from './vale';
import manifest from '../../public/assets/ponds/ponds.json?raw';

describe('pond placements', () => {
  it('shows the correct pond at every map destination, including the starting meadow', () => {
    const regions = JSON.parse(manifest).regions;
    expect(regions.length).toBe(VALE_REGIONS.length);
    VALE_REGIONS.forEach((_, region) => {
      const [p] = visiblePonds(regionMiddle(region) * 360 - 360, 720, 360);
      expect(p.region).toBe(region);
      expect(p.url).toBe('/assets/ponds/' + regions[region].id + '.png');
      expect(Math.abs(p.x + p.width / 2 - 360)).toBeLessThanOrEqual(0.5);
    });
  });
  it('keeps ponds anchored when a strip is repainted and when the world wraps', () => {
    const ppw = 255.75;
    const view = visiblePonds(-1300, 2600, ppw);
    expect(view.map(p => p.region)).toEqual([15, 0]);
    expect(visiblePonds(VALLEY_PW * ppw - 1300, 2600, ppw)).toEqual(view);
    expect(visiblePonds(-1297, 2600, ppw)).toEqual(view.map(p => ({ ...p, x: p.x - 3 })));
    expect(visiblePonds(-120, 240, ppw)).toEqual([]);
    expect(visiblePonds(0, 500, 0)).toEqual([]);
  });
});
