/**
 * The pen's quality governor: it watches how long frames take and, when they run long for a while, draws less of the living things (and steps them less often); when there is room again for a good while, it gives them back, one step at a time.
 * So the meadow is as full as the device can carry: a phone settles lower than a desktop, and a hard moment (a game starting, a hot phone) costs fullness, not smoothness.
 * It looks only at the pen's own frame gaps, in windows of about 3 seconds; a window with a pause in it (a hidden tab, a game's start) is ignored. A step down needs two bad windows in a row, a step up four good ones, and there is a pause after each change. `?quality=N` pins a level for testing (0 full .. 3 least).
 */
export interface Quality { level: number; /** share of the ambient pollen, leaves and insects drawn */ density: number; /** how much sooner the trees drop to a cheaper level of detail (penLod.ts: the size thresholds are multiplied by it) */ lodBias: number; /** how much of the fireflies' step rate is kept */ rate: number }

const LEVELS: readonly Quality[] = [
  { level: 0, density: 1, lodBias: 1, rate: 1 },
  { level: 1, density: 0.6, lodBias: 1.25, rate: 1 },
  { level: 2, density: 0.35, lodBias: 1.6, rate: 0.75 },
  { level: 3, density: 0.18, lodBias: 2.2, rate: 0.5 },
];
const WINDOW_MS = 3000, BAD_P95 = 40, GOOD_P95 = 20, DOWN_AFTER = 2, UP_AFTER = 4, COOLDOWN_MS = 6000, PAUSE_MS = 400;

export interface Governor {
  /** one frame's gap in ms, called every frame the pen is drawn (`playing`: false while a game holds the pen or the pen is not seen: those frames do not count) */
  frame(now: number, playing: boolean): void;
  readonly quality: Quality;
}

export function createGovernor(pinned?: number): Governor {
  let level = pinned !== undefined ? Math.max(0, Math.min(LEVELS.length - 1, pinned)) : 0;
  let last = 0, windowStart = 0, gaps: number[] = [], paused = false, bad = 0, good = 0, changedAt = -1e9;
  const g: Governor = {
    get quality() { return LEVELS[level]; },
    frame(now, playing) {
      if (pinned !== undefined) return;
      const gap = last ? now - last : 0; last = now;
      if (!playing || gap > PAUSE_MS) { paused = true; }
      else if (gap > 0) gaps.push(gap);
      if (!windowStart) windowStart = now;
      if (now - windowStart < WINDOW_MS) return;
      if (!paused && gaps.length > 20) {
        gaps.sort((a, b) => a - b);
        const p95 = gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * 0.95))];
        if (p95 >= BAD_P95) { bad++; good = 0; } else if (p95 <= GOOD_P95) { good++; bad = 0; } else { bad = 0; good = 0; }
        if (now - changedAt > COOLDOWN_MS) {
          if (bad >= DOWN_AFTER && level < LEVELS.length - 1) { level++; changedAt = now; bad = 0; }
          else if (good >= UP_AFTER && level > 0) { level--; changedAt = now; good = 0; }
        }
      }
      gaps = []; paused = false; windowStart = now;
    },
  };
  return g;
}
