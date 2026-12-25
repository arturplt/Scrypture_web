import sharp from 'sharp';
import { expect, it } from 'vitest';
import { cavern, SOIL_END } from '../domain/penDeep';
import { frameAt, hollows, type HeartPage, paintRock, phases, SQUARE, warm } from './penDeepRock';
import { DISCS, spun } from './penDeepCore';
import terrain from '../../public/assets/terrain/heart/terrain.json';

const raw = async (name: string) => new Uint8ClampedArray(await sharp(`public/assets/terrain/heart/lod1-${name}.png`).ensureAlpha().raw().toBuffer());
const page = async (): Promise<HeartPage> => ({ w: 288, lit: await raw('albedo'), glow: await raw('emission') });

it('knows where every frame of the pack is', () => {
  terrain.entries.forEach((e, i) => expect([...frameAt(i)], e.id).toEqual(e.rect.slice(0, 2)));
});

it('hollows the same caves on both sides of a border', () => {
  // (the squares look 48 pixels past their sides and 144 past their tops and feet)
  const W = SQUARE + 96, at = (o: Uint8Array, x: number, y: number) => o[(y + 144) * W + x + 48];
  for (const [id, row] of [[127, 3], [44, 0], [60, 5], [90, 10]]) {
    const y0 = SOIL_END + row * SQUARE, here = hollows(id, y0), right = hollows((id + 1) % 128, y0), under = hollows(id, y0 + SQUARE);
    let wrong = 0, open = 0;
    for (let k = 0; k < SQUARE; k++) for (let d = -40; d < 40; d++) {
      if (at(here, SQUARE + d, k) !== at(right, d, k)) wrong++;
      if (at(here, k, SQUARE + d) !== at(under, k, d)) wrong++;
      if (at(here, k, k)) open++;
    }
    expect(wrong, `${id}|${row}`).toBe(0);
    expect(open).toBeGreaterThanOrEqual(0);
  }
  expect(cavern(44, 0) || cavern(44, 1)).toBeTruthy();
});

it('fills a square and always the same way; the last ones leave room for the mantle', async () => {
  const p = await page(), a = paintRock(44, SOIL_END, p), b = paintRock(44, SOIL_END, p);
  expect(b).toEqual(a);
  for (let i = 3; i < a.data.length; i += 4) if (a.data[i] !== 255) throw new Error('a hole at ' + i);
  const last = paintRock(44, SOIL_END + 11 * SQUARE, p).data;
  expect(last[3]).toBe(255);
  expect(last[last.length - 1]).toBe(0);
}, 20000);

it('moves the lava and the cracks, and nothing else', async () => {
  const p = await page();
  // (a square with a lake of lava)
  const id = Array.from({ length: 128 }, (_, i) => i).find((i) => cavern(i, 10)?.filling === 'lava')!, y0 = SOIL_END + 10 * SQUARE;
  const { data, hot } = paintRock(id, y0, p), still = new Uint32Array(data.buffer.slice(0)), px = still.slice(), spots = new Set([...hot].map((s) => s & 0xffff));
  expect(new Set([...hot].map((s) => s >> 16))).toEqual(new Set([1, 2, 3]));
  warm(px, still, hot, phases(hot, id * SQUARE, y0), p, id * SQUARE, y0, 9);
  let moved = 0;
  px.forEach((c, i) => { if (c !== still[i]) { moved++; if (!spots.has(i)) throw new Error('moved cold rock at ' + i); } });
  expect(moved).toBeGreaterThan(1000);
}, 20000);

it('nests the discs of the inner core, each smaller one faster', () => {
  DISCS.forEach((r, k) => {
    if (!k) return;
    expect(r).toBeLessThan(DISCS[k - 1]);
    expect(spun(k, 1)).toBeGreaterThan(spun(k - 1, 1));
  });
  expect(spun(3, 0)).toBe(0);
});
