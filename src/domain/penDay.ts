import { hourOf, nightness, sunAt } from './skybodies';

// The pen's sky does not follow the sun's own pace. The day is cut into four equal looks of six hours each:
// dawn 3-9, noon 9-15, dusk 15-21, night 21-3 (noon and midnight stay where they are on the clock).
// (night: the sun well below the horizon; dawn and dusk: from there up to half way to overhead; noon: above that.)
// Each look plays over the stretch of the real sun's day that has that look, so the twilights are slow
// and long, the bright day is generous and the night is short. Pure.
//   [pen hour it starts, sun hour it starts at] (the sun rises at 6 and sets at 18, see skybodies.ts)
const LOOKS: readonly (readonly [number, number])[] = [[3, 5.31], [9, 8], [15, 16], [21, 18.69], [27, 29.31]];

/** The moment the sky shows when the pen's clock says `date`. */
export function penDay(date: Date): Date {
  const h = hourOf(date), u = h < 3 ? h + 24 : h;
  let i = 0;
  while (i < LOOKS.length - 2 && u >= LOOKS[i + 1][0]) i++;
  const [p0, s0] = LOOKS[i], [p1, s1] = LOOKS[i + 1];
  const sunHour = s0 + (u - p0) / (p1 - p0) * (s1 - s0);
  const midnight = new Date(date);
  midnight.setHours(0, 0, 0, 0);
  if (h < 3) midnight.setDate(midnight.getDate() - 1);
  return new Date(midnight.getTime() + sunHour * 3600000);
}

/** How the pen's day is shared out: the share of the clock's day spent in each look. */
export function lookShares(steps = 288) {
  const share = { night: 0, dawn: 0, noon: 0, dusk: 0 };
  const day = new Date(2027, 2, 21);
  for (let i = 0; i < steps; i++) {
    const t = new Date(day.getTime() + (i + .5) / steps * 86400000), sun = sunAt(penDay(t)), n = nightness(sun);
    if (n > .98) share.night++;
    else if (sun.up > .5) share.noon++;
    else if (sun.x < .5) share.dawn++;
    else share.dusk++;
  }
  return { night: share.night / steps, dawn: share.dawn / steps, noon: share.noon / steps, dusk: share.dusk / steps };
}
