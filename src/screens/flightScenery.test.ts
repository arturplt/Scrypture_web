import { describe, expect, it, vi } from 'vitest';
import sheet from '../assets/flight-scenery.json';
import { SHEET } from '../domain/worldgen';
import { sceneryFrames, sceneryId, sceneryTier, type SceneryDeco } from './flightScenery';
import { WorldGL } from './worldgl';

describe('Paperplane catalog scenery', () => {
  it('keeps all three cuts of each sprite inside the packed sheet', () => {
    for (const { frames } of Object.values(sheet.sprites)) {
      expect(frames).toHaveLength(3);
      frames.forEach(([x, y, w, h], i) => {
        expect(x + w).toBeLessThanOrEqual(sheet.width);
        expect(y + h).toBeLessThanOrEqual(sheet.height);
        expect(w).toBe(Math.ceil(frames[0][2] / 2 ** i));
        expect(h).toBe(Math.ceil(frames[0][3] / 2 ** i));
      });
    }
  });

  it('holds the previous tier during small changes near a boundary', () => {
    expect([0, 1].map(t => sceneryTier(0.65, t))).toEqual([0, 1]);
    expect([1, 2].map(t => sceneryTier(0.35, t))).toEqual([1, 2]);
  });

  it('changes only the texture coordinates with depth and submits one quad per object', () => {
    const scenery = sceneryFrames(0, (x, y, w, h) => ({ u0: x, v0: y, u1: x + w, v1: y + h }));
    const vp = new Float32Array(16), quad = vi.fn();
    const view: WorldGL = Object.assign(Object.create(WorldGL.prototype), {
      vp, quad, scenery, terrain: () => 4, H: 600, dpr: 1, tanY: 0.5, R: [1, 0, 0], U: [0, 0, -1],
    });
    for (const cell of [SHEET.bush, SHEET.conifer, SHEET.deciduous, SHEET.rock, SHEET.waterRockSmall, SHEET.waterRockBig]) {
      const d: SceneryDeco = { x: -30, y: 7, cell };
      const sprite = scenery[sceneryId(d)];
      quad.mockClear();
      for (const [i, scale] of [1, 0.5, 0.2].entries()) {
        vp[15] = 600 * sprite.size * (cell === SHEET.waterRockSmall ? 0.7 : 1) / scale;
        expect(view.sceneryBoard(d, d.x, d.y, 1)).toBe(true);
        expect(quad).toHaveBeenCalledTimes(i + 1);
        expect(quad.mock.calls[i].slice(0, 10)).toEqual(quad.mock.calls[0].slice(0, 10));
        expect(quad.mock.calls[i][10]).toBe(sprite.frames[i]);
      }
    }
  });
});
