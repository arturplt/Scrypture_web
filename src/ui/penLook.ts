/** Looking about in the Pen: the stone arrows (NativePen) take the view from the ground up to the sky, or down into the soil. Depths are native pixels the view has gone down by (below 0: up). */

/** how long the view takes from one stop to the next, ms */
export const LOOK_MS = 900;
/** The same for a way of `far` picture heights: the long one, up to the stars, takes longer (but not as many times longer as it is far; back from the middle of the planet, four seconds). */
export const lookMs = (far: number) => Math.min(4000, LOOK_MS * Math.sqrt(Math.max(1, far / .6)));
/** how far up the view goes, in picture heights: past the clouds and the last of the blue, to where the sky is black at any hour */
export const SKY_TOP = 2.3;

/** how long the name of a tapped constellation stays, ms */
export const NAME_MS = 4000;
/** Where a name `w` by `h` goes for a finger at `x`, `y`: its corner, `clear` above the finger. With no room up there, beside the finger, on the wider side. */
export function nameSpot(x: number, y: number, w: number, h: number, clear: number, W: number): { x: number; y: number } {
  const within = (a: number) => Math.round(Math.max(1, Math.min(W - w - 1, a)));
  if (y - clear - h >= 1) return { x: within(x - w / 2), y: Math.round(y - clear - h) };
  return { x: within(x > W / 2 ? x - clear - w : x + clear), y: 1 };
}

/** Where an arrow takes the view: one stop at a time. `stops`: from the highest down (sky, ground, soil, and the layers under it); `from`: where it is, or is already going; null: there is nothing further that way. */
export function lookStop(from: number, dir: 1 | -1, stops: readonly number[]): number | null {
  const on = stops.filter((s) => (s - from) * dir > 0);
  return on.length ? on[dir > 0 ? 0 : on.length - 1] : null;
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
