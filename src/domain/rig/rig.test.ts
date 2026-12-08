import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { FRAMES, motionPose } from './motions';
import { padOf, raster, type Pixels } from './raster';
import { nudged, RIG_STAGES, RIGS, solve, type RigStage } from './rig';

const load = async (path: string): Promise<Pixels> => {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const parts = async (stage: RigStage) => Object.fromEntries(await Promise.all(
  RIGS[stage].parts.map(async p => [p.id, await load(`public/assets/bobr-rig/${stage}/${p.id}.png`)] as const)));

/** how many pixels of the picture, its padding cut off, differ from the reference */
function differing(stage: RigStage, got: Pixels, want: Pixels) {
  const pad = padOf(RIGS[stage]);
  let n = 0;
  for (let y = 0; y < want.height; y++) for (let x = 0; x < want.width; x++) {
    const a = ((y + pad) * got.width + x + pad) * 4, b = (y * want.width + x) * 4;
    if (!want.data[b + 3] && !got.data[a + 3]) continue;
    if ([0, 1, 2, 3].some(c => got.data[a + c] !== want.data[b + c])) n++;
  }
  return n;
}

describe.each(RIG_STAGES)('Bóbr rig, %s', stage => {
  const rig = RIGS[stage];

  it('puts the rest pose together as drawn, also with pivots moved', async () => {
    const images = await parts(stage), want = await load(`src/domain/rig/fixtures/${stage}.png`);
    expect(differing(stage, raster(rig, solve(rig), images), want)).toBe(0);
    const moved = nudged(rig, { head: [3, -2], torso: [-1, 4], front_near_upper: [2, 2] });
    expect(differing(stage, raster(moved, solve(moved), images), want)).toBe(0);
  });

  it('loops its motions', () => {
    for (const m of ['idle', 'walk'] as const) expect(motionPose(rig, m, FRAMES[m])).toEqual(motionPose(rig, m, 0));
  });

  it('never walks a paw below the ground, and keeps two planted', () => {
    for (let f = 0; f < FRAMES.walk; f++) {
      const paws = solve(rig, motionPose(rig, 'walk', f)).filter(p => p.part.id.endsWith('_paw'));
      expect(paws.every(p => p.y <= p.part.pivot_world[1])).toBe(true);
      expect(paws.filter(p => p.y === p.part.pivot_world[1]).length).toBeGreaterThanOrEqual(2);
    }
  });
});
