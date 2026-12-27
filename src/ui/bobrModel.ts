/**
 * Bóbr's 3D model as pictures, for wherever he is shown without Arthur: the intro, the story, the mind games' boards, the canvas games, small icons.
 * It is the model that walks the Pen (arthurActors.js), a little nearer. Each frame is drawn once, when first wanted, with his feet on the bottom row.
 */
import { useEffect, useState } from 'react';
import type { BobrStage } from '../domain';
import { useAppState } from '../data/hooks';
import { createBober } from './arthurActors';
import { prefersReducedMotion } from './reducedMotion';

export const BOBR_AGES = ['hatchling', 'baby', 'young', 'adult', 'ancient'] as const;
export type BobrAge = (typeof BOBR_AGES)[number];
export const ageOf = (stage: BobrStage, level = 1): BobrAge =>
  stage === 'HATCHLING' ? (level >= 2 ? 'baby' : 'hatchling') : stage === 'ANCIENT' ? 'ancient' : stage === 'MATURE' ? 'adult' : 'young';
/** his model's number (arthurActors.d.ts). The pack's Adult F is not used: nothing says which he is. */
export const MODEL: Record<BobrAge, number> = { hatchling: 0, baby: 1, young: 2, adult: 3, ancient: 5 };

/** `act` in the model, pictures per round, seconds per round, how far he is turned; `at`: held at this moment of the act */
const MOVES = {
  rest: { act: 'Idle', frames: 1, seconds: 1, yaw: 0.6 },
  idle: { act: 'Idle', frames: 16, seconds: 3, yaw: 0.6 },
  walk: { act: 'Walk', frames: 12, seconds: 0.8, yaw: 1.1 },
  talk: { act: 'Talk', frames: 24, seconds: 2.4, yaw: 0.6 },
  cheer: { act: 'Cheer', frames: 12, seconds: 1.2, yaw: 0.6 },
  sniff: { act: 'Sniff', frames: 12, seconds: 1.75, yaw: 0.6 },
  sulk: { act: 'Lie down', frames: 1, seconds: 1, yaw: 0.6, at: 0.5 },
  sleep: { act: 'Sleep', frames: 12, seconds: 3.5, yaw: 0.6 },
} as const;
export type BobrMove = keyof typeof MOVES;
export const BOBR_MOVES = Object.keys(MOVES) as BobrMove[];
export const framesOf = (move: BobrMove) => MOVES[move].frames;

const N = 96, ZOOM = 0.9, TILT = -0.35;
/** screen pixels to one pixel of the model */
const TEXEL = 2;
/** What is kept of the model's square picture, in its own pixels: `w` round the middle, `h` rows ending with `foot`. */
const BOX: Record<BobrAge, { w: number; h: number; foot: number }> = {
  hatchling: { w: 34, h: 40, foot: 69 },
  baby: { w: 48, h: 40, foot: 71 },
  young: { w: 60, h: 48, foot: 73 },
  adult: { w: 72, h: 56, foot: 75 },
  ancient: { w: 76, h: 58, foot: 75 },
};
export const bobrSize = (age: BobrAge) => ({ width: BOX[age].w * TEXEL, height: BOX[age].h * TEXEL });

type Model = ReturnType<typeof createBober>;
const models = new Map<string, Model>();
function modelOf(age: BobrAge, star: boolean): Model {
  const key = age + star;
  let m = models.get(key);
  if (!m) models.set(key, m = createBober(MODEL[age], star));
  return m;
}
// The renderer only wants somewhere to make its picture; the pixels are read from its buffer, so no canvas is needed.
const g = { createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }), putImageData() {} };
const easel = { width: N, height: N, getContext: () => g } as unknown as HTMLCanvasElement;

/** The whole square picture of one frame, RGBA. It is the renderer's own buffer: use it before the next one is drawn. */
export function bobrPixels(age: BobrAge, move: BobrMove, frame: number, star = false): { size: number; data: Uint8ClampedArray } {
  const m = modelOf(age, star), v = MOVES[move];
  m.render(easel, N, v.yaw, TILT, v.act, 'at' in v ? v.at : (((frame % v.frames) + v.frames) % v.frames) / v.frames, false, true, ZOOM);
  return { size: N, data: m.buffers[N].pic.data };
}
/** the part of that picture that is shown */
export const bobrBox = (age: BobrAge) => { const { w, h, foot } = BOX[age]; return { left: (N - w) / 2, top: foot - h + 1, w, h }; };

const frames = new Map<string, HTMLCanvasElement>();
/** One frame, ready to draw. `star`: the Starwatcher, ancient Bóbr in his night cloak. */
export function bobrFrame(age: BobrAge, move: BobrMove, frame: number, star = false): HTMLCanvasElement {
  const n = framesOf(move), f = ((frame % n) + n) % n, key = `${age} ${move} ${f}${star ? ' star' : ''}`;
  let c = frames.get(key);
  if (c) return c;
  const { size, data } = bobrPixels(age, move, f, star), { left, top } = bobrBox(age), { width, height } = bobrSize(age);
  c = document.createElement('canvas');
  c.width = width; c.height = height;
  const ctx = c.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(width, height), to = new Uint32Array(img.data.buffer), from = new Uint32Array(data.buffer);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) to[y * width + x] = from[(top + Math.floor(y / TEXEL)) * size + left + Math.floor(x / TEXEL)];
    ctx.putImageData(img, 0, 0);
  }
  frames.set(key, c);
  return c;
}

/** The frame a move is on at `ms`. */
export const frameAt = (move: BobrMove, ms: number) => Math.floor((ms / 1000 / MOVES[move].seconds) * framesOf(move)) % framesOf(move);
/** The frame of his walk after `px` screen pixels of ground. */
export const strideFrame = (age: BobrAge, px: number) => Math.round((px / (modelOf(age, false).stride * (N * ZOOM / 64) * TEXEL)) * framesOf('walk'));

/** For canvas games: the frames of these moves drawn ahead, so that nothing is drawn for the first time in play; returns him standing. */
export function readyBobr(age: BobrAge, moves: BobrMove[]) {
  for (const m of moves) for (let f = 0; f < framesOf(m); f++) bobrFrame(age, m, f);
  return bobrFrame(age, 'rest', 0);
}
/** The picture for this moment in a canvas game; he stands still when motion is reduced. */
export const liveBobr = (age: BobrAge, move: BobrMove) => prefersReducedMotion() ? bobrFrame(age, 'rest', 0) : bobrFrame(age, move, frameAt(move, performance.now()));

const urls = new WeakMap<HTMLCanvasElement, string>();
const urlOf = (c: HTMLCanvasElement) => { let u = urls.get(c); if (!u) urls.set(c, u = c.toDataURL()); return u; };
/** a still picture of him */
export const bobrUrl = (age: BobrAge) => urlOf(bobrFrame(age, 'rest', 0));

/** The picture to show now for a moving Bóbr. With motion reduced he stands still. */
export function useBobr(age: BobrAge, move: BobrMove, star = false): string {
  const reduce = useAppState(s => !!s.settings.reduceMotion) || prefersReducedMotion(), shown = reduce ? 'rest' : move, n = framesOf(shown);
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    setFrame(0);
    if (n < 2) return;
    const timer = setInterval(() => setFrame(f => (f + 1) % n), (MOVES[shown].seconds * 1000) / n);
    return () => clearInterval(timer);
  }, [age, shown, star, n]);
  return urlOf(bobrFrame(age, shown, frame, star));
}
