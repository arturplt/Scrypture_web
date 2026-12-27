import vale from '../../public/assets/catalog/vale.json';
import { describe, expect, it } from 'vitest';
import type { CatalogEntry } from './catalog';
import { SCATTER_GROUPS, placeScatter, scatterDefault, scatterGroup, scatterView, type ScatterSprite } from './farScatter';
import { FAR_DEFAULT, farBlend, shapeView } from './farView';
import { makePixels } from './pixeledit';
import { VALE_GROUND, VALE_REGION_COUNT } from './vale';

const box = (group: ScatterSprite['group'], w: number, h: number): ScatterSprite => ({ id: group, group, tiers: [1, 2].map(scale => { const art = makePixels(w * scale, h * scale); art.data.fill(255); return { scale, art, foot: [w * scale / 2, h * scale] as const }; }) });
const sprites = SCATTER_GROUPS.map((g, k) => box(g, 10 + k * 2, 12 + k));

describe('things scattered over a far view', () => {
  it('every group has small sprites in the catalog', () => {
    const { entries } = vale as unknown as { entries: (CatalogEntry & { cat: string })[] };
    const groups = entries.map(e => scatterGroup({ ...e, shelf: 'vale', category: e.cat as CatalogEntry['category'] }));
    for (const g of SCATTER_GROUPS) expect(groups.filter(x => x === g).length, g).toBeGreaterThan(1);
  });
  it('stands everything whole on the hills, clear of the ends, the same way each time', () => {
    for (const kind of ['ranges', 'land'] as const) {
      const view = shapeView(kind, FAR_DEFAULT[kind]), s = { ...scatterDefault(5, kind), groups: [...SCATTER_GROUPS], many: 80 }, spots = placeScatter(kind, view, s, sprites);
      expect(spots.length).toBeGreaterThan(10);
      for (const p of spots) {
        const w = p.sprite.tiers[0].art.width * p.scale, h = p.sprite.tiers[0].art.height * p.scale;
        expect(p.x - w / 2).toBeGreaterThanOrEqual(farBlend(kind)); expect(p.x + w / 2).toBeLessThanOrEqual(view.width - farBlend(kind));
        expect(p.y - h).toBeGreaterThanOrEqual(1); expect(p.y).toBeLessThanOrEqual(VALE_GROUND);
      }
      expect(scatterView(kind, view, s, sprites).data).toEqual(scatterView(kind, view, s, sprites).data);
      expect(scatterView(kind, view, { ...s, seed: 2 }, sprites).data).not.toEqual(scatterView(kind, view, s, sprites).data);
    }
  });
  it('nothing chosen, or none wanted, changes nothing; more means more', () => {
    const view = shapeView('land', FAR_DEFAULT.land), s = scatterDefault(5, 'land');
    expect(scatterView('land', view, { ...s, groups: [] }, sprites).data).toEqual(view.data);
    expect(placeScatter('land', view, { ...s, many: 0 }, sprites)).toEqual([]);
    expect(placeScatter('land', view, { ...s, many: 90 }, sprites).length).toBeGreaterThan(placeScatter('land', view, { ...s, many: 20 }, sprites).length);
    for (let r = 0; r < VALE_REGION_COUNT; r++) expect(scatterDefault(r, 'land').groups.length).toBeGreaterThan(0);
  });
});
