import { describe, expect, it } from 'vitest';
import { drift, moving, SEA_ROWS, SEA_TOP, shoreOf, WAVE_STEP } from './penWaves';

describe('the moving sea', () => {
  it('never leaves a gap between two rows of waves, however they rock', () => {
    for (let t = 0; t < 30; t += .05) for (let k = 0; k < 9; k++) expect(drift(k + 1, t).y - (k ? drift(k, t).y : 0) + WAVE_STEP).toBeLessThanOrEqual(SEA_ROWS - SEA_TOP);
  });
  it('keeps still where time does', () => expect(drift(4, 12.5)).toEqual(drift(4, 12.5)));
  it('gives way to the shore a little at a time', () => {
    const share = (at: number) => { let n = 0; for (let x = 0; x < 80; x += 2) for (let y = 0; y < 80; y += 2) n += +moving(at, x, y); return n / 1600; };
    expect(share(.1)).toBe(1);
    expect(share(.65)).toBeGreaterThan(.35); expect(share(.65)).toBeLessThan(.65);
    expect(share(1)).toBeLessThan(.02);
    expect([shoreOf(7, 120, 7), shoreOf(120, 120, 7), shoreOf(3, 120, 7)]).toEqual([1, -1, 0]);
  });
});
