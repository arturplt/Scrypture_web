// @ts-expect-error no node types in this project
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DOORS, mirrored, OPENINGS, spanOf } from './penDoors';

describe('the doors in the houses\' pictures', () => {
  const entries = ['tales', 'vale'].flatMap((f) => JSON.parse(readFileSync(`public/assets/catalog/${f}.json`, 'utf8')).entries as { id: string; rect: number[] }[]);
  it('lie inside pictures that exist, and mirror back to themselves', () => {
    for (const [id, a] of Object.entries(DOORS)) {
      const e = entries.find((q) => q.id === id)!;
      expect(e, id).toBeTruthy();
      expect(a.x0).toBeGreaterThan(0); expect(a.x1).toBeLessThan(e.rect[2]); expect(a.y1).toBeLessThan(e.rect[3]);
      expect(mirrored(mirrored(a, e.rect[2]), e.rect[2])).toEqual(a);
      for (let y = 0; y <= a.y1 - a.y0; y++) { const [from, to] = spanOf(a, y); expect(from).toBeGreaterThanOrEqual(0); expect(to).toBeLessThanOrEqual(a.x1 - a.x0 + 1); expect(to).toBeGreaterThan(from); }
    }
    for (const [x0, x1, y0, y1] of Object.values(OPENINGS)) { expect(x1).toBeGreaterThan(x0); expect(y1).toBeGreaterThan(y0); expect(y1).toBeLessThan(96); }
  });
});
