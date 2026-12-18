import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import valeRaw from '../../public/assets/catalog/vale.json?raw';
import studioRaw from '../../public/assets/catalog/studio.json?raw';
import faunaRaw from '../../public/assets/catalog/fauna.json?raw';
import { buildCatalog, lodUrl, type FaunaShelfJson, type StudioShelfJson, type ValeShelfJson } from './catalog';
import { WILDLIFE } from './wildlifeBook';

const fauna = JSON.parse(faunaRaw) as FaunaShelfJson;
const catalog = buildCatalog(JSON.parse(valeRaw) as ValeShelfJson, JSON.parse(studioRaw) as StudioShelfJson, undefined, [], undefined, undefined, fauna);
const mine = catalog.entries.filter(e => e.shelf === 'fauna');

describe('the Animals shelf', () => {
  it('has a figure of every reviewed bird, butterfly and moth and every animal of the wildlife book, each once', () => {
    expect(mine.length).toBe(99 + WILDLIFE.length);
    for (const a of WILDLIFE) expect(catalog.byId.get('f-' + a.id)?.name).toBe(a.name);
    expect(new Set(catalog.entries.map(e => e.id)).size).toBe(catalog.entries.length);
    for (const e of mine) {
      expect(e.id.startsWith('f-') && e.category === 'friends').toBe(true);
      expect(Object.values(e.cost).some(n => (n ?? 0) > 0)).toBe(true);
      expect(e.pivot[0]).toBeLessThan(e.rect[2]); expect(e.pivot[1]).toBeLessThan(e.rect[3]);
    }
  });
  it('keeps every figure, and its reduced versions, inside its pictures; only the reviewed ones have normal maps', async () => {
    const sizes = new Map<string, [number, number]>();
    const size = async (u: string) => { let s = sizes.get(u); if (!s) { const m = await sharp(`public${u}`).metadata(); s = [m.width!, m.height!]; sizes.set(u, s); } return s; };
    for (const e of mine) {
      const [pw, ph] = await size(catalog.pages.fauna[e.page]);
      expect(e.rect[0] + e.rect[2]).toBeLessThanOrEqual(pw); expect(e.rect[1] + e.rect[3]).toBeLessThanOrEqual(ph);
      const reviewed = !e.id.startsWith('f-ACT-');
      expect(!!catalog.normals.fauna[e.page]).toBe(reviewed);
      if (reviewed) await size(catalog.normals.fauna[e.page]!);
      for (const tier of ['lod1', 'lod2'] as const) {
        const f = e[tier]; if (!f) { expect(tier === 'lod2' && !reviewed).toBe(true); continue; }
        const [lw, lh] = await size(lodUrl(catalog, e, tier, f));
        expect(f[1] + f[3]).toBeLessThanOrEqual(lw); expect(f[2] + f[4]).toBeLessThanOrEqual(lh);
      }
    }
  }, 60000);
});
