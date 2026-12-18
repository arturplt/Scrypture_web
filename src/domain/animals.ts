/** Ambient ground animals in Bóbr's pen (hare, fox, frog): they wander, pause and now and then break into a run. They have no catch or discovery (they are not in the Faunarite book), so this is only movement; penWildlife.ts draws them from baked gait clips. Pure: the caller owns the clock. */

export type AnimalKind = 'hare' | 'fox' | 'frog';
/** canvas pixels a second: a walk (a hop for the frog), and the run (a bound, a leap) */
export const ANIMAL_SPEED: Record<AnimalKind, { walk: number; run: number }> = { hare: { walk: 16, run: 40 }, fox: { walk: 14, run: 34 }, frog: { walk: 9, run: 28 } };

export interface Walker { x: number; dir: 1 | -1; /** 'idle', or moving at `speed` */ moving: boolean; speed: number; t: number; until: number; tx: number }

export const newWalker = (x: number, rnd: () => number): Walker => ({ x, dir: rnd() < 0.5 ? 1 : -1, moving: false, speed: 0, t: 0, until: 0.5 + rnd() * 2, tx: x });

/** Moves the animal `dt` seconds on in a room `width` px wide (it keeps `margin` from the walls). */
export function stepWalker(w: Walker, kind: AnimalKind, dt: number, width: number, rnd: () => number, margin = 14): void {
  w.t += dt;
  if (w.moving) {
    const d = w.tx - w.x, step = w.speed * dt;
    if (Math.abs(d) <= step) { w.x = w.tx; w.moving = false; w.speed = 0; w.until = w.t + 1 + rnd() * 3; return; }
    w.x += Math.sign(d) * step;
    return;
  }
  if (w.t < w.until) return;
  // choose where to go: a short way (a walk) or a long one (a run), never into the wall
  const sp = ANIMAL_SPEED[kind], far = rnd() < 0.3, reach = far ? 70 + rnd() * 60 : 20 + rnd() * 40;
  let dir: 1 | -1 = rnd() < 0.5 ? 1 : -1;
  if (w.x + dir * reach < margin || w.x + dir * reach > width - margin) dir = (dir * -1) as 1 | -1;
  w.tx = Math.min(width - margin, Math.max(margin, w.x + dir * reach));
  if (Math.abs(w.tx - w.x) < 4) { w.until = w.t + 0.5; return; }   // (cornered: wait a moment)
  w.dir = w.tx >= w.x ? 1 : -1; w.moving = true; w.speed = far ? sp.run : sp.walk;
}
