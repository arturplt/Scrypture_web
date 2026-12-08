/** Bóbr's motions as poses, one per frame of a loop. Angles are the same for every stage; pixel slides grow with his size. */
import { quantize } from '../snap';
import type { Pose, Rig } from './rig';

export const MOTIONS = ['rest', 'idle', 'walk', 'talk', 'wave', 'cheer', 'ponder', 'startle', 'sulk', 'sleep'] as const;
export type Motion = (typeof MOTIONS)[number];

export const FRAMES: Record<Motion, number> = { rest: 1, idle: 32, walk: 8, talk: 8, wave: 8, cheer: 12, ponder: 16, startle: 8, sulk: 16, sleep: 16 };
export const SECONDS: Record<Motion, number> = { rest: 1, idle: 3, walk: 0.8, talk: 0.8, wave: 1, cheer: 0.9, ponder: 3, startle: 0.8, sulk: 3, sleep: 4 };

/** turns are stepped, so limbs do not shimmer through every fraction of a degree */
const deg = (a: number) => quantize(a, 0.5);
/** pixels at the adult's size, scaled to this stage; never rounded away to nothing */
const scaled = (rig: Rig) => (v: number) => (v ? Math.sign(v) * Math.max(1, Math.round(Math.abs(v) * rig.canvas[0] / 96)) : 0);
/** 0 → 1 → 0 while t is inside [from, to], 0 outside */
const pulse = (t: number, from: number, to: number) => (t > from && t < to ? Math.sin(((t - from) / (to - from)) * Math.PI) : 0);

const UPPERS = ['hind_far_upper', 'hind_near_upper', 'front_far_upper', 'front_near_upper'];

/** The body rises (negative) or sinks while his feet stay where they are. */
function squash(pose: Pose, y: number) {
  pose.torso = { ...pose.torso, y };
  for (const id of [...UPPERS, 'tail']) pose[id] = { ...pose[id], y: -y };
  return pose;
}

function idle(rig: Rig, t: number): Pose {
  const px = scaled(rig), breath = Math.round(px(2) * -Math.max(0, Math.sin(t * Math.PI * 4)));
  const slap = pulse(t, 0.52, 0.68) + 0.7 * pulse(t, 0.7, 0.84);
  return squash({
    tail: { a: deg(34 * slap) },
    // a long curious tilt one way, then a quick one back
    head: { a: deg(22 * pulse(t, 0.14, 0.5) - 16 * pulse(t, 0.76, 0.98)), x: Math.round(px(4) * (pulse(t, 0.14, 0.5) - pulse(t, 0.76, 0.98))), y: Math.round(breath / 2) },
    ear_near: { a: deg(-34 * (pulse(t, 0.06, 0.14) + pulse(t, 0.14, 0.22))) },
    ear_far: { a: deg(30 * (pulse(t, 0.08, 0.16) + pulse(t, 0.16, 0.24))) },
  }, breath);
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
  const px = scaled(rig), wave = Math.sin(t * Math.PI * 2), twice = Math.sin(t * Math.PI * 4);
  const pose: Pose = {
    torso: { y: Math.round(px(4) * -Math.abs(wave)), a: deg(4 * wave) },
    head: { a: deg(-4 * wave + 11 * twice), y: Math.round(px(3) * -twice) },
    tail: { a: deg(14 + 18 * wave) },
    ear_near: { a: deg(16 * Math.sin(t * Math.PI * 4 - 1)) },
    ear_far: { a: deg(-12 * Math.sin(t * Math.PI * 4 - 1)) },
  };
  // diagonal pairs step together
  const other = (t + 0.5) % 1, lift = px(7);
  leg(pose, 'front_near', t, 26, 38, lift);
  leg(pose, 'hind_far', t, 18, -26, lift);
  leg(pose, 'front_far', other, 26, 38, lift);
  leg(pose, 'hind_near', other, 18, -26, lift);
  return pose;
}

