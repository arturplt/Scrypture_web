import { describe, expect, it, vi } from 'vitest';
import { birdFor, wildlifePage, wildlifeWidth, wildlifeHeight } from './flightWildlife';
import { WorldGL, type GroundChunk } from './worldgl';
import { coverHeight } from './flightScenery';
import sheet from '../assets/flight-scenery.json';

function scene() {
  const wildlife = wildlifePage(0, 0, (x,y,w,h) => ({u0:x, v0:y, u1:x+w, v1:y+h}));
  wildlife.ready = true;
  const quad = vi.fn(), vp = new Float32Array(16);
  vp[15] = 4;
  const view: WorldGL = Object.assign(Object.create(WorldGL.prototype), {
    wildlife, quad, vp, R: [1,0,0], U: [0,0,-1], H: 600, tanY: 0.5, dpr: 1, dayK: 1,
  });
  const chunks: GroundChunk[] = [];
  for (let cx = -4; cx <= 4; cx++) for (let cy = -4; cy <= 4; cy++)
    chunks.push({ cx, cy, cover: new Uint32Array([136 + ((cx+4)%7 << 8)]) } as GroundChunk);
  const draw = (t: number, density = 100) => {
    quad.mockClear();
    view.drawAnimals(chunks, 0, 0, 42, t, density, 1);
    return quad.mock.calls.slice();
  };
  return { wildlife, view, draw, vp };
}

describe('Paperplane wildlife', () => {
  it('fits all animated tiers in the shared texture even on the short layout', () => {
    expect(sheet.height + coverHeight + wildlifeHeight).toBeLessThanOrEqual(4096);
    for (const levels of Object.values(scene().wildlife.clips)) {
      expect(levels).toHaveLength(3);
      for (const frames of levels) {
        expect(frames.length).toBe(levels[0].length);
        for (const {uv, reverse} of frames) {
          expect(uv.u1).toBeLessThanOrEqual(wildlifeWidth);
          expect(uv.v1).toBeLessThanOrEqual(wildlifeHeight);
          expect(reverse.u0).toBe(uv.u1);
        }
      }
    }
  });
  it('selects birds by habitat and daylight', () => {
    expect(birdFor(2, 1, 0.7)).toBe('goose');
    expect(birdFor(4, 1, 0.3)).toBe('gull');
    expect(birdFor(1, 0, 0.2)).toBe('owl');
    expect(birdFor(4, 0, 0.3)).toBeUndefined();
  });
  it('moves with simulation time, respects density and excludes airless worlds', () => {
    const { view, draw } = scene();
    const frame = draw(0);
    expect(frame.length).toBeGreaterThan(5);
    expect(frame.length).toBeLessThanOrEqual(48);
    expect(draw(0)).toEqual(frame);
    expect(draw(1)).not.toEqual(frame);
    expect(draw(1, 25).length).toBeLessThanOrEqual(12);
    view.airless = true;
    expect(draw(1)).toEqual([]);
  });
  it('leaves the animals on the ground when the birds are switched off', () => {
    const { view, draw } = scene(), chunks = [{ cx: 0, cy: 0, cover: new Uint32Array([136 + (1 << 8)]) }] as GroundChunk[], quad = view.quad as unknown as ReturnType<typeof vi.fn>;
    const all = draw(0).length;
    const only = (birds: boolean) => { let n = 0; for (let cx = -4; cx <= 4; cx++) for (let cy = -4; cy <= 4; cy++) { quad.mockClear(); view.drawAnimals([{ ...chunks[0], cx, cy }], 0, 0, 42, 0, 100, 1, birds); n += quad.mock.calls.length; } return n; };
    expect(only(false)).toBeGreaterThan(0);
    expect(only(false)).toBeLessThan(only(true));
    expect(all).toBeGreaterThan(0);
  });
  it('keeps the same fox pose through all LODs and culls distant sprites', () => {
    const { view, wildlife, vp } = scene();
    const chunk = {cx:0, cy:0, cover:new Uint32Array([136 + (1<<8)])} as GroundChunk;
    const spy = vi.mocked(view.quad);
    for (const [tier, depth] of [2, 8, 16].entries()) {
      vp[15] = depth;
      spy.mockClear();
      view.drawAnimals([chunk],0,0,42,1,100,1);
      const frames = wildlife.clips.fox[tier];
      expect(frames.some(f => f.uv === spy.mock.calls[spy.mock.calls.length - 1]?.[10] || f.reverse === spy.mock.calls[spy.mock.calls.length - 1]?.[10])).toBe(true);
    }
    vp[15] = 1000;
    spy.mockClear();
    view.drawAnimals([chunk],0,0,42,1,100,1);
    expect(spy).not.toHaveBeenCalled();
  });
});
