import { birdFrame, birdLevel, birdWalkFrame } from '../domain/penBirdBehaviour';
import { BIRDS, PEN_BIRD, penBirdUrl } from '../domain/birds';
import { FISHING, fishUrl } from '../domain/fishingBook';
import { LEP_ATLAS_URL, lepCell, LEPIDOPTERA } from '../domain/lepidoptera';
import { WILDLIFE, wildUrl } from '../domain/wildlifeBook';
import type { Resident } from '../domain/penWorld';

const birds = new Map(BIRDS.map((b) => [b.id, b]));
const fish = new Map(FISHING.map((b) => [b.id, b]));
const wildlife = new Map(WILDLIFE.map((b) => [b.id, b]));
const insects = new Map(LEPIDOPTERA.map((b, i) => [b.id, i]));

interface ActorFrame {
  url: string;
  sx: number;
  sy: number;
  w: number;
  h: number;
  foot: number;
  stretch?: number;
}

export function actorFrame(a: Resident, time: number): ActorFrame {
  const id = a.species.id, b = birds.get(id), f = fish.get(id), l = insects.get(id);
  if (b) {
    const step = birdWalkFrame(a), level = birdLevel(a), { side, ground } = PEN_BIRD[level];
    const frame = step === undefined ? birdFrame(a, b, time) : 5 + step;
    return { url: penBirdUrl(b, level), sx: frame * side, sy: 0, w: side, h: side, foot: ground };
  }
  if (f) {
    const w = f.cell[1], h = f.h[1];
    return { url: fishUrl(id, 1), sx: a.state === 'sleep' ? 0 : (Math.floor(time * 6) % f.n) * w, sy: 0, w, h, foot: h / 2 };
  }
  if (l !== undefined) {
    const [sx, sy, w] = lepCell(0, l, a.state === 'rest' || a.state === 'sleep' ? 1 : Math.floor(time * 8) % 2 as 0 | 1);
    return { url: LEP_ATLAS_URL, sx, sy, w, h: w, foot: w };
  }
  const animal = wildlife.get(id)!;
  const pose = animal.poses;
  // Grooming nods between the feeding pose and standing; a stretch is the standing frame, longer and a little lower.
  const st = a.state === 'groom' ? (Math.floor(time * 3) % 2 ? 'feed' : 'rest') : a.state === 'stretch' ? 'rest' : a.state;
  const stretch = a.state === 'stretch' ? 1.14 : undefined;
  if (pose && (st === 'sleep' || st === 'feed' || st === 'alert')) {
    const labels = st === 'sleep'
      ? /^(sleep|curled|tuck|folded|closed)$/i
      : st === 'feed'
      ? /^(forage|feed)$/i
      : /^(alert|raised)$/i;
    let i = pose.labels.findIndex((v) => labels.test(v));
    if (i < 0 && st === 'sleep') i = pose.labels.findIndex((v) => /^(at rest|rest|low)$/i.test(v));
    if (i >= 0) {
      const w = pose.cell[1], h = pose.h[1];
      return { url: wildUrl(id, 'poses', 1), sx: i * w, sy: 0, w, h, foot: h - 1, ...(stretch ? { stretch } : {}) };
    }
  }
  const action = a.state === 'flee' || a.state === 'chase' ? 'run' : 'walk';
  const clip = animal.clips[action], [w, h] = clip.cell[1];
  const phase = ['rest', 'sleep', 'alert', 'feed', 'groom', 'stretch'].includes(a.state) ? 0 : a.phase;
  return {
    url: wildUrl(id, action, 1),
    sx: Math.floor(phase * clip.n) % clip.n * w,
    sy: 0,
    w,
    h,
    foot: Math.round(h * 0.88),
    ...(stretch ? { stretch } : {}),
  };
}
/** each walker's lowest pixel, by its picture (a pose: by the pose; a gait: the lowest of all its steps, so it still rises and falls) */
const soles = new Map<string, number>();
/** The frame with its foot at the walker's lowest pixel: small creatures are drawn in the middle of their cells, and would walk on air. */
export function onItsFeet(img: HTMLImageElement, f: ActorFrame): ActorFrame {
  const pose = f.url.includes('-poses-'), key = pose ? f.url + '|' + f.sx : f.url;
  let sole = soles.get(key);
  if (sole === undefined) {
    sole = f.foot;
    try {
      const c = document.createElement('canvas'), w = c.width = pose ? f.w : img.naturalWidth;
      c.height = f.h;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, pose ? f.sx : 0, f.sy, w, f.h, 0, 0, w, f.h);
      sole = soleOf(g.getImageData(0, 0, w, f.h).data, w, f.h) || f.foot;
    } catch { /* (its pixels cannot be read: it stays as it is) */ }
    soles.set(key, sole);
  }
  return sole < f.foot ? { ...f, foot: sole } : f;
}
/** the row just under the lowest solid pixel of a picture (RGBA, w × h); 0: it is empty */
export function soleOf(a: Uint8ClampedArray, w: number, h: number) {
  for (let i = w * h - 1; i >= 0; i--) if (a[i * 4 + 3] >= 128) return Math.floor(i / w) + 1;
  return 0;
}
export function blitActor(
  g: CanvasRenderingContext2D,
  img: HTMLImageElement,
  f: ActorFrame,
  x: number,
  y: number,
  dir: number,
  scale = 1,
) {
  const left = -Math.floor(f.w / 2);
  g.save();
  g.translate(x, y);
  g.scale(dir * (f.stretch ?? 1) * scale, (f.stretch ? .94 : 1) * scale);
  g.drawImage(img, f.sx, f.sy, f.w, f.h, left, -f.foot, f.w, f.h);
  g.restore();
}

let zed: HTMLCanvasElement | null = null;
// A small hand-pixelled sleep cue, painted once and copied. The sprite's ground anchor never moves.
export function sleepMark(g: CanvasRenderingContext2D, x: number, y: number, clock: number) {
  if (!zed) {
    zed = document.createElement('canvas'); zed.width = zed.height = 6;
    const k = zed.getContext('2d')!;
    for (const [at, color] of [[1, '#342940'], [0, '#f7e7b0']] as const) {
      k.fillStyle = color;
      k.fillRect(at, at, 5, 1);
      for (let i = 1; i < 4; i++) k.fillRect(at + 4 - i, at + i, 1, 1);
      k.fillRect(at, at + 4, 5, 1);
    }
  }
  g.drawImage(zed, x, y - Math.floor(clock * 1.4) % 3);
}
