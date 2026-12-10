import { describe, expect, it } from 'vitest';
import { penClockText, DEFAULT_PEN, FAST_DAY_SECONDS, penSkyTime, sanitizePen } from './penSettings';

describe('pen settings', () => {
  it('fills in anything missing or wrong with the defaults', () => {
    expect(sanitizePen(undefined)).toEqual(DEFAULT_PEN);
    expect(sanitizePen('x')).toEqual(DEFAULT_PEN);
    expect(sanitizePen({ clock: 'later', minutes: 'noon', sign: 0 })).toEqual(DEFAULT_PEN);
  });
  it('keeps what is valid and rounds the set time to five minutes inside the day', () => {
    const p = sanitizePen({ clock: 'fixed', minutes: 1003, milkyway: false, sign: false, wind: false, particles: false, fireflies: false, birds: false });
    expect(p).toEqual({ clock: 'fixed', minutes: 1005, milkyway: false, sign: false, wind: false, particles: false, fireflies: false, birds: false });
    expect(sanitizePen({ minutes: -50 }).minutes).toBe(0);
    expect(sanitizePen({ minutes: 99999 }).minutes).toBe(1439);
    expect(sanitizePen({ minutes: 1438 }).minutes).toBe(1439);
    expect(sanitizePen({ minutes: NaN }).minutes).toBe(DEFAULT_PEN.minutes);
  });
  it('writes the time as hours and minutes', () => { expect(penClockText(0)).toBe('00:00'); expect(penClockText(425)).toBe('07:05'); expect(penClockText(1439)).toBe('23:59'); });
  it('shows the real moment, a set time of day, or a fast day', () => {
    const now = new Date(2026, 11, 3, 15, 30).getTime();
    expect(penSkyTime({ clock: 'real', minutes: 0 }, now, now).getTime()).toBe(now);
    const fixed = penSkyTime({ clock: 'fixed', minutes: 6 * 60 + 15 }, now, now);
    expect([fixed.getFullYear(), fixed.getMonth(), fixed.getDate(), fixed.getHours(), fixed.getMinutes()]).toEqual([2026, 11, 3, 6, 15]);
    const start = now - 1000;
    expect(penSkyTime({ clock: 'fast', minutes: 0 }, start, start).getTime()).toBe(start);
    expect(penSkyTime({ clock: 'fast', minutes: 0 }, start + FAST_DAY_SECONDS * 500, start).getTime()).toBe(start + 43200000);   // half a fast day: twelve hours on
  });
});
