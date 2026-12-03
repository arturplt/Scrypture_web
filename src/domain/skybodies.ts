/**
 * The real sun and moon over Bóbr's pen: where they stand in the sky now, how dark it is, which phase the moon is in.
 * Pure functions of the clock (the player's local time). The sun rises at 6, is highest at 12 and sets at 18; the moon is `age` days past new,
 * so it crosses the sky `age / 29.53` of a day later than the sun, and is lit on the right while it grows and on the left while it shrinks.
 */
export const SYNODIC_DAYS = 29.530588;
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);   // a known new moon

/** days since the last new moon, 0 .. 29.53 */
export function moonAge(now: Date): number {
  const d = (now.getTime() - NEW_MOON_MS) / 86400000;
  return ((d % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS;
}

/** 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter */
export const moonPhase = (now: Date): number => moonAge(now) / SYNODIC_DAYS;

/** the lit part of the moon's disc, 0 .. 1 */
export const moonLit = (phase: number): number => (1 - Math.cos(2 * Math.PI * phase)) / 2;

/** local hour of the day, 0 .. 24 */
export const hourOf = (now: Date): number => now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;

export interface Body { /** 0 left edge of the sky .. 1 right edge */ x: number; /** how high: 0 on the horizon .. 1 overhead (negative: below it) */ up: number }

/** a body that crosses the sky at local hour `transit` (its highest point): up for 12 hours, rising in the east (left) and setting in the west (right) */
export function bodyAt(hour: number, transit: number): Body {
  let t = (hour - transit) / 12;   // -1 .. 1 over a day, wrapped
  t -= 2 * Math.round(t / 2);
  return { x: 0.5 + t, up: Math.cos(Math.PI * t) };   // |t| < 0.5: above the horizon
}

export const sunAt = (now: Date): Body => bodyAt(hourOf(now), 12);
export const moonAt = (now: Date): Body => bodyAt(hourOf(now), 12 + moonPhase(now) * 24);

/** how dark the scenery is, 0 broad day .. 1 deep night, easing through dusk and dawn */
export function nightness(sun: Body): number {
  const k = Math.max(0, Math.min(1, (0.18 - sun.up) / 0.36));   // from a little above the horizon to a little below it
  return k * k * (3 - 2 * k);
}

// ---- eclipse: on the day of each new moon the moon passes in front of the sun --------------------------------
/** how far the moon drifts across the sun's place per hour on that day (sky widths): it comes from the left of the sun in the morning, covers it at noon, leaves to its right */
export const ECLIPSE_DRIFT_PER_H = 0.03;
/** the sun's and the moon's radius in sky widths (both are drawn the same size) */
export const BODY_RADIUS = 0.04;

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** is it the (local) day of the nearest new moon? `force` is for testing (`?eclipse=1`) */
export function eclipseDay(now: Date, force = false): boolean {
  if (force) return true;
  const age = moonAge(now), toNew = age < SYNODIC_DAYS / 2 ? -age : SYNODIC_DAYS - age;
  return sameDay(new Date(now.getTime() + toNew * 86400000), now);
}

/** where the moon stands: as `moonAt`, except on an eclipse day, when it is made to cross the sun at local noon */
export function moonBody(now: Date, force = false): Body {
  if (!eclipseDay(now, force)) return moonAt(now);
  const s = sunAt(now);
  return { x: s.x + (hourOf(now) - 12) * ECLIPSE_DRIFT_PER_H, up: s.up };
}

/** how much of the sun the moon hides, 0 .. 1, and how total that is (the darkening: 0 until most of it is covered) */
export function eclipseCover(sun: Body, moon: Body): { cover: number; total: number } {
  if (sun.up < 0 || Math.abs(moon.up - sun.up) > 0.05) return { cover: 0, total: 0 };
  const d = Math.abs(moon.x - sun.x), R = BODY_RADIUS;
  const cover = Math.max(0, Math.min(1, (2 * R - d) / (2 * R)));
  const k = Math.max(0, Math.min(1, (cover - 0.7) / 0.3));
  return { cover, total: k * k * (3 - 2 * k) };
}
