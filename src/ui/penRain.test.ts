import { describe, expect, it } from 'vitest';
import { eachDrop, type Weather } from './penRain';

const at = (clock: number, more: Partial<Weather> = {}): Weather => ({ W: 394, H: 549, floor: 392, left: 0, clock, top: 662, strength: .3, snowing: false, wind: true, ...more });
const drops = (w: Weather) => { const list: [number, number][] = []; eachDrop(w, (_, x, y) => list.push([x, y]), () => {}); return list; };
/** how many of the tenths of a length have something in them */
const tenths = (values: number[], length: number) => new Set(values.map((v) => Math.floor(v / length * 10)).filter((v) => v >= 0 && v < 10)).size;

describe('what falls on the pen', () => {
  it('is spread over the whole height and width at every moment, never one line', () => {
    for (const snowing of [false, true]) for (let t = 0; t < 1800; t += 1.7) {
      const list = drops(at(t, { snowing }));
      expect(tenths(list.map((d) => d[1]), 380)).toBeGreaterThanOrEqual(6);
      expect(tenths(list.map((d) => d[0]), 394)).toBeGreaterThanOrEqual(6);
    }
  });
  it('falls harder when it rains harder', () => {
    expect(drops(at(50, { strength: 1 })).length).toBeGreaterThan(drops(at(50)).length * 1.8);
    expect(drops(at(50, { strength: 0 }))).toHaveLength(0);
  });
  it('stays with the world as the view moves', () => {
    const still = drops(at(50)), moved = new Set(drops(at(50, { left: 5 })).map(String));
    const seen = still.filter(([x]) => x > 20);
    expect(seen.filter(([x, y]) => moved.has(String([x - 5, y]))).length).toBe(seen.length);
  });
  it('lands on the meadow', () => {
    let n = 0;
    for (let t = 0; t < 20; t += .1) eachDrop(at(t, { strength: 1 }), (_, _x, y) => expect(y).toBeLessThanOrEqual(392), (_, _x, y) => { n++; expect(y).toBeLessThanOrEqual(392); expect(y).toBeGreaterThan(392 - 107); });
    expect(n).toBeGreaterThan(50);
  });
});
