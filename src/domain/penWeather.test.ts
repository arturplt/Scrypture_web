import { describe, expect, it } from 'vitest';
import { rainAt, showersOn } from './penWeather';

const day = (d: number) => new Date(2026, 0, d, 12).getTime();

describe('pen showers', () => {
  it('the same day always has the same showers, between 6:00 and 21:30', () => {
    for (let d = 1; d <= 60; d++) {
      expect(showersOn(day(d))).toEqual(showersOn(day(d) + 3_600_000));
      for (const s of showersOn(day(d))) {
        expect(new Date(s.start).getHours()).toBeGreaterThanOrEqual(6);
        expect(s.end - s.start).toBeGreaterThanOrEqual(12 * 60_000);
        expect(s.end - s.start).toBeLessThanOrEqual(30 * 60_000);
      }
    }
  });
  it('most days are dry, some are not', () => {
    const wet = Array.from({ length: 200 }, (_, d) => showersOn(day(d + 1)).length > 0).filter(Boolean).length;
    expect(wet).toBeGreaterThan(40); expect(wet).toBeLessThan(140);
  });
  it('it rains only inside a shower, easing in and out', () => {
    const d = Array.from({ length: 200 }, (_, k) => day(k + 1)).find(t => showersOn(t).length)!;
    const s = showersOn(d)[0], mid = (s.start + s.end) / 2;
    expect(rainAt(s.start - 1)).toBe(0);
    expect(rainAt(s.start + 60_000)).toBeCloseTo(0.5);
    expect(rainAt(mid)).toBe(1);
    expect(rainAt(s.end)).toBe(0);
  });
});
