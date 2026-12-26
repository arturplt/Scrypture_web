import { describe, expect, it } from 'vitest';
import { FISHING, FISH_KINDS } from './fishingBook';

const files = new Set(Object.keys(import.meta.glob('../../public/assets/fishing-book/*.png', { query: '?url' })).map(f => f.split('/').pop()));
describe('fishing book', () => {
  it('lists 136 items once each, in known kinds, with the expected strips', () => {
    expect(FISHING.length).toBe(136);
    for (const f of FISHING.filter(item => item.id.startsWith("FISH-"))) expect(files.has(`${f.id}-L2.png`)).toBe(true);
    expect(new Set(FISHING.map(x => x.id)).size).toBe(136);
    for (const x of FISHING) { expect(FISH_KINDS).toContain(x.kind); expect(x.n).toBeGreaterThan(0); expect(files.has(`${x.id}-L0.png`) && files.has(`${x.id}-L1.png`)).toBe(true); }
  });
});
