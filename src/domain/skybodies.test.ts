import { describe, expect, it } from 'vitest';
import { eclipseCover, eclipseDay, moonAge, moonBody, SYNODIC_DAYS, sunAt } from './skybodies';

// a new moon: 2000-01-06 18:14 UTC; the next ones follow every SYNODIC_DAYS. Local noon of that day (whatever the zone) is on the same calendar day or the one next to it, so find the day by the function itself.
const at = (day: Date, h: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, 0, 0);

describe('eclipse on each new moon', () => {
  const newMoon = new Date(Date.UTC(2000, 0, 6, 18, 14) + 10 * SYNODIC_DAYS * 86400000);
  it('happens on exactly one day a month, the day of the new moon', () => {
    let days = 0;
    for (let i = 0; i < 59; i++) if (eclipseDay(new Date(newMoon.getTime() + (i - 29) * 86400000 + 3600000 * 12))) days++;
    expect(days).toBe(2);   // two months, one day each
    const a = moonAge(newMoon); expect(Math.min(a, SYNODIC_DAYS - a)).toBeLessThan(0.01);   // (the age wraps: just before or just after new)
  });
  it('on that day the moon crosses the sun at noon: nothing in the morning, total at noon, nothing in the evening', () => {
    const day = new Date(newMoon.getFullYear(), newMoon.getMonth(), newMoon.getDate(), 12);
    const cover = (h: number) => { const t = at(day, h); return eclipseCover(sunAt(t), moonBody(t, true)); };
    expect(cover(8).cover).toBe(0);
    expect(cover(12).cover).toBeCloseTo(1, 5);
    expect(cover(12).total).toBe(1);
    expect(cover(11.5).cover).toBeGreaterThan(0.2);
    expect(cover(11.5).total).toBe(0);
    expect(cover(16).cover).toBe(0);
  });
  it('does nothing at night', () => {
    const t = at(new Date(newMoon), 2);
    expect(eclipseCover(sunAt(t), moonBody(t, true)).cover).toBe(0);
  });
});
