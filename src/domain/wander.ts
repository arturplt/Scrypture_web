/**
 * Bóbr wandering in his pen: he walks (the scenery slides past), stops, looks around, and when something lies on the ground he
 * often heads for it and picks it up. Positions are in pen widths (1 = the width of the pen), so it looks the same at any size.
 * `pos` is where he stands in the pen's endless world; an item at `x` is on screen at `x - pos` from the middle.
 */
import type { Emotion } from './bobr';

export type RestAct = 'idle' | 'look' | 'sit' | 'stretch' | 'shiver' | 'hop' | 'startle' | 'ponder' | 'sulk';
export type Act = 'walk' | 'pick' | 'celebrate' | RestAct;

/** The acts he rests in between walks, with how long each lasts (seconds: minimum, plus up to `spread` more) and how likely it is in general. */
export const REST_ACTS: readonly RestAct[] = ['idle', 'look', 'sit', 'stretch', 'shiver', 'hop', 'startle', 'ponder', 'sulk'];
export const ACT_TIME: Record<Act, readonly [number, number]> = {
  walk: [2, 3], pick: [0.5, 0], celebrate: [1.2, 0.6],
  idle: [1, 1.5], look: [2, 2], sit: [2.5, 2], stretch: [1.5, 0.8], shiver: [1.8, 1], hop: [1.1, 0.5], startle: [0.8, 0.4], ponder: [2, 1.2], sulk: [2, 1.5],
};
const REST_WEIGHT: Record<RestAct, number> = { idle: 3, look: 3, sit: 1, stretch: 1, shiver: 0, hop: 0.5, startle: 0.4, ponder: 1, sulk: 0 };
/** What his mood changes about it: a sleepy Bóbr sits and stretches, an excited one hops, a sad one sits, shivers and sulks, a hungry one ponders and sulks. */
const MOOD_WEIGHT: Partial<Record<Emotion, Partial<Record<RestAct, number>>>> = {
  HAPPY: { hop: 2, stretch: 1.5 },
  EXCITED: { hop: 5, idle: 1, startle: 1 },
  SLEEPY: { sit: 5, stretch: 3, idle: 1, look: 0.5, hop: 0 },
  SAD: { sit: 3, shiver: 2, sulk: 3, look: 1.5, hop: 0 },
  HUNGRY: { ponder: 2.5, sulk: 2.5, startle: 1, hop: 0 },
  MISCHIEVOUS: { look: 4, startle: 1.2, hop: 1, ponder: 1.5 },
};
/** Weighted choice of what he does after a walk. `rnd` returns [0, 1). */
export function restAfterWalk(mood: Emotion | undefined, rnd: () => number): RestAct {
  const wt = REST_ACTS.map(a => MOOD_WEIGHT[mood as Emotion]?.[a] ?? REST_WEIGHT[a]);
  let r = rnd() * wt.reduce((n, x) => n + x, 0);
  for (let i = 0; i < REST_ACTS.length; i++) { r -= wt[i]; if (r < 0) return REST_ACTS[i]; }
  return 'idle';
}
const timeFor = (a: Act, rnd: () => number) => ACT_TIME[a][0] + rnd() * ACT_TIME[a][1];
/** `depth`: 0 is where he stands at the back of the meadow, 1 as far forward (towards us) as he goes; he is drawn lower and bigger the nearer he is. `depthTo`: where he is heading. */
export interface Walker { pos: number; act: Act; dir: 1 | -1; face: 1 | -1; t: number; flip: number; depth: number; depthTo: number }

export const WALK_SPEED = 0.13, REACH = 0.05, DEPTH_SPEED = 0.12;   // depth is crossed in about eight seconds   // pen widths per second; how close to an item counts as standing on it

export const newWalker = (): Walker => ({ pos: 0, act: 'idle', dir: 1, face: 1, t: 1, flip: 0, depth: 0, depthTo: 0 });

/** Advance by `dt` seconds. Returns the index of the item he picked up this step, or -1. `rnd` is Math.random (injectable for tests). */
export function stepWalker(w: Walker, dt: number, items: readonly number[], rnd: () => number = Math.random, mood?: Emotion): number {
  w.t -= dt;
  let picked = -1;
  if (w.depth !== w.depthTo) { const d = w.depthTo - w.depth, st = DEPTH_SPEED * dt; w.depth = Math.abs(d) <= st ? w.depthTo : w.depth + Math.sign(d) * st; }   // (he drifts forward or back while he walks, or stands)
  if (w.act === 'walk') {
    w.pos += w.dir * WALK_SPEED * dt;
    w.face = w.dir;
    const i = items.findIndex(x => Math.abs(x - w.pos) <= REACH);
    if (i >= 0) { picked = i; w.act = 'pick'; w.t = 0.5; }
  } else if (w.act === 'look') {
    w.flip -= dt;
    if (w.flip <= 0) { w.face = w.face === 1 ? -1 : 1; w.flip = 0.6 + rnd() * 0.5; }
  }
  if (w.t > 0) return picked;
  if (w.act === 'pick') { w.act = 'celebrate'; w.t = timeFor('celebrate', rnd); }   // (he is pleased with what he found)
  else if (w.act === 'walk') {
    const a = restAfterWalk(mood, rnd);
    w.act = a; w.t = timeFor(a, rnd);
    if (a === 'look') w.flip = 0.4;
  } else {
    w.act = 'walk';
    let near = -1;   // the nearest item, if any: three times in four he goes for it
    items.forEach((x, i) => { if (near < 0 || Math.abs(x - w.pos) < Math.abs(items[near] - w.pos)) near = i; });
    if (near >= 0 && rnd() < 0.75) { const d = items[near] - w.pos; w.dir = d >= 0 ? 1 : -1; w.t = Math.min(Math.abs(d) / WALK_SPEED + 0.3, 8); w.depthTo = 0; }   // items lie at the back: back he goes
    else { w.dir = rnd() < 0.5 ? 1 : -1; w.t = 2 + rnd() * 3; if (rnd() < 0.5) w.depthTo = rnd(); }
  }
  return picked;
}
