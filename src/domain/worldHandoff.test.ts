import { describe, expect, it } from 'vitest';
import { setHandoff, takeHandoff } from './worldHandoff';

describe('the handoff between the planet and its moon', () => {
  it('is kept under the id of the world being opened and taken once', () => {
    setHandoff('moon1', { days: 3, fuel: 2, r: [1, 2, 3], v: [4, 5, 6], fwd: [1, 0, 0], top: [0, 0, 1], wing: [0, 1, 0], t0: 180, spinHold: 0, from: 'p' });
    const h = takeHandoff('moon1'); expect(h?.fuel).toBe(2); expect(h?.v).toEqual([4, 5, 6]);
    expect(takeHandoff('moon1')).toBeNull(); expect(takeHandoff('other')).toBeNull();
  });
});
