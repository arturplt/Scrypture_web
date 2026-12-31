/**
 * How high above a round world the eye is drawn. Near the ground a metre of height is 0.18 of a tile, which keeps the land big under the wings; kept all the way up, the planet would still fill half the view
 * at the edge of the moon's pull, where it is really a small ball. So from the lowest orbit outwards the view pulls back, evenly to the eye, until at the edge of the moon's sphere everything is as
 * far off as it really is: the world left behind shrinks, the one ahead grows, and nothing changes size when one takes over from the other.
 */
import { MOON, MOON_ORBIT, MOON_SOI_R, PLANET } from './bodies';

/** Tiles drawn for a metre of height near the ground. */
export const LOW_SCALE = 0.18;
/** The heights (m) between which the view pulls back. About the planet: from the air's top to the nearest the moon's sphere can come. About the moon: from a usual orbit to the edge of its sphere. */
export const PULL = {
  planet: [8350, MOON_ORBIT.a * (1 - MOON_ORBIT.e) - MOON_SOI_R - PLANET.R] as const,
  moon: [2000, MOON_SOI_R - MOON.R] as const,
};
/** How far the view has pulled back, for an eye `h` metres up: 0 in a low orbit and under it, 1 where everything is as far off as it really is. */
export function pullBack(h: number, body: 'planet' | 'moon'): number { const [a, b] = PULL[body], t = Math.max(0, Math.min(1, (h - a) / (b - a))); return t * t * (3 - 2 * t); }
/** Tiles drawn for a metre of height: LOW_SCALE low down, 1 (true) far out. A share of a factor, not of a sum: the ball shrinks by the same part each moment. */
export const heightScale = (h: number, body: 'planet' | 'moon'): number => Math.pow(LOW_SCALE, 1 - pullBack(h, body));
/** How many tiles farther below the eye the ground is than its low scale puts it. */
export const groundSink = (h: number, body: 'planet' | 'moon'): number => Math.max(0, h) * (heightScale(h, body) - LOW_SCALE);
