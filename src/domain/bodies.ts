/**
 * The bodies of the little solar system: the planet (the cube planet, N = 3360) and its moon (N = 1120), as masses and sizes for the orbit maths (kepler.ts, space.ts).
 * Lengths in metres, times in seconds. Surface gravity is G0 on the planet and 0.3 g on the moon; `mu` follows from that and the radius.
 */
import { CUBE_N, MOON_N, cubeRadius } from './cube';
import { G0 } from './orbit';

export type BodyId = 'planet' | 'moon';
export interface Body {
  id: BodyId; R: number; g0: number; mu: number; airless: boolean;
  /** Height above the surface at which flight mode takes over from space mode (the air is gone above it on the planet). */
  flightTop: number;
  /** The cube size of the body's terrain. */
  cubeN: number;
}
const mk = (id: BodyId, cubeN: number, g0: number, airless: boolean, flightTop: number): Body => { const R = cubeRadius(cubeN); return { id, R, g0, mu: g0 * R * R, airless, flightTop, cubeN }; };

export const PLANET: Body = mk('planet', CUBE_N, G0, false, 8300);
export const MOON: Body = mk('moon', MOON_N, 0.3 * G0, true, 1000);
export const BODIES: Record<BodyId, Body> = { planet: PLANET, moon: MOON };

/** The moon's orbit about the planet: 9 planet radii out, a little eccentric, tilted 5 degrees to the sun's plane. */
export const MOON_ORBIT = { a: 9 * PLANET.R, e: 0.02, inc: (5 * Math.PI) / 180, node0: 0.6, peri0: 1.1, M0: 0.4, nodePeriod: 50 * 560 * 60 };
/** The moon's sphere of influence about the planet (Laplace): where the moon's pull takes over as the thing a path bends about. */
export const MOON_SOI_R = MOON_ORBIT.a * Math.pow(MOON.mu / PLANET.mu, 0.4);
/** Rails never carry a path below this distance from the body's centre (it would be in the air or the ground). */
export const flightRadius = (b: Body): number => b.R + b.flightTop;
