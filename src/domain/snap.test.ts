import { describe, expect, it } from 'vitest';
import { frameClock, quantize, snap } from './snap';

describe('keeping pixel art steady', () => {
  it('snaps to whole device pixels', () => {
    expect(snap(12.34)).toBe(12);
    expect(snap(12.34, 2)).toBe(12.5);
    expect(snap(-0.4)).toBe(-0);
  });
  it('quantizes a size to clean steps', () => {
    expect(quantize(1.23, 16)).toBeCloseTo(1.25, 5);
    expect(new Set(Array.from({ length: 200 }, (_, i) => quantize(1 + i / 400, 16))).size).toBeLessThanOrEqual(9);
  });
  it('smooths small frame differences but passes a stall on whole', () => {
    const tick = frameClock();
    let t = 0; tick(t);
    const steps = [16, 17, 16, 33, 16, 17, 16].map(ms => tick((t += ms)));
    expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(0.033 - 0.016);   // the late frame is spread out, not a jolt
    expect(tick((t += 200))).toBeCloseTo(0.1, 5);   // a stall is capped, not lost to smoothing
  });
  it('gives no time on the first frame', () => {
    expect(frameClock()(5000)).toBe(0);
  });
});
