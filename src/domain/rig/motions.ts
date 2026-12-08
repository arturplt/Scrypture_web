/** Bóbr's motions as poses, one per frame of a loop. Angles are the same for every stage; pixel slides grow with his size. */
import { quantize } from '../snap';
import type { Pose, Rig } from './rig';

export const MOTIONS = ['rest', 'idle', 'walk'] as const;
export type Motion = (typeof MOTIONS)[number];

export const FRAMES: Record<Motion, number> = { rest: 1, idle: 32, walk: 8 };
export const SECONDS: Record<Motion, number> = { rest: 1, idle: 4, walk: 0.8 };

/** turns are stepped, so limbs do not shimmer through every fraction of a degree */
const deg = (a: number) => quantize(a, 0.5);
/** pixels at the adult's size, scaled to this stage; never rounded away to nothing */
const scaled = (rig: Rig) => (v: number) => (v ? Math.sign(v) * Math.max(1, Math.round(Math.abs(v) * rig.canvas[0] / 96)) : 0);
/** 0 → 1 → 0 while t is inside [from, to], 0 outside */
const pulse = (t: number, from: number, to: number) => (t > from && t < to ? Math.sin(((t - from) / (to - from)) * Math.PI) : 0);

const UPPERS = ['hind_far_upper', 'hind_near_upper', 'front_far_upper', 'front_near_upper'];

function idle(rig: Rig, t: number): Pose {
  const px = scaled(rig);
  const breath = Math.sin(t * Math.PI * 4) > 0.3 ? px(-1) : 0;
  const pose: Pose = {
    torso: { y: breath },
    tail: { y: -breath, a: deg(14 * pulse(t, 0.55, 0.68) + 10 * pulse(t, 0.7, 0.8)) },
    head: { a: deg(5 * pulse(t, 0.2, 0.5) - 3 * pulse(t, 0.8, 0.98)) },
    ear_near: { a: deg(-16 * pulse(t, 0.1, 0.18)) },
    ear_far: { a: deg(14 * pulse(t, 0.12, 0.2)) },
  };
  // the legs stay where they are while the body breathes over them
  for (const id of UPPERS) pose[id] = { y: -breath };
  return pose;
}

/** One leg at phase p: the first half on the ground, going from front to back; the second half lifted, swinging forward. */
function leg(pose: Pose, name: string, p: number, reach: number, bend: number, lift: number) {
  const swing = p >= 0.5, s = swing ? Math.sin((p - 0.5) * Math.PI * 2) : 0;
  const upper = deg(swing ? reach * Math.cos((p - 0.5) * Math.PI * 2) : -reach * Math.cos(p * Math.PI * 2));
  const lower = deg(bend * s);
  pose[`${name}_upper`] = { a: upper };
  pose[`${name}_lower`] = { a: lower };
  // the paw stays level
  pose[`${name}_paw`] = { a: -(upper + lower), floor: Math.round(lift * s) };
}

function walk(rig: Rig, t: number): Pose {
  const px = scaled(rig), wave = Math.sin(t * Math.PI * 2), bob = Math.abs(wave) > 0.9 ? px(-1) : 0;
  const pose: Pose = {
    torso: { y: bob },
    head: { a: deg(3 * Math.sin(t * Math.PI * 4)) },
    tail: { a: deg(6 + 6 * wave) },
    ear_near: { a: deg(4 * Math.sin(t * Math.PI * 4 - 1)) },
  };
  // diagonal pairs step together
  const other = (t + 0.5) % 1, lift = px(3);
  leg(pose, 'front_near', t, 14, 20, lift);
  leg(pose, 'hind_far', t, 10, -14, lift);
  leg(pose, 'front_far', other, 14, 20, lift);
  leg(pose, 'hind_near', other, 10, -14, lift);
  return pose;
}

export function motionPose(rig: Rig, motion: Motion, frame: number): Pose {
  const n = FRAMES[motion], t = (((Math.floor(frame) % n) + n) % n) / n;
  return motion === 'idle' ? idle(rig, t) : motion === 'walk' ? walk(rig, t) : {};
}
