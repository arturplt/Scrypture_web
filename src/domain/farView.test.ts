import { describe, expect, it } from 'vitest';
import { FAR_DEFAULT, FAR_STYLES, bakeView, clearSky, farWidth, groundTop, shapeView, type FarKind } from './farView';
import { makePixels } from './pixeledit';
import { VALE_GROUND, VALE_ROWS } from './vale';

const flat = (kind: FarKind, top: number, colour: number[]) => { const p = makePixels(farWidth(kind), VALE_ROWS); for (let y = top; y < VALE_ROWS; y++) for (let x = 0; x < p.width; x++) p.data.set([...colour, 255], (y * p.width + x) * 4); return p; };

describe('your own far views', () => {
  it('every style is the size of the pen\'s pictures, solid at the bottom, clear at the top, and the same each time', () => {
    for (const kind of ['ranges', 'land'] as const) for (const style of FAR_STYLES) {
      const s = { ...FAR_DEFAULT[kind], style }, p = shapeView(kind, s);
      expect([p.width, p.height]).toEqual([farWidth(kind), VALE_ROWS]);
      for (let x = 0; x < p.width; x += 7) { const top = groundTop(p, x); expect(top).toBeLessThanOrEqual(VALE_GROUND); expect(top).toBeGreaterThan(0); }
      expect(shapeView(kind, s).data).toEqual(p.data);
      expect(shapeView(kind, { ...s, seed: 9 }).data).not.toEqual(p.data);
    }
  });
  it('the ends are the valley\'s own picture, the middle is untouched', () => {
    const own = flat('land', 90, [1, 2, 3]), art = flat('land', 30, [200, 100, 50]), out = bakeView('land', art, own), W = out.width;
    for (const x of [0, W - 1]) { expect(groundTop(out, x)).toBe(90); expect([...out.data.slice((100 * W + x) * 4, (100 * W + x) * 4 + 3)]).toEqual([1, 2, 3]); }
    expect(groundTop(out, W / 2)).toBe(30);
    for (let x = 1; x < W; x++) expect(Math.abs(groundTop(out, x) - groundTop(out, x - 1))).toBeLessThan(4);   // no step
  });
  it('a view with nothing in it has no holes where the meadow meets the land', () => {
    const out = bakeView('land', makePixels(farWidth('land'), VALE_ROWS), flat('land', 60, [1, 2, 3]));
    for (let x = 0; x < out.width; x += 5) expect(groundTop(out, x)).toBeLessThanOrEqual(VALE_GROUND);
    expect(out.data[((70 * out.width) + out.width / 2) * 4 + 3]).toBe(0);
  });
  it('clears a sky that changes slowly, not the hills', () => {
    const p = flat('ranges', 0, [40, 90, 30]);
    for (let y = 0; y < 60; y++) for (let x = 0; x < p.width; x++) p.data.set([100 + y, 160 + y, 230, 255], (y * p.width + x) * 4);
    clearSky(p, 20);
    for (let x = 0; x < p.width; x += 11) expect(groundTop(p, x)).toBe(60);
  });
});
