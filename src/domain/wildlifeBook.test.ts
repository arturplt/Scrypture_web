import { describe, expect, it } from 'vitest';
import { WILDLIFE, WILD_CATEGORIES } from './wildlifeBook';

const files = new Set(Object.keys(import.meta.glob('../../public/assets/wildlife-book/*.png', { eager: false, query: '?url' })).map(f => f.split('/').pop()));

describe('wildlife book', () => {
  it('lists every animal once, with a name, a category and both clips', () => {
    expect(WILDLIFE.length).toBe(142);
    expect(new Set(WILDLIFE.map(a => a.id)).size).toBe(WILDLIFE.length);
    for (const a of WILDLIFE) {
      expect(a.name.length).toBeGreaterThan(1);
      expect(WILD_CATEGORIES).toContain(a.category);
      for (const c of [a.clips.walk, a.clips.run]) { expect(c.n).toBeGreaterThan(1); expect(c.fps).toBeGreaterThan(0); }
    }
  });
  it('has a strip file for each clip and level', () => {
    for (const a of WILDLIFE) for (const k of ['walk', 'run'] as const) for (const l of [0, 1, 2]) expect(files.has(`${a.id}-${k}-L${l}.png`)).toBe(true);
  });
  it('has a four-pose study strip for every animal that lists one', () => {
    expect(WILDLIFE.filter(a => a.poses).length).toBe(142);
    for (const a of WILDLIFE) if (a.poses) { expect(a.poses.labels.length).toBe(4); for (const l of [0, 1, 2]) expect(files.has(`${a.id}-poses-L${l}.png`)).toBe(true); }
  });
});
