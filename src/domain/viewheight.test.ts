import { describe, expect, it } from 'vitest';
import { MOON, MOON_SOI_R, PLANET } from './bodies';
import { groundSink, heightScale, LOW_SCALE, PULL } from './viewheight';

const seen = (h: number, b: 'planet' | 'moon') => { const R = (b === 'planet' ? PLANET : MOON).R; return Math.asin(R / (R + h * LOW_SCALE + groundSink(h, b))); };
describe('how big a world looks from above', () => {
  it('is as it always was up to a low orbit', () => { for (const b of ['planet', 'moon'] as const) for (const h of [0, 100, PULL[b][0]]) { expect(heightScale(h, b)).toBeCloseTo(LOW_SCALE, 9); expect(groundSink(h, b)).toBeCloseTo(0, 6); } });
  it('shrinks all the way out, without a jump', () => {
    for (const b of ['planet', 'moon'] as const) for (let h = 50, last = seen(0, b); h < 40000; h += 50) { const a = seen(h, b); expect(a).toBeLessThan(last); if (h > 1000) expect(last - a).toBeLessThan(0.03); last = a; }
  });
  it('is true at the edge of the moon\'s sphere on both sides, so the crossing changes no size', () => {
    expect(PULL.planet[1]).toBeGreaterThan(PULL.planet[0] + 2000);
    expect(seen(PULL.planet[1], 'planet')).toBeCloseTo(Math.asin(PLANET.R / (PLANET.R + PULL.planet[1])), 9);
    expect(seen(MOON_SOI_R - MOON.R, 'moon')).toBeCloseTo(Math.asin(MOON.R / MOON_SOI_R), 9);
  });
});
