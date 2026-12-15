import { describe, expect, it } from 'vitest';
import { EGG_H, EGG_W, eggPixels, type EggState } from './egg';

const opaque = (px: Uint8ClampedArray) => { let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i]) n++; return n; };

describe('eggPixels', () => {
  it('draws an egg of the right size, whole until it hatches', () => {
    const still = eggPixels(0);
    expect(still.length).toBe(EGG_W * EGG_H * 4);
    expect(opaque(still)).toBeGreaterThan(EGG_W * EGG_H * 0.6);
    expect(opaque(eggPixels(4))).toBe(opaque(still));
  });
  it('each knock changes it, and the open shell has lost its top', () => {
    const all = ([0, 1, 2, 3, 4, 5] as EggState[]).map(s => eggPixels(s).join());
    expect(new Set([all[0], all[1], all[3], all[4], all[5]]).size).toBe(5);
    expect(opaque(eggPixels(5))).toBeLessThan(opaque(eggPixels(0)) * 0.7);
  });
});
