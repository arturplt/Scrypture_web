import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import valeRaw from '../../public/assets/catalog/vale.json?raw';
import studioRaw from '../../public/assets/catalog/studio.json?raw';
import worldRaw from '../../public/assets/catalog/world.json?raw';
import { sanitizeValley } from './valley';
import { buildCatalog, lodUrl, CATEGORIES, type StudioShelfJson, type ValeShelfJson, type WorldShelfJson } from './catalog';

const world = JSON.parse(worldRaw) as WorldShelfJson;
const catalog = buildCatalog(JSON.parse(valeRaw) as ValeShelfJson, JSON.parse(studioRaw) as StudioShelfJson, undefined, [], undefined, world);
const mine = catalog.entries.filter(e => e.shelf === 'world');

describe('building from the shelves', () => {
  it('keeps what is built from every shelf when the save is read back (a shelf whose ids the save refused lost everything built from it)', () => {
    const shelves = new Map<string, string>();
    for (const e of catalog.entries) if (!shelves.has(e.shelf)) shelves.set(e.shelf, e.id);
    const livingRaw = JSON.parse(JSON.stringify({ entries: [{ id: 'lp1-FLW-003' }, { id: 'sv2-SKY-01-01' }] }));
    const ids = [...shelves.values(), ...livingRaw.entries.map((e: { id: string }) => e.id)];
    const v = sanitizeValley({ pos: 1, trip: 0, placed: ids.map((id, i) => ({ id: 'p' + i, entry: id, x: i, depth: 0.5, paid: {}, at: i })) });
    expect(v.placed.map(p => p.entry)).toEqual(ids);
    expect(sanitizeValley({ placed: [{ id: 'a', entry: 'x-nope', x: 1, depth: 0, at: 0 }] }).placed).toEqual([]);
  });
  it('is true of every id in every shelf\'s own file', () => {
    const files = import.meta.glob('../../public/assets/catalog/*.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const all: string[] = [];
    for (const [f, raw] of Object.entries(files)) if (!/pack2/.test(f)) for (const e of (JSON.parse(raw) as { entries: ({ id: string } | (string | number)[])[] }).entries) all.push(Array.isArray(e) ? String(e[0]) : e.id);
    expect(all.length).toBeGreaterThan(4500);
    const v = sanitizeValley({ placed: all.slice(0, 400).map((id, i) => ({ id: 'p' + i, entry: id, x: i, depth: 0.5, paid: {}, at: i })) });
    expect(v.placed.length).toBe(400);
    const bad = all.filter(id => sanitizeValley({ placed: [{ id: 'a', entry: id, x: 1, depth: 0.5, at: 0 }] }).placed.length === 0);
    expect(bad).toEqual([]);
  }, 60000);
});

describe('the World shelf', () => {
  it('has every object sprite of the Living World packs, once, with ids of its own', () => {
    expect(mine.length).toBe(world.entries.length);
    expect(mine.length).toBeGreaterThan(3000);
    expect(mine.every(e => e.id.startsWith('w-'))).toBe(true);
    expect(new Set(catalog.entries.map(e => e.id)).size).toBe(catalog.entries.length);
    for (const e of mine) {
      expect((CATEGORIES as readonly string[]).includes(e.category)).toBe(true);
      expect(Object.values(e.cost).some(n => (n ?? 0) > 0)).toBe(true);
      expect(e.rect[2]).toBeGreaterThan(0); expect(e.rect[3]).toBeGreaterThan(0);
      expect(e.pivot[0]).toBeGreaterThanOrEqual(0); expect(e.pivot[0]).toBeLessThan(e.rect[2]);
      expect(e.pivot[1]).toBeGreaterThanOrEqual(0); expect(e.pivot[1]).toBeLessThan(e.rect[3]);
    }
    const cats = new Set(mine.map(e => e.category)); for (const c of ['trees', 'plants', 'rocks', 'structure', 'buildings', 'lights', 'props']) expect(cats.has(c as never)).toBe(true);
  });
  it('points each sprite and its reduced versions inside the picture of its pack', async () => {
    const sizes = new Map<string, [number, number]>();
    const size = async (u: string) => { let s = sizes.get(u); if (!s) { const m = await sharp(`public${u}`).metadata(); s = [m.width!, m.height!]; sizes.set(u, s); } return s; };
    for (let i = 0; i < mine.length; i += 7) {   // (every seventh: each pack is hit, the check stays quick)
      const e = mine[i], page = catalog.pages.world[e.page];
      expect(page).toMatch(/\/terrain\/living\d\d\/albedo-0\.png$/);
      expect(catalog.normals.world[e.page]).toBe(page.replace('albedo-0', 'normal-0'));
      const [pw, ph] = await size(page);
      expect(e.rect[0] + e.rect[2]).toBeLessThanOrEqual(pw); expect(e.rect[1] + e.rect[3]).toBeLessThanOrEqual(ph);
      for (const tier of ['lod1', 'lod2'] as const) {
        const f = e[tier]!, u = lodUrl(catalog, e, tier, f), [lw, lh] = await size(u);
        expect(u).toContain(tier === 'lod1' ? 'albedo-1' : 'albedo-2');
        expect(f[1] + f[3]).toBeLessThanOrEqual(lw); expect(f[2] + f[4]).toBeLessThanOrEqual(lh);
      }
    }
  }, 60000);
  it('keeps the other shelves\' reduced pages where they were', () => {
    const v = catalog.entries.find(e => e.shelf === 'vale' && e.lod1)!;
    expect(lodUrl(catalog, v, 'lod1', v.lod1!)).toBe(`/assets/catalog/vale-lod1-${v.lod1![0]}.png`);
  });
});
