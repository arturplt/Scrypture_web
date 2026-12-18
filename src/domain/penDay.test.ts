import { describe, expect, it } from 'vitest';
import { lookShares, penDay } from './penDay';
import { hourOf, nightness, sunAt } from './skybodies';

const at = (h: number, d = 21) => new Date(2027, 2, d, Math.floor(h), Math.round((h % 1) * 60));
const dark = (h: number) => nightness(sunAt(penDay(at(h))));

describe('the pen day', () => {
  it('keeps noon and midnight where the clock puts them', () => {
    expect(hourOf(penDay(at(12)))).toBeCloseTo(12, 1);
    expect(hourOf(penDay(at(0)))).toBeCloseTo(0, 1);
  });

  it('is continuous and runs forward through midnight', () => {
    let last = penDay(at(0, 20)).getTime();
    for (let m = 1; m < 24 * 60 * 2; m += 5) {
      const t = penDay(new Date(at(0, 20).getTime() + m * 60000)).getTime();
      expect(t).toBeGreaterThan(last - 1);
      expect(t - last).toBeLessThan(3 * 3600000);
      last = t;
    }
  });

  it('shares the day equally: about a quarter each of night, dawn, noon and dusk', () => {
    const s = lookShares();
    for (const k of ['night', 'dawn', 'noon', 'dusk'] as const) {
      expect(s[k]).toBeGreaterThan(.2);
      expect(s[k]).toBeLessThan(.3);
    }
    {
    }
    expect(s.night).toBeLessThan(.3);
    expect(s.dawn + s.noon + s.dusk).toBeGreaterThan(.7);
  });

  it('is dark at midnight and bright at noon, with a long gentle dawn and dusk between', () => {
    expect(dark(0)).toBeGreaterThan(.99);
    expect(dark(12)).toBeLessThan(.01);
    for (const h of [4, 5, 19, 20]) { expect(dark(h)).toBeGreaterThan(.02); expect(dark(h)).toBeLessThan(.98); }
    expect(dark(4)).toBeGreaterThan(dark(5));
    expect(dark(19)).toBeLessThan(dark(20));
    expect(dark(7)).toBeLessThan(.02);
    expect(dark(17)).toBeLessThan(.02);
  });
});
