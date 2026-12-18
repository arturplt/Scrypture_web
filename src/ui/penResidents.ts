import { BIRDS, birdUrl, FLIGHT_CYCLE } from '../domain/birds';
import { FISHING, fishUrl } from '../domain/fishingBook';
import { LEP_ATLAS_URL, lepCell, LEPIDOPTERA } from '../domain/lepidoptera';
import { WILDLIFE, wildUrl } from '../domain/wildlifeBook';
import type { Resident } from '../domain/penWorld';

const birds = new Map(BIRDS.map((b) => [b.id, b]));
const fish = new Map(FISHING.map((b) => [b.id, b]));
const wildlife = new Map(WILDLIFE.map((b) => [b.id, b]));
const insects = new Map(LEPIDOPTERA.map((b, i) => [b.id, i]));

export function actorFrame(a: Resident, time: number) {
  const id = a.species.id, b = birds.get(id), f = fish.get(id), l = insects.get(id);
  if (b) {
    const moving = a.state !== 'sleep' && Math.hypot(a.target.x - a.x, a.target.y - a.y) > 0.5;
    const frame = moving ? FLIGHT_CYCLE[Math.floor(time * 9) % 4] : a.state === 'feed' ? Math.floor(time * 3) % 2 : 0;
    return { url: birdUrl(b), sx: frame * b.frame, sy: 0, w: b.frame, h: b.frame, foot: b.ground };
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
export function blitActor(
  g: CanvasRenderingContext2D,
  img: HTMLImageElement,
  f: ReturnType<typeof actorFrame>,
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

// A small hand-pixelled sleep cue. The sprite's ground anchor never moves.
export function sleepMark(g: CanvasRenderingContext2D, x: number, y: number, clock: number) {
  const rise = Math.floor(clock * 1.4) % 3;
  for (const [dx, dy, color] of [[1, 1, '#342940'], [0, 0, '#f7e7b0']] as const) {
    const left = x + dx, top = y + dy - rise;
    g.fillStyle = color;
    g.fillRect(left, top, 5, 1);
    for (let i = 1; i < 4; i++) g.fillRect(left + 4 - i, top + i, 1, 1);
    g.fillRect(left, top + 4, 5, 1);
  }
}
