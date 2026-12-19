import { afterEach, expect, it, vi } from 'vitest';
import { birdGaits, legRows } from '../domain/birdGaits';
import { BIRDS } from '../domain/birds';
import { drawWalkingBird } from './birdLegs';

afterEach(() => vi.unstubAllGlobals());

it('shares a single leg atlas and crops the standing feet out of every walk pose', () => {
  const ink = new Set<string>();
  const pen = {
    fillRect(x: number, y: number, w: number) {
      for (let i = 0; i < w; i++) ink.add([x + i, y].join());
    },
  };
  const atlas = { width: 0, height: 0, getContext: () => pen };
  const createElement = vi.fn(() => atlas);
  vi.stubGlobal('document', { createElement });
  const body = {} as HTMLImageElement;
  const drawImage = vi.fn();
  const ctx = { drawImage } as unknown as CanvasRenderingContext2D;
  for (const [id, gait] of birdGaits) {
    const { frame, ground } = BIRDS.find(b => b.id === id)!;
    const cut = ground + gait.groundOffset - gait.length;
    for (let phase = 0; phase < 8; phase++) {
      drawImage.mockClear();
      drawWalkingBird(ctx, body, id, phase, frame, ground);
      const [legs, torso, tail] = drawImage.mock.calls;
      const [source, sx, sy, w, h, , dy] = legs;
      expect(source).toBe(atlas);
      expect(dy + h).toBe(gait.groundOffset);
      expect(Array.from({ length: w }, (_, i) => ink.has([sx + i, sy + h - 1].join())).some(Boolean)).toBe(true);
      expect(torso.slice(0, 5)).toEqual([body, 0, 0, frame, cut]);
      expect(torso[6] + cut).toBe(dy);
      if (gait.tailEnd) expect(tail.slice(0, 5)).toEqual([body, 0, cut, gait.tailEnd, gait.length]);
      else expect(tail).toBeUndefined();
    }
  }
  expect(createElement).toHaveBeenCalledTimes(1);
  expect(legRows.length).toBeLessThan(birdGaits.size);
  expect(atlas.width * atlas.height * 4).toBeLessThan(256 * 1024);
});
