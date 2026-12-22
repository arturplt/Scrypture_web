import { describe, expect, it } from 'vitest';
import { lightIndoors, lightOutdoors } from './actorLight';
import { DAY } from './penLight';

const face = (x: number, y: number, z: number, flame = false) => ((x * 126 + 128) | (y * 126 + 128) << 8 | (flame ? 255 : z * 126 + 128) << 16 | 128 << 24) >>> 0;
const GREY = 0xff808080, red = (c: number) => c & 255, blue = (c: number) => c >>> 16 & 255;
// one row: a face to the left, one to the viewer, one to the right, a flame, and nothing
const row = { colour: Uint32Array.from([GREY, GREY, GREY, GREY, 0]), normal: Uint32Array.from([face(-1, 0, 0), face(0, 0, 1), face(1, 0, 0), face(0, 0, 0, true), 0]) };
const out = (night: number, torch: Parameters<typeof lightOutdoors>[5]) => { const to = new Uint32Array(5); lightOutdoors(row, 5, to, DAY, night, torch); return to; };

describe('light on Arthur and his company', () => {
  it('leaves a face turned to the viewer as it is by day', () => { expect(out(0, null)[1]).toBe(GREY); });

  it('darkens by night, but for the flame and for what is not there', () => {
    const o = out(1, null);
    expect(red(o[1])).toBeLessThan(70);
    expect(o[3]).toBe(GREY);
    expect(o[4]).toBe(0);
  });

  it('the torch warms the side that is turned to it', () => {
    const o = out(1, { x: 30, y: 0, z: 0, power: 1 });
    expect(red(o[2])).toBeGreaterThan(red(o[0]) + 20);
    expect(red(o[2])).toBeGreaterThan(blue(o[2]));
  });

  it('lays the room\'s own tones over a pixel', () => {
    const to = new Uint32Array(5);
    lightIndoors(row, 5, to, (nx) => nx > .5 ? [255, 0, 0, 255] : [0, 0, 0, 0]);
    expect([...to]).toEqual([GREY, GREY, 0xff0000ff, GREY, 0]);
  });
});
