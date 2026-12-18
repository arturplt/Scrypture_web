import { describe, expect, it } from 'vitest';
import { ByteLru } from './byteLru';

describe('byte LRU', () => {
  it('drops the least recently used first, only until it fits', () => {
    const l = new ByteLru<string>(100, 0);
    for (const [k, t] of [['a', 0], ['b', 1], ['c', 2]] as const) { l.touch(k, t); l.size(k, 40); }
    expect(l.bytes).toBe(120);
    l.touch('a', 3);                          // a is now the newest
    expect(l.evict(10)).toEqual(['b']);       // 120 -> 80: only one goes
    expect(l.bytes).toBe(80); expect(l.has('b')).toBe(false); expect(l.has('a')).toBe(true);
    expect(l.evict(10)).toEqual([]);
  });
  it('never drops what was used within the pin window, even over budget', () => {
    const l = new ByteLru<string>(10, 1500);
    l.touch('a', 0); l.size('a', 50); l.touch('b', 1000); l.size('b', 50);
    expect(l.evict(1200)).toEqual([]);        // both too recent
    expect(l.evict(1600)).toEqual(['a']);     // a is old enough; then it fits as far as it can: b is still pinned
    expect(l.evict(3000)).toEqual(['b']);
  });
  it('counts a size once and handles keys with no size yet and deletes', () => {
    const l = new ByteLru<number>(1000, 0);
    l.touch(1, 0); expect(l.bytes).toBe(0);
    l.size(1, 300); l.size(1, 500); expect(l.bytes).toBe(500);
    l.size(99, 5); expect(l.bytes).toBe(500);   // (unknown key: ignored)
    l.delete(1); expect(l.bytes).toBe(0); expect(l.count).toBe(0);
  });
  it('is stable under a long random run: the total always equals the sum, and a pinned key survives', () => {
    const l = new ByteLru<number>(5000, 100); let s = 7; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const live = new Map<number, number>();
    for (let t = 0; t < 3000; t++) {
      const k = Math.floor(r() * 80), b = 100 + Math.floor(r() * 400);
      l.touch(k, t); if (!live.has(k)) { l.size(k, b); live.set(k, b); }
      for (const d of l.evict(t)) { live.delete(d); }
      expect(l.has(k)).toBe(true);                                   // (just used: pinned)
      expect(l.bytes).toBe([...live.values()].reduce((a, v) => a + v, 0));
    }
    expect(l.bytes).toBeLessThanOrEqual(5000 + 100 * 500);            // (over budget only by what the pin window holds)
  });
});
