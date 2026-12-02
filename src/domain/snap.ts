/**
 * Keeping pixel art steady: positions are rounded to whole device pixels (a pixelated sprite moved by 12.34px shimmers, one moved by 12px does not),
 * and the time between frames is smoothed, so one late frame does not make Bóbr and the ground lurch.
 */
export const snap = (x: number, ratio = 1) => Math.round(x * ratio) / ratio;

/** Sizes are rounded to this many steps per whole unit, so a sprite that grows as he walks forward changes size in a few clean jumps instead of crawling through fractions. */
export const quantize = (x: number, steps: number) => Math.round(x * steps) / steps;

/** The frame clock: `tick(now)` (milliseconds) gives the seconds to advance. Small differences between frames are smoothed away; a long stall is passed on as it is (capped), so no time is lost. */
export function frameClock(maxStep = 0.1, stall = 0.05, ease = 0.25) {
  let last = NaN, smooth = 0;
  return (now: number) => {
    const raw = Math.min(Math.max((now - (Number.isNaN(last) ? now : last)) / 1000, 0), maxStep);
    last = now;
    if (raw === 0) return 0;
    smooth = smooth ? smooth + (raw - smooth) * ease : raw;
    return raw > stall ? raw : smooth;
  };
}
