import { expect, it, vi } from 'vitest';
import { InstanceBuffer } from './instances';
import type { DrawParams } from './instances';
import { newLight } from './lighting';
import { lookOf, pack, SHEET_W, SpriteSheet } from './spriteSheet';

const put = (b: InstanceBuffer, x: number, reveal = 1, flip = 1) => b.push(x, 90, flip, reveal, 2, 2, 100, 40, 30, 39, 1, 0, 1, 1, 1, .5, .1, 3, 1, 0);
const params = (flash = 0): DrawParams => ({ width: 400, height: 200, pxScale: 1, light: { ...newLight(), flash }, haze: [0, 0, 0], normals: true, height3d: true, view: 0 });
const setup = () => {
  const drawImage = vi.fn(), canvas = () => ({ width: 0, height: 0, getContext: () => ({ drawImage, clearRect: () => {} }) });
  vi.stubGlobal('document', { createElement: canvas });
  const drawer = { kind: '2d' as const, resize: vi.fn(), draw: vi.fn(), stats: { drawCalls: 0, textureBytes: 0, uploads: 0 }, destroy: () => {} };
  return { sheet: new SpriteSheet(drawer, canvas() as never), drawer };
};

it('packs without overlaps, inside the width', () => {
  const sizes = Array.from({ length: 60 }, (_, i) => ({ w: 90 + i * 7 % 70, h: 12 + i * 13 % 80 })), { slots, height } = pack(sizes);
  slots.forEach((a, i) => {
    expect(a.x + a.w).toBeLessThanOrEqual(SHEET_W); expect(a.y + a.h).toBeLessThanOrEqual(height);
    for (const b of slots.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
  });
});

it('lights a cloud once and then only moves it, to where it would have been drawn', () => {
  const { sheet, drawer } = setup(), g = { drawImage: vi.fn() }, b = new InstanceBuffer(8);
  for (let i = 0; i < 20; i++) { b.clear(); put(b, 50 + i); put(b, 200 + i, 1, -1); sheet.update(b, (k) => k, params(), i * 100); }
  expect(drawer.draw).toHaveBeenCalledTimes(1);
  sheet.draw(g as never, 60);
  expect(g.drawImage.mock.calls.map((c) => c.slice(5))).toEqual([[69 - 30, 51, 100, 9], [219 - 70, 51, 100, 9]]);   // (cut off at the horizon; the mirrored one's foot is 70 from its left)
});

it('paints again for a new cloud soon, for a changed one later, and in a flash at once', () => {
  const { sheet, drawer } = setup(), b = new InstanceBuffer(8), step = (now: number, reveals: number[], flash = 0) => { b.clear(); reveals.forEach((r, k) => put(b, k * 100, r)); sheet.update(b, (k) => k, params(flash), now); return drawer.draw.mock.calls.length; };
  expect(step(0, [1])).toBe(1);
  expect(step(100, [1, .5])).toBe(1);
  expect(step(300, [1, .5])).toBe(2);
  expect(step(800, [1, .7])).toBe(2);
  expect(step(1900, [1, .7])).toBe(3);
  expect(step(1950, [1, .7], .6)).toBe(4);
});

it('tells looks apart by what can be seen, not by place', () => {
  const b = new InstanceBuffer(4); put(b, 1); put(b, 99); put(b, 1, .5); put(b, 1, 1, -1);
  const [a, c, d, e] = [0, 20, 40, 60].map((o) => lookOf(b.data, o));
  expect(a).toBe(c); expect(d).not.toBe(a); expect(e).not.toBe(a);
});