/** Body language. A front leg swings forward and up with a negative turn. */
function gesture(rig: Rig, motion: Motion, t: number): Pose {
  const px = scaled(rig), wave = Math.sin(t * Math.PI * 2), fast = Math.sin(t * Math.PI * 4);
  /** this many adult pixels, taken `k` of the way */
  const by = (v: number, k: number) => Math.round(px(v) * k);
  switch (motion) {
    // the mouth is painted on the head, so talking is the chin dropping and the head nodding along
    case 'talk': return squash({
      jaw: { y: fast > 0 ? px(5) : 0 }, head: { a: deg(16 * wave), x: by(3, wave), y: fast > 0 ? px(-4) : 0 },
      ear_near: { a: deg(16 * fast) }, ear_far: { a: deg(-12 * fast) }, tail: { a: deg(10 + 10 * wave) },
      front_near_upper: { a: deg(-22 * Math.max(0, wave)) }, front_near_lower: { a: deg(-30 * Math.max(0, wave)) },
    }, by(-1, Math.max(0, fast)));
    case 'wave': return squash({
      front_near_upper: { a: deg(-68 + 8 * fast) }, front_near_lower: { a: deg(-40 + 36 * fast) }, front_near_paw: { a: deg(24 * fast) },
      head: { a: deg(14 + 10 * wave), x: by(3, wave) }, ear_near: { a: deg(12 * fast) }, tail: { a: deg(16 + 16 * wave) },
    }, by(-2, Math.abs(wave)));
    case 'cheer': {
      // crouch, then leap with both arms up
      const air = Math.max(0, Math.sin((t - 0.25) * Math.PI / 0.75)) * (t > 0.25 ? 1 : 0), crouch = pulse(t, 0, 0.25);
      const pose: Pose = {
        torso: { y: by(4, crouch) + by(-10, air) },
        front_near_upper: { a: deg(-62 * air) }, front_near_lower: { a: deg(-30 * air) },
        front_far_upper: { a: deg(-36 * air) }, front_far_lower: { a: deg(-22 * air) },
        hind_near_upper: { a: deg(14 * air) }, hind_far_upper: { a: deg(10 * air) },
        head: { a: deg(8 * crouch - 16 * air) }, ear_near: { a: deg(18 * crouch - 28 * air) }, ear_far: { a: deg(-12 * crouch + 22 * air) },
        tail: { a: deg(-6 * crouch + 36 * air) },
      };
      // in the crouch his feet stay down
      return t <= 0.25 ? squash(pose, pose.torso.y!) : pose;
    }
    case 'ponder': return {
      front_near_upper: { a: deg(-46) }, front_near_lower: { a: deg(-62 + 14 * Math.sin(t * Math.PI * 8)) },
      head: { a: deg(26 * wave), x: by(5, wave) }, ear_far: { a: deg(28 * pulse(t, 0.3, 0.6)) }, ear_near: { a: deg(-28 * pulse(t, 0.7, 0.9)) },
      tail: { a: deg(18 * pulse(t, 0.4, 0.9)) },
    };
    case 'startle': {
      const jolt = pulse(t, 0, 0.75);
      return {
        torso: { y: by(-9, jolt) },
        head: { a: deg(-20 * jolt), y: by(-3, jolt) }, ear_near: { a: deg(-36 * jolt) }, ear_far: { a: deg(32 * jolt) }, tail: { a: deg(46 * jolt) },
        front_near_upper: { a: deg(-48 * jolt) }, front_far_upper: { a: deg(-28 * jolt) }, hind_near_upper: { a: deg(18 * jolt) },
      };
    }
    // a heavy droop with a long sigh
    case 'sulk': return squash({
      head: { a: deg(28 + 8 * wave), x: px(4), y: px(7) }, ear_near: { a: deg(-40) }, ear_far: { a: deg(30) }, tail: { a: deg(-6) },
    }, by(3, 0.6 + 0.4 * wave));
    case 'sleep': return squash({
      head: { a: deg(30 + 8 * wave), x: px(5), y: px(7) + by(3, Math.max(0, wave)) }, ear_near: { a: deg(-30 - 12 * pulse(t, 0.6, 0.72)) }, ear_far: { a: deg(22) },
    }, by(3, 0.5 - 0.5 * wave));
    default: return {};
  }
}

/** What he does with his body for what he is doing in the pen (`act` is a wander Act). */
export function motionForAct(act: string, talking: boolean, asleep: boolean): Motion {
  if (asleep) return 'sleep';
  if (talking) return 'talk';
  const by: Partial<Record<string, Motion>> = { walk: 'walk', pick: 'walk', celebrate: 'cheer', hop: 'cheer', beg: 'wave', ponder: 'ponder', startle: 'startle', sulk: 'sulk' };
  return by[act] ?? 'idle';
}

export function motionPose(rig: Rig, motion: Motion, frame: number): Pose {
  const n = FRAMES[motion], t = (((Math.floor(frame) % n) + n) % n) / n;
  return motion === 'idle' ? idle(rig, t) : motion === 'walk' ? walk(rig, t) : gesture(rig, motion, t);
}
