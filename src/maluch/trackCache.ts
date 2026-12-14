import type { Point } from './levels';

const checked = new WeakMap<readonly Point[], { len: number; sorted: boolean }>();
/** Do the points run in order of x? (Remembered per track, so a long hill is not walked every frame.) */
function sorted(track: readonly Point[]): boolean {
  const got = checked.get(track);
  if (got && got.len === track.length) return got.sorted;
  let ok = true;
  for (let i = 1; i < track.length && ok; i++) if (track[i][0] < track[i - 1][0]) ok = false;
  checked.set(track, { len: track.length, sorted: ok });
  return ok;
}

/** The indices from `a` to `b` that cover the stretch from `xl` to `xr`, with one point more on each side. */
export function visibleRange(track: readonly Point[], a: number, b: number, xl: number, xr: number): readonly [number, number] {
  if (!sorted(track)) {
    let first = -1, last = -1;
    for (let i = a; i < b; i++) {
      const x = track[i][0], next = track[i + 1][0];
      if (Math.min(x, next) > xr || Math.max(x, next) < xl) continue;
      if (first < 0) first = i;
      last = i + 1;
    }
    return first < 0 ? [a, a] : [first, last];
  }
  // first index with x >= xl, last index with x <= xr
  let lo = a, hi = b + 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (track[m][0] < xl) lo = m + 1; else hi = m; }
  const first = lo;
  lo = a; hi = b + 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (track[m][0] <= xr) lo = m + 1; else hi = m; }
  const last = lo - 1;
  // Even with no vertex in view, one long segment can cross the whole screen.
  // Outside the run both ends clamp to the same point.
  return [Math.max(a, first - 1), Math.min(b, last + 1)];
}
