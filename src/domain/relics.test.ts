import { describe, expect, it } from 'vitest';
import { relicsIn, relicInCell, relicEvents, kindsFound, RELIC_KINDS, RELIC_CELL } from './relics';
import { setCubeSize, CUBE_N } from './cube';

describe('moon relics', () => {
  it('lie in fixed places from the seed, one kind each, and the same rectangle gives the same list', () => {
    setCubeSize(CUBE_N);
    const a = relicsIn(77, -800, -800, 800, 800), b = relicsIn(77, -800, -800, 800, 800), c = relicsIn(78, -800, -800, 800, 800);
    expect(a.length).toBeGreaterThan(40); expect(b).toEqual(a); expect(c).not.toEqual(a);
    for (const r of a) { expect(RELIC_KINDS[r.kind].id).toBe(r.id.split(':')[0]); expect(r.x).toBeGreaterThanOrEqual(-800 - RELIC_CELL); }
    expect(new Set(a.map(r => r.kind)).size).toBe(RELIC_KINDS.length);   // (every kind is somewhere on a patch this big)
    expect(relicInCell(77, 0, 0)).toEqual(relicInCell(77, 0, 0));
    setCubeSize(null);
  });
  it('counts kinds and gives the collection events', () => {
    expect(relicEvents([])).toEqual([]); expect(relicEvents(['flag:1,2'])).toEqual(['ev:moon_relic_1']);
    expect(relicEvents(['flag:1,2', 'flag:2,2', 'geode:3,3', 'coin:1,1', 'egg:0,0'])).toEqual(['ev:moon_relic_1', 'ev:moon_relic_5']);
    const all = RELIC_KINDS.map((k, i) => `${k.id}:${i},0`);
    expect(relicEvents(all)).toContain('ev:moon_relic_all'); expect(kindsFound(all).size).toBe(RELIC_KINDS.length);
  });
});
