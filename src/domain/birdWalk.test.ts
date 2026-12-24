import { expect, it } from 'vitest';
import sharp from 'sharp';
import { BIRDS, birdUrl, birdWalkUrl, WALK_FRAMES, WALK_SIDES } from './birds';

it('has a walk for every species: in its own frame on the same ground line, and in all three sizes', async () => {
  for (const b of BIRDS) {
    const walk = sharp('public' + birdWalkUrl(b)).ensureAlpha();
    const { data, info } = await walk.raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height], b.id).toEqual([b.frame * WALK_FRAMES, b.frame]);
    const stand = await sharp('public' + birdUrl(b)).extract({ left: 0, top: 0, width: b.frame, height: b.frame }).ensureAlpha().raw().toBuffer();
    // the lowest solid row of the standing picture, and of every step
    const sole = (px: Uint8Array, width: number, x: number) => {
      for (let y = b.frame - 1; y >= 0; y--) for (let i = 0; i < b.frame; i++) if (px[(y * width + x + i) * 4 + 3] >= 128) return y;
      return -1;
    };
    for (let k = 0; k < WALK_FRAMES; k++) expect(sole(data, info.width, k * b.frame), b.id).toBe(sole(stand, b.frame, 0));
    for (const [level, side] of WALK_SIDES.entries()) {
      const m = await sharp('public' + birdWalkUrl(b, level as 0 | 1 | 2)).metadata();
      expect([m.width, m.height], b.id).toEqual([side * WALK_FRAMES, side]);
    }
  }
}, 60000);
