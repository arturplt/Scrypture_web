import { describe, expect, it } from 'vitest';
import { BOBR_AGES, BOBR_MOVES, bobrBox, bobrPixels, framesOf, type BobrAge } from './bobrModel';

const N = 96;
const solid = (d: Uint8ClampedArray, x: number, y: number) => d[(y * N + x) * 4 + 3] > 0;

describe.each([...BOBR_AGES.map(a => [a, false] as const), ['ancient', true] as [BobrAge, boolean]])('Bóbr in 3D, %s (night cloak: %s)', (age, star) => {
  it('is whole in his picture in every frame of every move', () => {
    const { left, top, w, h } = bobrBox(age);
    for (const move of BOBR_MOVES) for (let f = 0; f < framesOf(move); f++) {
      const { data } = bobrPixels(age, move, f, star);
      let inside = 0, outside = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (solid(data, x, y)) {
        if (x >= left && x < left + w && y >= top && y < top + h) inside++; else outside++;
      }
      expect([move, f, outside]).toEqual([move, f, 0]);
      expect(inside).toBeGreaterThan(200);
    }
  });

  it('stands near the bottom of his picture, and moves', () => {
    const { top, h } = bobrBox(age), rest = bobrPixels(age, 'rest', 0, star).data.slice();
    let foot = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (solid(rest, x, y)) foot = y;
    expect(top + h - 1 - foot).toBeLessThanOrEqual(2);
    for (const move of ['walk', 'talk', 'cheer', 'sleep'] as const) expect(bobrPixels(age, move, 3, star).data.some((v, i) => v !== rest[i])).toBe(true);
  });
});

it('the Starwatcher wears what no other ancient Bóbr does', () => {
  const plain = bobrPixels('ancient', 'rest', 0).data.slice(), star = bobrPixels('ancient', 'rest', 0, true).data;
  expect(star.some((v, i) => v !== plain[i])).toBe(true);
});
