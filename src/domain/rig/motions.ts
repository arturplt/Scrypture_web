/** Bóbr's motions as poses and expressions, one per frame of a loop. Seated, his arms and legs are part of the picture: what moves is the head, the tail and all of him. Walking he is side-on, and his feet step. */
import { quantize } from '../snap';
import type { Face, Pose, Rig } from './rig';

export const MOTIONS = ['rest', 'idle', 'walk', 'talk', 'wave', 'cheer', 'ponder', 'startle', 'sulk', 'sleep'] as const;
export type Motion = (typeof MOTIONS)[number];

export const FRAMES: Record<Motion, number> = { rest: 1, idle: 64, walk: 8, talk: 8, wave: 8, cheer: 12, ponder: 16, startle: 8, sulk: 16, sleep: 16 };
export const SECONDS: Record<Motion, number> = { rest: 1, idle: 7, walk: 0.8, talk: 0.8, wave: 1, cheer: 0.9, ponder: 3, startle: 0.8, sulk: 3, sleep: 4 };

/** turns are stepped, so edges do not shimmer through every fraction of a degree */
const deg = (a: number) => quantize(a, 0.5);
/** 0 → 1 → 0 while t is inside [from, to], 0 outside */
const pulse = (t: number, from: number, to: number) => (t > from && t < to ? Math.sin(((t - from) / (to - from)) * Math.PI) : 0);
const ease = (k: number) => k * k * (3 - 2 * k);
/** 0, eased up to 1 by `up`, held until `down`, eased back to 0 by `to`: a movement that arrives and stays, as a look does */
const held = (t: number, from: number, up: number, down: number, to: number) =>
  t <= from || t >= to ? 0 : t < up ? ease((t - from) / (up - from)) : t > down ? ease((to - t) / (to - down)) : 1;

// the head is never turned: a tilt is a slide of whole pixels, which keeps his face exact
export interface Frame { pose: Pose; face: Face; /** which of the pictures: `walk` is the side-on one */ view?: string }

function frameOf(rig: Rig, motion: Motion, t: number): Frame {
  const wave = Math.sin(t * Math.PI * 2), fast = Math.sin(t * Math.PI * 4);
  /** pixels at the adult's size, scaled to this stage, taken `k` of the way */
  const px = (v: number, k = 1) => Math.round((v * rig.canvas[0] / 96) * k) || 0;
  // the tail hangs off one side or the other: a positive `lift` raises its end on either
  const tailPart = rig.parts.find(p => p.id === 'tail')!;
  const side = tailPart.pivot_world[0] < rig.ground_anchor[0] ? 1 : -1;
  const make = (face: Face, head: { a?: number; x?: number; y?: number }, lift = 0, body: { a?: number; y?: number } = {}): Frame =>
    ({ face, pose: { body: { a: deg(body.a ?? 0), y: body.y ?? 0 }, head: { x: (head.x ?? 0) + px((head.a ?? 0) / 5), y: head.y ?? 0 }, tail: { a: deg(side * lift) } } });

  // side-on, feet stepping in turn: each goes back along the ground, then swings forward in the air; the body rises over them
  if (motion === 'walk' && rig.parts.some(p => p.view === 'walk')) {
    const bob = px(-1.5, Math.abs(fast)), pose: Pose = { 'walk-body': { y: bob }, 'walk-tail': { a: deg(3 + 4 * wave) } };
    const step = (id: string, p: number) => { pose[id] = { x: px(4, Math.cos(p * Math.PI * 2)), y: px(-4, Math.max(0, -Math.sin(p * Math.PI * 2))) - bob }; };
    rig.parts.filter(p => p.view === 'walk' && /foot|far/.test(p.id)).forEach(p => {
      const foot = Number(p.id.slice(-1)), other = p.id.includes('far') ? 0.5 : 0;
      step(p.id, (t + foot * 0.5 + other) % 1);
    });
    return { face: 'neutral', pose, view: 'walk' };
  }

  switch (motion) {
    // breathing, one long look to the side, a blink or two and a lazy pat of the tail
    case 'idle': {
      const look = held(t, 0.16, 0.26, 0.5, 0.62), breath = Math.max(0, Math.sin(t * Math.PI * 4));
      return make(
        pulse(t, 0.14, 0.18) || pulse(t, 0.78, 0.82) ? 'blink' : 'neutral',
        { a: 5 * look - 1.5 * pulse(t, 0.66, 0.96), x: px(1, look), y: px(1, breath) },
        9 * pulse(t, 0.62, 0.76) + 5 * pulse(t, 0.78, 0.9));
    }
    // (the hatchling only) a waddle: he rocks from side to side and hops along in his shell
    case 'walk': return make('happy', { a: -3 * wave, y: px(1, Math.abs(wave)) }, 4 + 4 * wave, { a: 3 * wave, y: px(-3, Math.abs(wave)) });
    case 'talk': return make(fast > 0 ? 'open' : 'neutral', { a: 3 * wave, y: px(-1, Math.max(0, fast)) }, 2 + 2 * wave);
    case 'wave': return make('happy', { a: 5 * wave, x: px(1, wave) }, 5 + 5 * wave, { a: 2 * fast, y: px(-2, Math.abs(fast)) });
    case 'cheer': {
      // crouch, then a hop
      const crouch = pulse(t, 0, 0.25), air = pulse(t, 0.25, 1);
      return make(air ? 'open' : 'happy', { y: px(2, crouch) + px(-1, air) }, 10 * air, { y: px(1, crouch) + px(-6, air) });
    }
    case 'ponder': return make('curious', { a: 6 * wave, x: px(1, wave) }, 5 * pulse(t, 0.4, 0.9));
    case 'startle': {
      const jolt = pulse(t, 0, 0.75);
      return make('surprised', { a: -5 * jolt, y: px(-2, jolt) }, 8 * jolt, { y: px(-4, jolt) });
    }
    case 'sulk': return make('sad', { a: 5, x: px(1), y: px(3) + px(1, wave) }, -3);
    case 'sleep': return make('sleep', { a: 5, x: px(1), y: px(3) + px(1, wave) });
    default: return make('neutral', {});
  }
}

export function motionFrame(rig: Rig, motion: Motion, frame: number): Frame {
  const n = FRAMES[motion], t = (((Math.floor(frame) % n) + n) % n) / n;
  return frameOf(rig, motion, t);
}

/** What he does with his body for what he is doing in the pen (`act` is a wander Act). */
export function motionForAct(act: string, talking: boolean, asleep: boolean): Motion {
  if (asleep) return 'sleep';
  if (talking) return 'talk';
  const by: Partial<Record<string, Motion>> = { walk: 'walk', pick: 'walk', celebrate: 'cheer', hop: 'cheer', beg: 'wave', ponder: 'ponder', startle: 'startle', sulk: 'sulk' };
  return by[act] ?? 'idle';
}
