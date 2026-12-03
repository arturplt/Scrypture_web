/**
 * The meadow's wind: one weather for the whole pen, so the grass and the clouds answer the same gusts instead of each making up its own. Pure and
 * deterministic: a function of time (seconds), made of slow sine waves that do not line up, so it never repeats in a visible way and never
 * accumulates an error however long the page stays open.
 *
 *   lean        the steady push, signed (+1 blows towards the right of the screen). Mostly a soft push to the right; now and then it eases off and
 *               swings the other way for a while.
 *   gust        how much of the push is there right now (0.35 .. 1): the envelope the gusts rise and fall in.
 *   turbulence  how much the grass and clouds also ripple (0.3 .. 1), on top of the lean.
 *
 * Each layer answers by its own stiffness and delay: see `Sway` in ui/penGl.ts (a gust reaches the near strips a moment after the far ones).
 */
export interface MeadowWind { lean: number; gust: number; turbulence: number }

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function windAt(t: number): MeadowWind {
  const base = 0.62 + 0.28 * Math.sin(t * 0.021 + 0.7) + 0.12 * Math.sin(t * 0.0063 + 2.1);
  const swing = 0.95 * Math.pow(Math.max(0, Math.sin(t * 0.0031 + 1.9)), 6);   // (a rare lull and swing the other way)
  const g = (Math.sin(t * 0.83) + 0.7 * Math.sin(t * 0.37 + 1.1) + 0.5 * Math.sin(t * 0.171 + 2.3)) / 2.2;   // -1 .. 1
  return {
    lean: clamp(base - swing, -1, 1),
    gust: 0.35 + 0.65 * (0.5 + 0.5 * g),
    turbulence: 0.65 + 0.35 * Math.sin(t * 0.05 + 4),
  };
}

/** Where a wave that runs `speed` radians a second is at time `t`, as an angle in 0 .. 2π: the shader gets this small number, never the raw time (a float loses its fractions when it grows large). */
export const wavePhase = (t: number, speed: number) => { const a = (t * speed) % (2 * Math.PI); return a < 0 ? a + 2 * Math.PI : a; };
