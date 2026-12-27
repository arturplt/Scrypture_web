import sharp from 'sharp';
import { expect, it } from 'vitest';
import tiles from '../assets/pen/tiles.json';
import { bodyAt } from '../domain/skybodies';
import { PEN_FLORA } from './penFlora';
import { penLight } from './penLight';

interface Pixels { width: number; height: number; data: Uint8ClampedArray }
const load = async (file: string): Promise<Pixels> => {
  const { data, info: { width, height } } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width, height, data: new Uint8ClampedArray(data) };
};
const atlas = (name: string) => load('src/assets/pen/' + name + '.png');
function checkTile(pic: Pixels, [x, y, w, h]: number[]) {
  expect(x >= 0 && y >= 0 && x + w <= pic.width / 2 && y + h <= pic.height).toBe(true);
  let high = 0, low = 255, slopes = 0;
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
    const t = (j * pic.width + i) * 4, m = t + pic.width * 2, a = pic.data[t + 3];
    if (pic.data[m + 3] !== a || (a !== 0 && a !== 255)) throw Error('Unregistered material');
    if (!a) continue;
    high = Math.max(high, pic.data[m + 2]); low = Math.min(low, pic.data[m + 2]);
    if (pic.data[m] !== 128 || pic.data[m + 1] !== 128) slopes++;
  }
  expect(high).toBeGreaterThan(low);
  expect(slopes).toBeGreaterThan(0);
}

it('keeps all meadow tiles aligned, with closed grass roots and the same tile period', async () => {
  const src = await atlas('meadow');
  for (const rect of Object.values(tiles.meadow)) checkTile(src, rect);
  for (const [name, w, h] of PEN_FLORA) expect(tiles.meadow[name].slice(2, 4)).toEqual([w, h]);
  for (const name of ['grass1', 'grass2', 'grass3', 'grass4'] as const) {
    const [x, y, w, h] = tiles.meadow[name], tile = await atlas(name);
    expect([tile.width, tile.height]).toEqual([w, h]);
    for (let j = 0; j < h; j++) {
      const start = ((y + j) * src.width + x) * 4, row = src.data.subarray(start, start + w * 4);
      expect(row.every((b, i) => b === tile.data[j * w * 4 + i])).toBe(true);
      expect(row.slice(0, 4)).toEqual(row.slice(-4));
      if (j === h - 1) expect(row.every((b, i) => i % 4 !== 3 || b === 255)).toBe(true);
    }
  }
});

it('tracks sun and moon with screen-space directions and a cool night tint', () => {
  const sky = (hour: number, night: number) => penLight(bodyAt(hour, 12), bodyAt(hour, 0), 1, night);
  expect(sky(7, 0)[0]).toBeLessThan(0);
  expect(sky(17, 0)[0]).toBeGreaterThan(0);
  expect(sky(23, 1)[0]).toBeLessThan(0);
  expect(sky(2, 1)[0]).toBeGreaterThan(0);
  expect(sky(2, 1)[3]).toBeLessThan(0);
});
