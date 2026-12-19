/** Bóbr's rig as pictures the rest of the app can use like any sprite: each frame is rendered once, at its native size, with his feet on the bottom row. */
import { useEffect, useState } from 'react';
import type { BobrStage } from '../domain';
import { FRAMES, motionFrame, SECONDS, type Motion } from '../domain/rig/motions';
import { padOf, raster, type Pixels } from '../domain/rig/raster';
import { loadPenAtlas } from './penBobr';
import tiles from '../assets/pen/tiles.json';
import { RIGS, solve, type RigStage } from '../domain/rig/rig';
import { useAppState } from '../data/hooks';
import { prefersReducedMotion } from './reducedMotion';
import { starCloak } from '../domain/rig/starCloak';

export const rigStageOf = (stage: BobrStage, level = 1): RigStage => stage === 'HATCHLING' && level >= 2 ? 'baby' : (stage === 'ANCIENT' ? 'ancient' : stage === 'MATURE' ? 'adult' : stage === 'YOUNG' ? 'young' : 'hatchling');

const parts = new Map<RigStage, Promise<Record<string, Pixels>>>();
const loaded = new Map<RigStage, Record<string, Pixels>>();
const frames = new Map<string, HTMLImageElement>();

export function loadParts(stage: RigStage) {
  let p = parts.get(stage);
  if (!p) {
    // Share the packed atlas with the Pen, including its trim offsets.
    p = loadPenAtlas(stage).then(atlas => {
      const got: Record<string, Pixels> = {};
      for (const [name, [x,y,width,height,left,top]] of Object.entries(tiles[stage])) {
        const data = new Uint8ClampedArray(width * height * 4);
        for (let j=0;j<height;j++) {
          const start=((y+j)*atlas.width+x)*4;
          data.set(atlas.data.subarray(start,start+width*4),j*width*4);
        }
        got[name]={data,width,height,left,top};
      }
      loaded.set(stage,got);
      return got;
    });
    p.catch(() => parts.delete(stage));
    parts.set(stage, p);
  }
  return p;
}

/** One frame as a picture; null while the parts are still coming. `star`: in the Starwatcher's night cloak (domain/rig/starCloak.ts). */
export function rigImage(stage: RigStage, motion: Motion, frame: number, star = false): HTMLImageElement | null {
  const images = loaded.get(stage);
  if (!images) return null;
  const f = ((frame % FRAMES[motion]) + FRAMES[motion]) % FRAMES[motion], key = `${stage} ${motion} ${f}${star ? ' star' : ''}`;
  let img = frames.get(key);
  if (!img) {
    const rig = RIGS[stage], { pose, face, view } = motionFrame(rig, motion, f), px = raster(rig, solve(rig, pose, view), images, face);
    // Clip the transparent padding below the feet without resampling any pixels.
    const canvas = document.createElement('canvas');
    canvas.width = px.width;
    canvas.height = rig.canvas[1] + padOf(rig);
    const g = canvas.getContext('2d');
    if (!g) return null;
    const data = g.createImageData(canvas.width, canvas.height);
    data.data.set(px.data.subarray(0, data.data.length));
    if (star) starCloak(data.data, px.width);
    g.putImageData(data, 0, 0);
    img = new Image();
    img.src = canvas.toDataURL();
    frames.set(key, img);
  }
  return img;
}

/** For canvas games: the rig's frames for these motions, made ready ahead; returns his sitting picture. */
export async function readyRig(stage: RigStage, motions: Motion[]) {
  await loadParts(stage);
  const all = ['rest' as const, ...motions].flatMap(m => Array.from({ length: FRAMES[m] }, (_, f) => rigImage(stage, m, f)!));
  await Promise.all(all.map(img => img.decode().catch(() => {})));
  return all[0];
}

/** The picture for this moment in a canvas game; `still` (the sitting one) when motion is reduced or the frame is not ready. */
export function liveRig(stage: RigStage, motion: Motion, still: HTMLImageElement) {
  const img = prefersReducedMotion() ? null : rigImage(stage, motion, frameAt(motion, performance.now()));
  return img?.complete ? img : still;
}

/** The frame a motion is on at `ms`. */
export const frameAt = (motion: Motion, ms: number) => Math.floor((ms / 1000 / SECONDS[motion]) * FRAMES[motion]) % FRAMES[motion];

/** The picture to show now for a moving Bóbr; null until it is loaded (show the drawn one then). With motion reduced he sits still. */
export function useRigSprite(stage: RigStage, motion: Motion, star = false): string | null {
  const reduce = useAppState(s => !!s.settings.reduceMotion) || prefersReducedMotion();
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true, timer: ReturnType<typeof setInterval> | undefined, frame = 0;
    const show = () => setSrc(rigImage(stage, reduce ? 'rest' : motion, frame, star)?.src ?? null);
    void loadParts(stage).then(() => {
      if (!live) return;
      show();
      if (!reduce) timer = setInterval(() => { frame = (frame + 1) % FRAMES[motion]; show(); }, (SECONDS[motion] * 1000) / FRAMES[motion]);
    }).catch(() => {});
    return () => { live = false; clearInterval(timer); };
  }, [stage, motion, reduce, star]);
  return src;
}
