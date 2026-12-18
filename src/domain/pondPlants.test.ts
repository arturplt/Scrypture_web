import { describe, expect, it } from 'vitest';
import ponds from '../../public/assets/ponds/ponds.json';
import { PLANT_NAMES } from './flora/generate';
import { pondPlants } from './pondPlants';
import { shoreAnchor, waterColumn, type PondData } from './pondShore';

const d = ponds as unknown as PondData;
describe('pond plants', () => {
  it('is the same every time, and only in the fresh-water regions', () => {
    for (let r = 0; r < 16; r++) expect(pondPlants(r)).toEqual(pondPlants(r));
    expect([0, 1, 2, 3, 4, 12, 13, 14, 15].every(r => pondPlants(r).length === 0)).toBe(true);
    expect(pondPlants(7).length).toBe(9);
    expect(pondPlants(10).every(p => p.species === 'reedmace')).toBe(true);
  });
  it('uses known species, sensible numbers and puts each kind where it belongs, far ones first', () => {
    const order = ['far-bank', 'far-shallows', 'float', 'near-shallows', 'near-bank'];
    for (let r = 0; r < 16; r++) {
      let last = -1;
      for (const p of pondPlants(r)) {
        expect(PLANT_NAMES).toContain(p.species);
        expect(p.t).toBeGreaterThan(0.05); expect(p.t).toBeLessThan(0.95);
        expect(p.count).toBeGreaterThanOrEqual(2); expect(p.count).toBeLessThanOrEqual(5);
        if (p.species === 'white_water_lily') expect(p.kind).toBe('float');
        if (p.species === 'reedmace') expect(p.kind).toMatch(/shallows/);
        if (p.species === 'yellow_flag_iris') expect(p.kind).toMatch(/bank/);
        const o = order.indexOf(p.kind); expect(o).toBeGreaterThanOrEqual(last); last = o;
      }
    }
  });
  it('always has a shore anchor on the pond picture for every plant', () => {
    for (let r = 0; r < 16; r++) for (const p of pondPlants(r)) {
      const a = shoreAnchor(d, r, p.kind, p.t)!;
      expect(a).not.toBeNull(); expect(waterColumn(d, r, a.x)).not.toBeNull();
    }
  });
  it('does not put the same clump on top of another of its kind', () => {
    for (let r = 5; r <= 8; r++) {
      const by = new Map<string, number[]>();
      for (const p of pondPlants(r)) by.set(p.species + p.kind, [...(by.get(p.species + p.kind) ?? []), p.t]);
      for (const ts of by.values()) { const s = [...ts].sort((a, b) => a - b); for (let i = 1; i < s.length; i++) expect(s[i] - s[i - 1]).toBeGreaterThan(0.02); }
    }
  });
});
