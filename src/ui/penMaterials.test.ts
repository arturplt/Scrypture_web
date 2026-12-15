import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import tiles from '../assets/pen/tiles.json';
import { FRAMES, MOTIONS, motionFrame } from '../domain/rig/motions';
import { raster, type Pixels } from '../domain/rig/raster';
import { imageNames, RIG_STAGES, RIGS, solve } from '../domain/rig/rig';
import { bodyAt } from '../domain/skybodies';
import { penPainter, penSize } from './penBobr';
import { PEN_FLORA } from './penFlora';
import { DAY, penLight, type PenLight } from './penLight';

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

describe.each(RIG_STAGES)('Pen materials, %s', stage => {
  const rig = RIGS[stage];
  const target = () => {
    const { width, height } = penSize(stage);
    return { width, height, data: new Uint8ClampedArray(width * height * 4) };
  };

  it('registers colour, normals and height at every original pose and pivot', async () => {
    const src = await atlas(stage), out = target(), draw = penPainter(stage, src, out);
    for (const rect of Object.values(tiles[stage])) checkTile(src, rect);
    const parts = Object.fromEntries(await Promise.all(imageNames(rig).map(async name =>
      [name, await load('public/assets/bobr-rig/' + stage + '/' + name + '.png')] as const)));
    for (const motion of MOTIONS) for (let f = 0; f < FRAMES[motion]; f++) {
      const { pose, view, face } = motionFrame(rig, motion, f);
      const reference = raster(rig, solve(rig, pose, view), parts, face);
      draw(motion, f, 1, DAY);
      for (let i = 3; i < out.data.length; i += 4) {
        if (out.data[i] !== reference.data[i]) throw Error(`${motion} ${f} misaligned pixel ${i >> 2}`);
      }
    }
  });

  it('skips held poses and responds to light and facing changes without moving pixels', async () => {
    const out = target(), draw = penPainter(stage, await atlas(stage), out);
    let updates = 0;
    for (let f = 0; f < FRAMES.idle; f++) if (draw('idle', f, 1, DAY)) updates++;
    expect(updates).toBeLessThan(FRAMES.idle / 2);
    const left: PenLight = [-0.8, 0, 0.6, 0], right: PenLight = [0.8, 0, 0.6, 0];
    draw('rest', 0, 1, left);
    const a = out.data.slice();
    expect(draw('rest', 0, 1, left)).toBe(false);
    draw('rest', 0, 1, right);
    expect(out.data.some((v, i) => v !== a[i])).toBe(true);
    draw('rest', 0, -1, right);
    expect(out.data.every((v, i) => v === a[i])).toBe(true);
  });
});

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

it('uses both normals and height for the rendered pose', async () => {
  const src = await atlas('adult'), { width, height } = penSize('adult');
  const render = (flatten?: 'normal' | 'height') => {
    const data = src.data.slice(), out = { width, height, data: new Uint8ClampedArray(width * height * 4) };
    for (let y = 0; y < src.height; y++) for (let x = src.width / 2; x < src.width; x++) {
      const p = 4 * (src.width * y + x);
      if (flatten === 'normal') data[p] = data[p + 1] = 128;
      if (flatten === 'height') data[p + 2] = 128;
    }
    penPainter('adult', { ...src, data }, out)('rest', 0, 1, DAY);
    return out.data;
  };
  const reference = render();
  for (const channel of ['normal', 'height'] as const) {
    const flat = render(channel);
    expect(flat.some((v, i) => v !== reference[i])).toBe(true);
    expect(flat.every((v, i) => i % 4 !== 3 || v === reference[i])).toBe(true);
  }
});
