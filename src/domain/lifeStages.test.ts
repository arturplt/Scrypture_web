import { describe, expect, it } from 'vitest';
import { LIFE_STAGES, STAGE_KINDS } from './lifeStages';

const files = new Set(Object.keys(import.meta.glob('../../public/assets/life-stages/*.png', { query: '?url' })).map(f => f.split('/').pop()));
describe('life stages', () => {
  it('has 80 sequences of 4 or 5 labelled steps, each with both strips', () => {
    expect(LIFE_STAGES.length).toBe(80);
    expect(new Set(LIFE_STAGES.map(s => s.id)).size).toBe(80);
    for (const s of LIFE_STAGES) {
      expect(STAGE_KINDS).toContain(s.kind);
      expect([4, 5]).toContain(s.steps.length);
      expect(files.has(`${s.id}-L0.png`) && files.has(`${s.id}-L1.png`)).toBe(true);
    }
  });
});
