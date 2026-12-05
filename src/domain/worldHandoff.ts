/**
 * What a plane carries from one world to the next when it flies between the planet and its moon (the moon is a linked world, see worldsave.ts `moon`). The world being left stores it
 * under the id of the world being opened; that world takes it once, when it is built, and starts the plane in the air instead of on the ground.
 *  - to the moon: captured at the edge of its sphere of influence: an elliptical orbit round the moon, from `h` metres up, with the speed and heading the plane had;
 *  - to the planet: a free return: the far end of a long ellipse whose low point dips into the air, so the way home ends in a re-entry.
 */
export interface Handoff {
  /** The shared sky clock (solar days), so the sun and moon stand where they were. */
  days: number;
  /** Seconds of burn left in the stage, and the rocket tier (its fuel is full on the ground of either world). */
  fuel: number;
  /** Height above sea level (m), horizontal speed (m/s), and the heading (rad, the chart's). */
  h: number; speed: number; heading: number;
  /** The planet world the plane comes from (`parent` of a moon world) or goes to. */
  from: string;
}
let box = new Map<string, Handoff>();
export const setHandoff = (worldId: string, h: Handoff) => { box.set(worldId, h); };
/** Taken once: the second call finds nothing. */
export function takeHandoff(worldId: string): Handoff | null { const h = box.get(worldId) ?? null; box.delete(worldId); return h; }
export const peekHandoff = (worldId: string): Handoff | null => box.get(worldId) ?? null;
export const clearHandoffs = () => { box = new Map(); };

/** The arrival at the moon: the sphere of influence's edge, a little slower than circular, so the capture is a bound ellipse with its low point above the ground. */
export function moonArrival(R: number, g: number, soi: number): { h: number; speed: number } {
  const h = (soi * 0.85 - 1) * R, r = R + h, vc = Math.sqrt((g * R * R) / r);   // (a little inside the edge, or the first climb would hand it straight back)
  return { h, speed: vc * 0.75 };   // (peri ~ 0.39 r: a bit over a thousand metres over the ground at the real numbers)
}
/** The free return: from `r0` (the sphere of influence's edge, from the planet's centre) a tangential speed that puts the periapsis `periH` metres over the planet's sea level. */
export function returnSpeed(R: number, g: number, r0: number, periH: number): number {
  const mu = g * R * R, rp = R + periH;
  return Math.sqrt((2 * mu * rp) / (r0 * (r0 + rp)));
}
