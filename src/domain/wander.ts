/**
 * Bóbr wandering in his pen: he walks (the scenery slides past), stops, looks around, and when something lies on the ground he
 * often heads for it and picks it up. Positions are in pen widths (1 = the width of the pen), so it looks the same at any size.
 * `pos` is where he stands in the pen's endless world; an item at `x` is on screen at `x - pos` from the middle.
 */
import type { Emotion } from './bobr';

export type RestAct = 'idle' | 'look' | 'sit' | 'stretch' | 'shiver' | 'hop' | 'startle' | 'ponder' | 'sulk';
/** `beg`: a hungry Bóbr comes right up to the front of the meadow and stands there, asking for food, until he is fed. */
export type Act = 'walk' | 'pick' | 'celebrate' | 'beg' | RestAct;

/** The acts he rests in between walks, with how long each lasts (seconds: minimum, plus up to `spread` more) and how likely it is in general. */
export const REST_ACTS: readonly RestAct[] = ['idle', 'look', 'sit', 'stretch', 'shiver', 'hop', 'startle', 'ponder', 'sulk'];
export const ACT_TIME: Record<Act, readonly [number, number]> = {
  walk: [2, 3], pick: [0.5, 0], celebrate: [1.2, 0.6], beg: [1.5, 1],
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
export interface Walker { pos: number; act: Act; dir: 1 | -1; face: 1 | -1; t: number; flip: number; depth: number; depthTo: number; /** the item he is walking to: he waits above it until he is on its layer */ goal?: Spot | null }
/** Where something lies in the pen: along the ground (`x`, in pen widths) and on which layer (`depth`, as his). A bare number is a spot at the back (depth 0). */
export interface Spot { x: number; depth: number }
export type ItemSpot = number | Spot;
const spotOf = (it: ItemSpot): Spot => (typeof it === 'number' ? { x: it, depth: 0 } : it);

/** How near the front (depth 1) counts as having come up to ask for food. */
export const BEG_DEPTH = 0.97;
/** He picks an item up only on its own layer: within this much of its depth (about 2 px in the pen). */
export const PICK_DEPTH = 0.02;
export const WALK_SPEED = 0.13, REACH = 0.05, DEPTH_SPEED = 0.12;   // depth is crossed in about eight seconds   // pen widths per second; how close to an item counts as standing on it

export const newWalker = (): Walker => ({ pos: 0, act: 'idle', dir: 1, face: 1, t: 1, flip: 0, depth: 0, depthTo: 0 });

/** Advance by `dt` seconds. Returns the index of the item he picked up this step, or -1. `rnd` is Math.random (injectable for tests). */
export function stepWalker(w: Walker, dt: number, items: readonly ItemSpot[], rnd: () => number = Math.random, mood?: Emotion, food = true): number {
  w.t -= dt;
  let picked = -1;
  const hungry = mood === 'HUNGRY' && food;   // (a hungry Bóbr asks for food only when there is some to give: with none in the bag he goes about the meadow and collects what lies there, hay among it)
  if (hungry) w.depthTo = 1;   // (hungry: he heads for the front of the meadow, wandering as he goes)
  if ((w.act === 'walk' || hungry) && w.depth !== w.depthTo) { const d = w.depthTo - w.depth, st = DEPTH_SPEED * dt; w.depth = Math.abs(d) <= st ? w.depthTo : w.depth + Math.sign(d) * st; }
  if (w.act === 'walk') {
    const at = (p: number) => items.findIndex(it => { const q = spotOf(it); return Math.abs(q.x - p) <= REACH && Math.abs(q.depth - w.depth) <= PICK_DEPTH; });   // an item here, on his layer
    const g = w.goal;
    const waiting = !!g && Math.abs(g.x - w.pos) <= REACH && Math.abs(g.depth - w.depth) > PICK_DEPTH;   // (above the item he is going to but not yet on its layer: he waits for the depth to come, he does not walk past it)
    if (!waiting) w.pos += w.dir * WALK_SPEED * dt;
    w.face = w.dir;
    const i = at(w.pos);
    if (i >= 0) { picked = i; w.act = 'pick'; w.t = 0.5; w.goal = null; }
  } else if (w.act === 'look') {
    w.flip -= dt;
    if (w.flip <= 0) { w.face = w.face === 1 ? -1 : 1; w.flip = 0.6 + rnd() * 0.5; }
  }
  if (w.t > 0) return picked;
  if (w.act === 'pick') { w.act = 'celebrate'; w.t = timeFor('celebrate', rnd); }   // (he is pleased with what he found)
  else if (hungry && w.depth >= BEG_DEPTH) { w.act = 'beg'; w.t = timeFor('beg', rnd); w.face = 1; }   // (at the front: he stands and asks, and stays until he is fed)
  else if (w.act === 'walk') {
    w.goal = null;
    if (!hungry) w.depthTo = w.depth;
    const a = restAfterWalk(mood, rnd);
    w.act = a; w.t = timeFor(a, rnd);
    if (a === 'look') w.flip = 0.4;
  } else {
    w.act = 'walk';
    let near = -1;   // the nearest item, if any: three times in four he goes for it
    items.forEach((it, i) => { if (near < 0 || Math.abs(spotOf(it).x - w.pos) < Math.abs(spotOf(items[near]).x - w.pos)) near = i; });
    w.goal = null;
    if (near >= 0 && rnd() < 0.75) { const q = spotOf(items[near]), d = q.x - w.pos; w.dir = d >= 0 ? 1 : -1; w.goal = q; w.depthTo = q.depth; w.t = Math.min(Math.max(Math.abs(d) / WALK_SPEED, Math.abs(w.depth - q.depth) / DEPTH_SPEED) + 0.3, 9); }   // (he goes to the item's layer as he walks to it)
    else { w.dir = rnd() < 0.5 ? 1 : -1; w.t = 2 + rnd() * 3; if (rnd() < 0.5) w.depthTo = rnd(); }
  }
  return picked;
}
