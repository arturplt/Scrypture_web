/**
 * The other body as a picture: from a planet the moon is a ball in the sky, from the moon the planet is. The sky draws that ball from the real low-detail map of the body's ground (the
 * same `GlobeMap` the planet globe uses), so what is seen from far off is what is met on arriving. The world of the other body is made only to read its seed (no chunks, no meshes), and its map
 * is built a few rows a frame. The ground generators read module globals (cube size, settings), so every step makes the other world the live one for that step and gives the screen's world back
 * at once, with nothing in between.
 */
import { World } from './worldgen';
import { GlobeMap } from './globemap';
import { moonBasis, moonState } from './ephemeris';
import { dirToMoon } from './ephemeris';
import { decodeChanges, type SavedWorld } from './worldsave';
import type { V3 } from './kepler';

export interface FarBody { world: World; map: GlobeMap; moon: boolean }
const cache = new Map<string, FarBody>();

/** The far body made from a saved world (once: the cache outlives the screen, a swap between a planet and its moon finds the map built). `live` is the screen's own world, put back after making it. */
export function farBody(sw: SavedWorld, live: World): FarBody {
  const have = cache.get(sw.id); if (have) return have;
  const world = new World(sw.seed, sw.changes?.length ? decodeChanges(sw.changes) : undefined, sw.kind ?? 'procedural', sw.kind === 'terraced' ? sw.map ?? null : null, sw.size ?? 0, sw.gen);
  live.activate();
  const fb = { world, map: new GlobeMap(world, !!sw.moon), moon: !!sw.moon };
  cache.set(sw.id, fb); return fb;
}
/** A map the screen has built for its own world is the far body of the other screen: hand it over. */
export function shareMap(sw: SavedWorld, world: World, map: GlobeMap) { if (!cache.has(sw.id)) cache.set(sw.id, { world, map, moon: !!sw.moon }); }
/** Work on the far body's map for up to `ms` milliseconds. */
export function stepFarBody(fb: FarBody, live: World, ms: number): boolean {
  if (fb.map.done) return true;
  fb.world.activate(); const done = fb.map.step(ms); live.activate(); return done;
}
export const clearFarBodies = () => cache.clear();

/** The eye axes the sky shader works in: unit vectors of the local frame (east, south, minus up) written in the body's cube frame. */
export interface EyeAxes3 { east: ArrayLike<number>; south: ArrayLike<number>; up: ArrayLike<number> }
const loc = (a: ArrayLike<number>, e: EyeAxes3): V3 => [a[0] * e.east[0] + a[1] * e.east[1] + a[2] * e.east[2], a[0] * e.south[0] + a[1] * e.south[1] + a[2] * e.south[2], -(a[0] * e.up[0] + a[1] * e.up[1] + a[2] * e.up[2])];
/**
 * The far body's own axes (x, y, z of its cube frame) written in the eye's local axes, which is what the sky shader needs to turn a point on the ball into a point of the body's map.
 * From a planet looking at the moon: the moon's frame at time `t` (its +x looks at the planet), given in the planet-fixed frame the eye axes are in. From the moon looking at the planet:
 * the planet-fixed axes as the moon's frame of the visit that began at `t0` has them.
 */
export function farAxes(eye: EyeAxes3, toMoon: boolean, t: number, t0: number): [V3, V3, V3] {
  if (toMoon) { const [ex, ey, ez] = moonBasis(t); return [loc(ex, eye), loc(ey, eye), loc(ez, eye)]; }
  return [loc(dirToMoon(t0, [1, 0, 0]), eye), loc(dirToMoon(t0, [0, 1, 0]), eye), loc(dirToMoon(t0, [0, 0, 1]), eye)];
}
export { moonState };
