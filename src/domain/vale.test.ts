import { describe, expect, it } from 'vitest';
import valeRaw from '../../public/assets/vale/vale.json?raw';
import { VALE_GROUND, VALE_REGIONS, VALE_REGION_COUNT, VALE_ROWS, valeUrls } from './vale';
import { sanitizePen } from './penSettings';

const built = JSON.parse(valeRaw) as { height: number; regions: { id: string; name: string; ground: number }[] };

describe('Long Vale backdrops', () => {
  it('matches the pictures the build script wrote', () => {
    expect(built.regions).toHaveLength(VALE_REGION_COUNT);
    expect(VALE_REGIONS).toHaveLength(VALE_REGION_COUNT);
    expect(built.height).toBe(VALE_ROWS);
    expect(Math.max(...built.regions.map(r => r.ground))).toBe(VALE_GROUND);
    built.regions.forEach((r, i) => {
      expect(valeUrls(i).ranges).toBe(`/assets/vale/${r.id}_ranges.png`);
      expect(r.name.replace(/\s/g, '').toLowerCase()).toBe(VALE_REGIONS[i].toLowerCase());
    });
    expect(valeUrls(3, false).land).toBe('/assets/vale/r03_land_wild.png');
  });
  it('keeps a backdrop only when it is a region', () => {
    expect(sanitizePen({}).backdrop).toBeUndefined();
    expect(sanitizePen({ backdrop: 5 }).backdrop).toBe(5);
    for (const bad of [-1, 16, 2.5, '3', null]) expect(sanitizePen({ backdrop: bad }).backdrop).toBeUndefined();
    expect(sanitizePen({ valeBuildings: false }).valeBuildings).toBe(false);
    expect(sanitizePen({ valeBuildings: 'no' }).valeBuildings).toBeUndefined();
  });
});
