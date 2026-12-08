/** Bóbr's rig as pictures the rest of the app can use like any sprite: each frame is rendered once, scaled up from its native size, with his feet on the bottom row. */
import { useEffect, useState } from 'react';
import type { BobrStage } from '../domain';
import { FRAMES, motionPose, SECONDS, type Motion } from '../domain/rig/motions';
import { padOf, raster, type Pixels } from '../domain/rig/raster';
import { RIGS, solve, type RigStage } from '../domain/rig/rig';
import { useAppState } from '../data/hooks';
import { prefersReducedMotion } from './reducedMotion';

/** how many sprite pixels one rig pixel becomes: the small stages get more, so each is about as big as the drawn picture it stands in for, and he still grows */
const SPRITE_SCALE: Record<RigStage, number> = { hatchling: 3, young: 2.5, adult: 2, ancient: 2 };
export const rigStageOf = (stage: BobrStage): RigStage => (stage === 'MATURE' ? 'adult' : stage === 'YOUNG' ? 'young' : 'hatchling');

const parts = new Map<RigStage, Promise<Record<string, Pixels>>>();
const loaded = new Map<RigStage, Record<string, Pixels>>();
const frames = new Map<string, HTMLImageElement>();

export function loadParts(stage: RigStage) {
  let p = parts.get(stage);
  if (!p) {
    p = Promise.all(RIGS[stage].parts.map(part => new Promise<[string, Pixels]>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const g = c.getContext('2d');
        if (!g) return reject(new Error('no canvas'));
        g.drawImage(img, 0, 0);
        resolve([part.id, g.getImageData(0, 0, c.width, c.height)]);
      };
      img.onerror = () => reject(new Error(`Could not load ${part.id}`));
      img.src = `${import.meta.env.BASE_URL}assets/bobr-rig/${stage}/${part.id}.png`;
    }))).then(all => { const got = Object.fromEntries(all); loaded.set(stage, got); return got; });
    p.catch(() => parts.delete(stage));
    parts.set(stage, p);
  }
  return p;
}

/** One frame as a picture; null while the parts are still coming. */
export function rigImage(stage: RigStage, motion: Motion, frame: number): HTMLImageElement | null {
  const images = loaded.get(stage);
  if (!images) return null;
  const f = ((frame % FRAMES[motion]) + FRAMES[motion]) % FRAMES[motion], key = `${stage} ${motion} ${f}`;
  let img = frames.get(key);
  if (!img) {
    const rig = RIGS[stage], px = raster(rig, solve(rig, motionPose(rig, motion, f)), images);
    const small = document.createElement('canvas'), big = document.createElement('canvas');
    small.width = px.width; small.height = px.height;
    const data = small.getContext('2d')?.createImageData(px.width, px.height);
    if (!data) return null;
    data.data.set(px.data);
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

/** Whether the player has chosen the moving Bóbr (Settings > Bóbr's pen). */
export const useRigged = () => useAppState(s => !!s.settings.pen?.rigged);

/** The picture to show now for a moving Bóbr; null while he is switched off or not loaded (show the drawn one then). With motion reduced he sits still. */
export function useRigSprite(stage: RigStage, motion: Motion): string | null {
  const on = useRigged(), reduce = useAppState(s => !!s.settings.reduceMotion) || prefersReducedMotion();
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!on) { setSrc(null); return; }
    let live = true, timer: ReturnType<typeof setInterval> | undefined, frame = 0;
    const show = () => setSrc(rigImage(stage, reduce ? 'rest' : motion, frame)?.src ?? null);
    void loadParts(stage).then(() => {
      if (!live) return;
      show();
      if (!reduce) timer = setInterval(() => { frame = (frame + 1) % FRAMES[motion]; show(); }, (SECONDS[motion] * 1000) / FRAMES[motion]);
    }).catch(() => {});
    return () => { live = false; clearInterval(timer); };
  }, [on, stage, motion, reduce]);
  return on ? src : null;
}
