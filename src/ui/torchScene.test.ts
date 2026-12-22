import { describe, expect, it } from 'vitest';
import { fall, ray, REACH } from './torchScene';
import { guess, taken } from './torchRelief';

describe('the torch on the meadow', () => {
  it('fades to nothing at its reach', () => {
    expect(fall(0)).toBe(1);
    expect(fall(REACH * REACH)).toBe(0);
    expect(fall(40 * 40)).toBeGreaterThan(fall(70 * 70));
  });
  it('throws shadows away from the flame only', () => {
    expect(ray(110, 120, 100, 40)).toBeNull();   // (between the flame and the thing)
    expect(ray(90, 120, 100, 40)).toBeNull();    // (on the other side of the flame)
    expect(ray(140, 120, 100, 40)).toEqual({ s: 2, z: 20 });
    expect(ray(60, 80, 100, 40)).toEqual({ s: 2, z: 20 });   // (behind him it falls away from the viewer)
    expect(ray(140, 100.5, 100, 40)).toBeNull();
  });
  it('lights the side turned to it', () => {
    expect(taken(.8, .6, 1)).toBeGreaterThan(taken(-.8, .6, 1));
    expect(taken(-.8, .6, -1)).toBe(taken(.8, .6, 1));
  });
  it('guesses the shape from the shading: a ridge falls away on both sides', () => {
    const w = 21, h = 9, a = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) { const v = 220 - 18 * Math.abs(i % w - 10); a.set([v, v, v, 255], i * 4); }
    const n = guess(a, w, h), at = (x: number) => n[(4 * w + x) * 2];
    expect(at(5)).toBeLessThan(-.2);
    expect(at(15)).toBeGreaterThan(.2);
    expect(Math.abs(at(10))).toBeLessThan(.05);
  });
});
