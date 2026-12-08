import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { FRAMES, motionFrame, MOTIONS } from './motions';
import { padOf, raster, type Pixels } from './raster';
import { imageNames, nudged, RIG_STAGES, RIGS, solve, type RigStage } from './rig';

const load = async (path: string): Promise<Pixels> => {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const pictures = async (stage: RigStage) => Object.fromEntries(await Promise.all(
  imageNames(RIGS[stage]).map(async name => [name, await load(`public/assets/bobr-rig/${stage}/${name}.png`)] as const)));

describe.each(RIG_STAGES)('Bóbr rig, %s', stage => {
  const rig = RIGS[stage];

  it('has every picture, and moving pivots leaves the rest pose alone', async () => {
    const images = await pictures(stage);
    const moved = nudged(rig, { head: [3, -2], tail: [-1, 4] });
    expect(raster(moved, solve(moved), images).data).toEqual(raster(rig, solve(rig), images).data);
  });

  it('loops its motions and only asks for faces it has', () => {
    for (const m of MOTIONS) {
      expect(motionFrame(rig, m, FRAMES[m])).toEqual(motionFrame(rig, m, 0));
      for (let f = 0; f < FRAMES[m]; f++) expect(['neutral', ...rig.faces]).toContain(motionFrame(rig, m, f).face);
    }
  });

  it.skipIf(stage === 'hatchling')('walks on its feet: they take turns, never sinking, one always down', () => {
    const lifted = new Set<string>();
    for (let f = 0; f < FRAMES.walk; f++) {
      const { pose, view } = motionFrame(rig, 'walk', f);
      const feet = solve(rig, pose, view).filter(p => /foot|far/.test(p.part.id)), rise = feet.map(p => p.part.pivot_world[1] - p.y);
      expect(Math.min(...rise)).toBe(0);
      feet.forEach((p, i) => { if (rise[i] > 0) lifted.add(p.part.id); });
    }
    expect(lifted.size).toBe(rig.parts.filter(p => /foot|far/.test(p.id)).length);
  });

  it('stays inside the picture however he moves', async () => {
    const images = await pictures(stage), pad = padOf(rig);
    for (const m of MOTIONS) for (let f = 0; f < FRAMES[m]; f++) {
      const { pose, face, view } = motionFrame(rig, m, f), out = raster(rig, solve(rig, pose, view), images, face);
      const touches = [...Array(out.width).keys()].some(x => out.data[x * 4 + 3]);
      expect([m, f, touches, pad > 0]).toEqual([m, f, false, true]);
    }
  });
});
