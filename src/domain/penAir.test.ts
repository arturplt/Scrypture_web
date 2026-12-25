import { expect, it } from 'vitest';
import { AIR, airAt } from './penAir';

it('goes up through the four parts of the air, and ends where space begins', () => {
  const seen: number[] = [];
  let km = -1;
  for (let up = 0; up < 380; up++) {
    const a = airAt(up, 200, 180)!;
    expect(a.km).toBeGreaterThan(km);
    km = a.km;
    if (seen[seen.length - 1] !== a.layer) seen.push(a.layer);
  }
  expect(seen).toEqual([0, 1, 2, 3]);
  expect(km).toBeLessThan(AIR[3].km);
  expect(airAt(200, 200, 180)!.km).toBeCloseTo(12);
  expect(airAt(380, 200, 180)).toBeNull();
  expect(airAt(-20, 200, 180)!.km).toBe(0);
});
