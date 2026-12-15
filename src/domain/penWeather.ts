/**
 * Rain over Bóbr's pen: a few short showers on some days, the same for everyone on the same day (seeded by the date), so the pond
 * ripples and he talks about his broken reflection now and then, not all the time. Pure.
 */
const MIN = 60_000;

/** A small stable hash of a day: 0..1. */
const hash = (n: number, salt: number) => { let x = Math.imul(n ^ (salt * 0x9e3779b9), 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };

export interface Shower { start: number; end: number }

/** The showers of the local day `t` falls in: none on most days, one on some, two on a few; each 12-30 minutes, between 6:00 and 21:00. */
export function showersOn(t: number): Shower[] {
  const d = new Date(t); d.setHours(0, 0, 0, 0);
  const day = d.getTime(), key = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate(), r = hash(key, 1);
  const n = r < 0.55 ? 0 : r < 0.88 ? 1 : 2;
  return Array.from({ length: n }, (_, i) => {
    const start = day + (6 * 60 + Math.floor(hash(key, 10 + i) * 15 * 60)) * MIN;
    return { start, end: start + (12 + Math.floor(hash(key, 20 + i) * 19)) * MIN };
  });
}

/** How hard it rains at `t`: 0 (dry) .. 1, easing in and out over two minutes at each end of a shower. */
export function rainAt(t: number): number {
  for (const s of showersOn(t)) {
    if (t < s.start || t >= s.end) continue;
    return Math.min(1, (t - s.start) / (2 * MIN), (s.end - t) / (2 * MIN));
  }
  return 0;
}
