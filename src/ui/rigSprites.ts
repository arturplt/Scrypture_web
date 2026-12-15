/** Bóbr's rig as pictures the rest of the app can use like any sprite: each frame is rendered once, scaled up from its native size, with his feet on the bottom row. */
import { useEffect, useState } from 'react';
import type { BobrStage } from '../domain';
import { FRAMES, motionFrame, SECONDS, type Motion } from '../domain/rig/motions';
import { padOf, raster, type Pixels } from '../domain/rig/raster';
import { imageNames, RIGS, solve, type RigStage } from '../domain/rig/rig';
import { useAppState } from '../data/hooks';
import { prefersReducedMotion } from './reducedMotion';
import { starCloak } from '../domain/rig/starCloak';

/** how many sprite pixels one rig pixel becomes: the small stages get more, so each is about as big as the drawn picture it stands in for. Whole numbers only, or his pixels come out uneven */
export const SPRITE_SCALE: Record<RigStage, number> = { hatchling: 3, young: 3, adult: 2, ancient: 2 };
export const rigStageOf = (stage: BobrStage): RigStage => (stage === 'ANCIENT' ? 'ancient' : stage === 'MATURE' ? 'adult' : stage === 'YOUNG' ? 'young' : 'hatchling');

const parts = new Map<RigStage, Promise<Record<string, Pixels>>>();
const loaded = new Map<RigStage, Record<string, Pixels>>();
const frames = new Map<string, HTMLImageElement>();

export function loadParts(stage: RigStage) {
  let p = parts.get(stage);
  if (!p) {
    p = Promise.all(imageNames(RIGS[stage]).map(name => new Promise<[string, Pixels]>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const g = c.getContext('2d');
        if (!g) return reject(new Error('no canvas'));
        g.drawImage(img, 0, 0);
        resolve([name, g.getImageData(0, 0, c.width, c.height)]);
      };
      img.onerror = () => reject(new Error(`Could not load ${name}`));
      img.src = `${import.meta.env.BASE_URL}assets/bobr-rig/${stage}/${name}.png`;
    }))).then(all => { const got = Object.fromEntries(all); loaded.set(stage, got); return got; });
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
    const small = document.createElement('canvas'), big = document.createElement('canvas');
    small.width = px.width; small.height = px.height;
    const data = small.getContext('2d')?.createImageData(px.width, px.height);
    if (!data) return null;
    data.data.set(px.data);
    if (star) starCloak(data.data, px.width);
    small.getContext('2d')!.putImageData(data, 0, 0);
    const height = rig.canvas[1] + padOf(rig), k = SPRITE_SCALE[stage];   // (the room under his feet is cut off)
    big.width = px.width * k; big.height = height * k;
    const g = big.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    g.drawImage(small, 0, 0, px.width, height, 0, 0, big.width, big.height);
    img = new Image();
    img.width = big.width; img.height = big.height;
    img.src = big.toDataURL();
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
