import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { FRAMES, motionFrame, MOTIONS } from './motions';
import { padOf, raster, type Pixels } from './raster';
import { imageNames, nudged, RIG_STAGES, RIGS, solve, type RigStage } from './rig';

const load = async (path: string): Promise<Pixels> => {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const pictures = async (stage: RigStage) =>
  Object.fromEntries(
    await Promise.all(
      imageNames(RIGS[stage]).map(async (name) => [name, await load(`public/assets/bobr-rig/${stage}/${name}.png`)] as const),
    ),
  );

describe.each(RIG_STAGES)('Bóbr rig, %s', (stage) => {
  const rig = RIGS[stage];

  it('has every picture, and moving pivots leaves the rest pose alone', async () => {
    const images = await pictures(stage);
    if (stage === 'hatchling') {
      const cap = images.cap;
      expect(cap.data.findIndex((v, i) => i % 4 === 3 && v > 0)).toBeGreaterThan(cap.width * 4);
    }
    const moved = nudged(rig, { head: [3, -2], tail: [-1, 4] });
    expect(raster(moved, solve(moved), images).data).toEqual(raster(rig, solve(rig), images).data);
  });

  it('loops its motions and only asks for faces it has', () => {
    for (const m of MOTIONS) {
      expect(motionFrame(rig, m, FRAMES[m])).toEqual(motionFrame(rig, m, 0));
      for (let f = 0; f < FRAMES[m]; f++) expect(['neutral', ...rig.faces]).toContain(motionFrame(rig, m, f).face);
    }
  });

  it('foreshortens the left eye and brings the right eye closer during a turn', async () => {
    const images = await pictures(stage);
    function area(id: string, frame: number) {
      const { pose, face } = motionFrame(rig, 'turn', frame);
      const eye = solve(rig, pose).filter((p) => p.part.id === id);
      return raster(rig, eye, images, face).data.filter((v, j) => j % 4 === 3 && v > 0).length;
    }
    for (const id of ['eye', 'eyeBack']) {
      const areas = [0, 2, 6, 10, 11].map((i) => area(id, i));
      expect(areas[4]).toBe(areas[0]);
      expect(areas[3]).toBe(areas[1]);
      const sign = id === 'eye' ? -1 : 1;
      expect(sign * (areas[1] - areas[0])).toBeGreaterThan(0);
      expect(sign * (areas[2] - areas[1])).toBeGreaterThan(0);
    }
    expect(area('eyeBack', 6)).toBeGreaterThan(area('eye', 6));
  });

  it('opens the jaw through the yawn with the eyes shut and the mouth visible', async () => {
    const images = await pictures(stage);
    const opening = Array.from({ length: FRAMES.yawn }, (_, i) => {
      const { pose, face } = motionFrame(rig, 'yawn', i);
      if (i >= 2 && i <= 9) expect(face).toBe('sleep');
      const parts = solve(rig, pose);
      const full = raster(rig, parts, images, face);
      const without = raster(
        rig,
        parts.filter((p) => p.part.id !== 'mouth'),
        images,
        face,
      );
      // Visible dark pixels inside the open mouth, excluding the nose.
      const start = (parts.find((p) => p.part.id === 'mouth')!.y + padOf(rig) + 3) * full.width * 4;
      let dark = 0;
      for (let j = start; j < full.data.length; j += 4)
        if (full.data[j + 3] && full.data[j] < 80 && full.data[j] !== without.data[j]) dark++;
      return dark;
    });
    expect(opening[6]).toBeGreaterThan(opening[3]);
    expect(opening[3]).toBeGreaterThan(opening[0]);
    expect(opening[11]).toBe(opening[0]);
  });

  it('keeps the face visible through travel and turns', async () => {
    const images = await pictures(stage);
    for (const m of ['walk', 'run', 'carry', 'enter', 'turn'] as const)
      for (let i = 0; i < FRAMES[m]; i++) {
        const { pose, face, view } = motionFrame(rig, m, i);
        const parts = solve(rig, pose, view);
        const full = raster(rig, parts, images, face);
        for (const eye of ['eye', 'eyeBack', 'mouth', ...(stage === 'ancient' ? ['glasses'] : [])]) {
          const without = raster(
            rig,
            parts.filter((p) => p.part.id !== eye),
            images,
            face,
          );
          expect(
            full.data.some((v, j) => v !== without.data[j]),
            [stage, m, i, eye].join(' '),
          ).toBe(true);
        }
      }
  });

  it.skipIf(stage === 'hatchling')('keeps at least one front and one hind paw grounded while all four take turns', () => {
    for (const m of ['walk', 'run', 'carry', 'enter'] as const) {
      const lifted = new Set<string>();
      for (let f = 0; f < FRAMES[m]; f++) {
        const { pose, view } = motionFrame(rig, m, f);
        const parts = solve(rig, pose, view);
        for (const suffix of ['Paw', '-foot']) {
          const feet = parts.filter((p) => p.part.id.endsWith(suffix));
          const rise = feet.map((p) => (suffix === 'Paw' ? rig.canvas[1] - 1 : p.part.pivot_world[1]) - p.y);
          expect(Math.min(...rise)).toBe(0);
          feet.forEach((p, i) => {
            if (rise[i] > 0) lifted.add(p.part.id);
          });
        }
      }
      expect(lifted.size).toBe(4);
    }
  });

  it('sleeps low with the head, paws and tail still while the chest rises', async () => {
    const images = await pictures(stage);
    const anchored = ['head', 'nearPaw', 'backPaw', stage === 'hatchling' ? 'shell' : 'paddle'];
    const heights = new Set<number>();
    let first: number[][] | undefined;
    let firstPixels: Uint8ClampedArray | undefined;
    let breathing = false;
    for (let i = 0; i < FRAMES.sleep; i++) {
      const { pose, face } = motionFrame(rig, 'sleep', i);
      expect(face).toBe('sleep');
      const placed = solve(rig, pose);
      const anchors = anchored.map((id) => {
        const p = placed.find((p) => p.part.id === id)!;
        return [p.x, p.y, p.angle];
      });
      first ??= anchors;
      expect(anchors).toEqual(first);
      expect(anchors[0][1]).toBeGreaterThan(rig.canvas[1] * 0.75);
      heights.add(placed.find((p) => p.part.id === 'body')!.y);
      const pixels = raster(rig, placed, images, face).data;
      firstPixels ??= pixels;
      if (pixels.some((v, j) => v !== firstPixels![j])) breathing = true;
    }
    expect(heights.size).toBeGreaterThan(1);
    expect(breathing).toBe(true);
  });

  it('stays inside the picture however he moves', async () => {
    const images = await pictures(stage),
      pad = padOf(rig);
    for (const m of MOTIONS)
      for (let f = 0; f < FRAMES[m]; f++) {
        const { pose, face, view } = motionFrame(rig, m, f),
          out = raster(rig, solve(rig, pose, view), images, face);
        const touches = [...Array(out.width).keys()].some((x) => out.data[x * 4 + 3]);
        const belowGround = out.data.subarray((out.height - pad) * out.width * 4).some(Boolean);
        expect([m, f, belowGround]).toEqual([m, f, false]);
        expect([m, f, touches, pad > 0]).toEqual([m, f, false, true]);
      }
  });
});

describe.each(RIG_STAGES)('Articulation, %s', (stage) => {
  const rig = RIGS[stage];
  it('resolves all attachments and sprite variants on both sides', () => {
    const names = new Set(imageNames(rig));
    const ids = new Set(rig.parts.map((p) => p.id));
    expect(ids.size).toBe(rig.parts.length);
    for (const p of rig.parts) {
      if (p.parent) expect(ids.has(p.parent)).toBe(true);
      expect(p.pivot.every(Number.isInteger)).toBe(true);
    }
    for (const side of ['near', 'back']) {
      for (const limb of ['Arm', 'Forearm', 'Paw', ...(stage === 'hatchling' ? [] : ['Thigh', 'Shin', '-foot'])]) {
        expect(ids.has(side + limb)).toBe(true);
      }
    }
    for (const m of MOTIONS)
      for (let i = 0; i < FRAMES[m]; i++) {
        const { pose, view } = motionFrame(rig, m, i);
        for (const p of solve(rig, pose, view)) if (p.variant) expect(names.has(p.part.id + '@' + p.variant)).toBe(true);
      }
  });

  it('keeps the shell anchored during idle or a planted foot fixed as the ground scrolls', () => {
    const position = (m: 'idle' | 'walk', i: number, id: string) => {
      const { pose, view } = motionFrame(rig, m, i);
      return solve(rig, pose, view).find((p) => p.part.id === id)!;
    };
    if (stage === 'hatchling') {
      for (let i = 0; i < FRAMES.idle; i++) expect(position('idle', i, 'shell')).toEqual(position('idle', 0, 'shell'));
      return;
    }
    for (const side of ['near', 'back']) {
      for (const limb of ['-foot', 'Paw']) {
        const start = (side === 'near' ? 0 : 4) + (limb === 'Paw' ? 5 : 0);
        const x = Array.from(
          { length: 5 },
          (_, i) => position('walk', start + i, side + limb).x + Math.round((i * Math.round(rig.canvas[0] / 12)) / 2),
        );
        expect(Math.max(...x) - Math.min(...x)).toBeLessThanOrEqual(1);
      }
    }
  });
});
