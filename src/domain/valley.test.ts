import { describe, expect, it } from 'vitest';
import layoutRaw from '../../public/assets/vale/valley.json?raw';
import valeRaw from '../../public/assets/catalog/vale.json?raw';
import { emptyValley, greenAt, groundAt, groundFilter, mergeValley, regionAt, sanitizeValley, shortOf, valleyDelta, wrapValley, REGION_PW, VALLEY_PW, type ValleyLayout } from './valley';

const layout = JSON.parse(layoutRaw) as ValleyLayout;
const vale = JSON.parse(valeRaw) as { entries: { id: string }[] };

describe('the valley loop', () => {
  it('wraps positions and measures the short way round', () => {
    expect(wrapValley(-1)).toBe(VALLEY_PW - 1);
    expect(wrapValley(VALLEY_PW + 2)).toBe(2);
    expect(valleyDelta(1, VALLEY_PW - 1)).toBe(2);
    expect(valleyDelta(VALLEY_PW - 1, 1)).toBe(-2);
  });
  it('finds the region and how far across it', () => {
    expect(regionAt(0)).toEqual({ region: 0, across: 0 });
    expect(regionAt(5 * REGION_PW + REGION_PW / 2)).toEqual({ region: 5, across: 0.5 });
    expect(regionAt(-0.5 * REGION_PW).region).toBe(15);
  });
  it('lets the oaks grow only in the green regions, fading across a border', () => {
    expect(greenAt(5.5 * REGION_PW)).toBe(1);
    expect(greenAt(2.5 * REGION_PW)).toBe(0);
    expect(greenAt(5 * REGION_PW)).toBeCloseTo(0.5);
    expect(greenAt(10 * REGION_PW)).toBeCloseTo(0.5);
  });
  it('keeps the meadow green and colours the desert', () => {
    expect(groundAt(5.5 * REGION_PW)[3]).toBe(0);
    expect(groundFilter(5.5 * REGION_PW)).toBe('none');
    expect(groundAt(2.5 * REGION_PW)[3]).toBeGreaterThan(0.5);
    expect(groundFilter(13.5 * REGION_PW)).toMatch(/brightness/);
  });
});

describe('the layout', () => {
  it('has flora along every region and 64 stops, all drawn from the catalog', () => {
    const ids = new Set(vale.entries.map(e => e.id));
    expect(layout.stops).toHaveLength(64);
    for (let r = 0; r < 16; r++) expect(layout.flora.some(f => f[0] >= r * REGION_PW && f[0] < (r + 1) * REGION_PW)).toBe(true);
    for (const f of layout.flora) { expect(ids.has(f[2])).toBe(true); expect(f[1]).toBeGreaterThanOrEqual(0); expect(f[1]).toBeLessThanOrEqual(1); expect(f[0]).toBeLessThan(VALLEY_PW); }
  });
});

describe('the save', () => {
  it('cleans what it is given', () => {
    expect(sanitizeValley(null)).toEqual(emptyValley());
    const v = sanitizeValley({ pos: -3, trip: 2, placed: [
      { id: 'a', entry: 'v-cottage', x: 130, depth: 2, paid: { stick: 3, stone: -1, gold: 4 }, at: 5 },
      { id: 'a', entry: 'v-cottage', x: 1, depth: 0, paid: {}, at: 6 },   // (the same id again)
      { id: 't', entry: 't-belfry', x: 5, depth: 0.4, paid: {}, at: 7 },   // (a Tales thing)
      { id: 'q', entry: 'q-nothing', x: 5, depth: 0.4, paid: {}, at: 7 },   // (no shelf of that name)
      { id: 'b', entry: '../x', x: 1, depth: 0, paid: {} },
      { id: 'c', entry: 's-PRP-01-01', x: NaN, depth: 0, paid: {} },
    ] });
    expect(v.pos).toBe(VALLEY_PW - 3);
    expect(v.trip).toBe(2);
    expect(v.placed).toEqual([{ id: 'a', entry: 'v-cottage', x: 2, depth: 1, paid: { stick: 3 }, at: 5 }, { id: 't', entry: 't-belfry', x: 5, depth: 0.4, paid: {}, at: 7 }]);
  });
  it('merges what is built on either side, unless it was taken away', () => {
    const a = { ...emptyValley(), pos: 3, placed: [{ id: 'x', entry: 'v-cottage', x: 1, depth: 0.1, paid: {}, at: 1 }, { id: 'y', entry: 'v-cottage', x: 2, depth: 0.1, paid: {}, at: 1 }] };
    const b = { ...emptyValley(), pos: 9, placed: [{ id: 'x', entry: 'v-cottage', x: 5, depth: 0.1, paid: {}, at: 2 }, { id: 'z', entry: 'v-cottage', x: 3, depth: 0.1, paid: {}, at: 1 }] };
    const m = mergeValley(a, b, new Set(['y']));
    expect(m.pos).toBe(3);
    expect(m.placed.map(p => [p.id, p.x]).sort()).toEqual([['x', 5], ['z', 3]]);
  });
  it('says what the bag is short of', () => {
    expect(shortOf({ stick: 3, stone: 1 }, { stick: 5, stone: 0 })).toEqual({ stone: 1 });
    expect(shortOf({ stick: 3 }, { stick: 3 })).toEqual({});
  });
});
