import builtRaw from '../../public/assets/lepidoptera/species.json?raw';
import { describe, expect, it } from 'vitest';
import { LEPIDOPTERA, LEP_FACTS, lepCell } from './lepidoptera';

describe('lepidoptera', () => {
  it('matches the atlas the build script wrote, species for species', () => {
    const built = JSON.parse(builtRaw) as { id: string; name: string; scientificName: string; group: string }[];
    expect(LEPIDOPTERA.map(s => s.id)).toEqual(built.map(s => s.id));
    expect(LEPIDOPTERA.map(s => s.latin)).toEqual(built.map(s => s.scientificName));
    expect(LEPIDOPTERA.map(s => s.group)).toEqual(built.map(s => s.group));
  });
  it('has facts for every species', () => {
    for (const s of LEPIDOPTERA) { const f = LEP_FACTS[s.id]; expect(f, s.id).toBeTruthy(); expect(f.wingspanMm).toBeGreaterThan(20); expect(f.fact.length).toBeGreaterThan(20); }
  });
  it('finds every picture inside the 252 x 198 atlas', () => {
    for (const lod of [0, 1, 2] as const) for (let i = 0; i < 24; i++) for (const p of [0, 1] as const) {
      const [x, y, s] = lepCell(lod, i, p);
      expect(x + s).toBeLessThanOrEqual(252); expect(y + s).toBeLessThanOrEqual(198);
    }
    expect(lepCell(0, 0, 0)).toEqual([1, 1, 16]);
    expect(lepCell(1, 0, 0)).toEqual([(48 % 14) * 18 + 5, 3 * 18 + 5, 8]);
  });
});
