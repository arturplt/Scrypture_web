import type { Body } from '../domain/skybodies';

/** Unit vector towards the light, screen Y down. Warmth runs from moonlight (-1) to sunset (+1).
 * The scene's existing night pass handles exposure, including eclipses. */
export type PenLight = readonly [number, number, number, number];
export const DAY: PenLight = [0, -0.8, 0.6, 0];

export function penLight(sun: Body, moon: Body, lit: number, night: number): PenLight {
  const mix = Math.max(0, Math.min(1, moon.up * 4)) * lit;
  const step = (v: number) => Math.round(v * 24) / 24;
  const x = step((sun.x - 0.5) * 2 * (1 - night) + (moon.x - 0.5) * 2 * mix * night);
  const y = step(-0.33 - Math.max(0, sun.up) * (1 - night) - (0.35 + 0.6 * mix) * night);
  const z = 0.8, n = Math.hypot(x, y, z);
  return [x / n, y / n, z / n, step(Math.max(0, 1 - 1.6 * Math.max(0, sun.up)) * (1 - night) - night)];
}
