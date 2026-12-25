import { expect, it } from 'vitest';
import { DISCS, innerDisc, spun } from './penDeepCore';

it('turns every smaller disc faster in the same direction', () => {
  expect(DISCS[0]).toBe(512);
  expect(spun(0, 60)).toBeCloseTo(2 * Math.PI);
  for (let k = 1; k < DISCS.length; k++) {
    expect(DISCS[k]).toBeLessThan(DISCS[k - 1]);
    expect(spun(k, 1)).toBeGreaterThan(spun(k - 1, 1));
    expect(spun(k, 0)).toBe(0);
  }
});

it('leaves two pixels of overlap under each rotating rim and no holes in the centre', () => {
  const lit = new Uint8ClampedArray(288 * 1728 * 4).fill(180);
  DISCS.forEach((r, k) => {
    const disc = innerDisc({ w: 288, lit, glow: lit }, k);
    const inner = Math.max(0, (DISCS[k + 1] ?? 0) - 2);
    expect(disc.length).toBe(4 * r * r);
    for (let y = 0; y < 2 * r; y++) for (let x = 0; x < 2 * r; x++) {
      const d2 = (x - r + .5) ** 2 + (y - r + .5) ** 2;
      if (d2 < inner ** 2) continue;
      const alpha = disc[y * 2 * r + x] >>> 24;
      if (alpha !== (d2 > r ** 2 ? 0 : 255)) throw new Error('Bad disc coverage ' + k + ' at ' + x + ',' + y);
    }
  });
}, 20000);
