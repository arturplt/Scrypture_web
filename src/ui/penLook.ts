/** Looking about in the Pen: the stone arrows (NativePen) take the view from the ground up to the sky, or down into the soil. Depths are native pixels the view has gone down by (below 0: up). */

/** how long the view takes from one stop to the next, ms */
export const LOOK_MS = 900;

/** Where an arrow takes the view: one stop at a time (sky, ground, soil). `from`: where it is, or is already going; null: there is nothing further that way. */
export function lookStop(from: number, dir: 1 | -1, sky: number, soil: number): number | null {
  if (from * dir < 0) return 0;   // (back towards the ground)
  const end = dir > 0 ? soil : sky;
  return from * dir < end * dir ? end : null;
}

/** Slow at both ends. */
export const ease = (k: number) => k <= 0 ? 0 : k >= 1 ? 1 : k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;

/** Which way a finger `dx`, `dy` from where it touched steers: sideways, into the meadow or out of it, or both when it is well between the two. */
export function steerOf(dx: number, dy: number, dead: number): { x: -1 | 0 | 1; y: -1 | 0 | 1 } {
  const axis = (a: number, b: number) => Math.abs(a) > dead && Math.abs(a) > Math.abs(b) * .41 ? Math.sign(a) as 1 | -1 : 0;   // (.41: eight even directions)
  return { x: axis(dx, dy), y: axis(dy, dx) };
}

/** A second tap this soon after the first is a double tap, ms. */
export const DOUBLE_TAP = 350;
/** Tells the second finger's taps apart: the first is a jump at once, one soon after it makes him run (or walk again). */
export function secondFinger() {
  let last = -Infinity;
  return (now: number): 'jump' | 'run' => {
    const twice = now - last <= DOUBLE_TAP;
    last = twice ? -Infinity : now;
    return twice ? 'run' : 'jump';
  };
}
