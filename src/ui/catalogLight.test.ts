import { describe, expect, it } from 'vitest';
import { shade } from './catalogLight';
import { DAY, type PenLight } from './penLight';

/** one pixel of colour `rgb` with normal `n` (in the map's own encoding: RGB = (n + 1) / 2) */
function px(rgb: number[], n: number[]) {
  const enc = (v: number) => Math.round((v + 1) * 127.5);
  return { a: new Uint8ClampedArray([...rgb, 255]), m: new Uint8ClampedArray([enc(n[0]), enc(n[1]), enc(n[2]), 255]) };
}
const right: PenLight = [0.8, -0.2, 0.56, 0];

describe('lighting catalog sprites by their normal maps', () => {
  it('keeps a face turned to the viewer as drawn, under the day light', () => {
    const { a, m } = px([200, 100, 50], [0, 0, 1]);
    expect([...shade(a, m, 1, 1, DAY, false)]).toEqual([200, 100, 50, 255]);
  });
  it('brightens a face turned to the light and darkens one turned away; mirroring swaps them', () => {
    const lit = px([100, 100, 100], [0.7, 0, 0.7]), away = px([100, 100, 100], [-0.7, 0, 0.7]);
    const a = shade(lit.a, lit.m, 1, 1, right, false)[0], b = shade(away.a, away.m, 1, 1, right, false)[0];
    expect(a).toBeGreaterThan(100); expect(b).toBeLessThan(100);
    expect(shade(lit.a, lit.m, 1, 1, right, true)[0]).toBe(b);
  });
  it('leaves see-through pixels alone, and warms an evening light', () => {
    const clear = new Uint8ClampedArray(4), m = new Uint8ClampedArray([128, 128, 255, 255]);
    expect([...shade(clear, m, 1, 1, right, false)]).toEqual([0, 0, 0, 0]);
    const { a, m: n } = px([100, 100, 100], [0, 0, 1]);
    const d = shade(a, n, 1, 1, [DAY[0], DAY[1], DAY[2], 1], false);
    expect(d[0]).toBeGreaterThan(d[2]);
  });
});
