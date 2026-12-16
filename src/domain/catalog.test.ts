import { describe, expect, it } from 'vitest';
import valeRaw from '../../public/assets/catalog/vale.json?raw';
import studioRaw from '../../public/assets/catalog/studio.json?raw';
import talesRaw from '../../public/assets/catalog/tales.json?raw';
import { buildCatalog, reducedTier, CATEGORIES, costOf, type StudioShelfJson, type TalesShelfJson, type ValeShelfJson } from './catalog';

const catalog = buildCatalog(JSON.parse(valeRaw) as ValeShelfJson, JSON.parse(studioRaw) as StudioShelfJson, JSON.parse(talesRaw) as TalesShelfJson);

describe('the catalog', () => {
  it('pairs the illustrated Vale pages with their normal maps', () => {
    expect(catalog.byId.get('v-logs')?.rect.slice(2)).toEqual([61, 38]);
    for (const e of catalog.entries.filter(x => x.shelf === 'vale')) {
      expect(catalog.normals.vale[e.page]).toBe(`/assets/catalog/vale-${e.page}-n.png`);
    }
  });
  it('keeps full artwork up close and uses smaller pages at distance', () => {
    for (const e of catalog.entries) {
      expect(reducedTier(e, 1)).toBeUndefined();
      if (e.shelf === 'tales') { expect(reducedTier(e, 0.25)).toBeUndefined(); continue; }
      expect(reducedTier(e, 0.5)).toBe('lod1');
      expect(reducedTier(e, 0.25)).toBe('lod2');
      expect(e.lod2?.slice(3)).toEqual(e.rect.slice(2).map(d => Math.ceil(d / 4)));
    }
  });
  it('has the Tales shelf: its friends, its buildings, and normal maps for the studio and the Tales', () => {
    const tales = catalog.entries.filter(e => e.shelf === 'tales');
    expect(tales.length).toBe(62);
    expect(tales.some(e => e.key === 'bobr')).toBe(false);
    expect(catalog.byId.get('t-fox')?.category).toBe('friends');
    expect(catalog.byId.get('t-fox')?.cost.berry).toBeGreaterThan(0);
    expect(catalog.byId.get('t-lantern')?.cost.moonrock).toBe(1);
    expect(catalog.normals.tales[0]).toBe('/assets/catalog/tales-0-n.png');
    for (const e of catalog.entries.filter(x => x.shelf === 'studio')) expect(catalog.normals.studio[e.page]).toMatch(/-n\.png$/);
  });
  it('has all shelves, every entry once, each with a picture and a cost', () => {
    const vale = catalog.entries.filter(e => e.shelf === 'vale'), studio = catalog.entries.filter(e => e.shelf === 'studio');
    expect(vale.length).toBeGreaterThan(150);
    expect(studio.length).toBe(736);
    expect(catalog.byId.size).toBe(catalog.entries.length);
    for (const e of catalog.entries) {
      expect(CATEGORIES).toContain(e.category);
      expect(e.rect[2]).toBeGreaterThan(0); expect(e.rect[3]).toBeGreaterThan(0);
      expect(catalog.pages[e.shelf][e.page]).toMatch(/^\/assets\/catalog\/.+\.png$/);
      const counts = Object.values(e.cost);
      expect(counts.length).toBeGreaterThan(0);
      for (const n of counts) { expect(Number.isInteger(n)).toBe(true); expect(n).toBeGreaterThanOrEqual(1); expect(n).toBeLessThanOrEqual(12); }
    }
  });
  it('has the Vale buildings, trees and lights in their categories', () => {
    expect(catalog.byId.get('v-cottage')?.category).toBe('buildings');
    expect(catalog.byId.get('v-oakCrown-1')?.category).toBe('trees');
    expect(catalog.byId.get('v-lamp')?.category).toBe('lights');
  });
  it('prices by material and size', () => {
    expect(costOf('wood', 20, 20)).toEqual({ stick: 1 });
    expect(costOf('stone', 100, 100)).toEqual({ stone: 12 });
    expect(costOf('building', 40, 40)).toEqual({ stick: 4, stone: 2, bcoin: 2 });
    expect(costOf('magic', 20, 20)).toEqual({ stone: 1, bcoin: 1, moonrock: 1 });
    expect(costOf('foliage', 20, 20, { name: 'Wildflowers · red' })).toEqual({ berry: 1 });
    expect(costOf('foliage', 20, 20)).toEqual({ hay: 1 });
    expect(costOf('glass', 20, 20, { emits: true })).toEqual({ bcoin: 1, moonrock: 1 });
  });
});
