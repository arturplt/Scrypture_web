/**
 * One sky at a time. Scenes ask for the atmosphere by key ('pen', 'world:<id>'); the same key shares one instance (so two views of the pen do
 * not run two weathers) and a different key replaces the old one once nobody holds it. The atlas and its textures are loaded once whatever the key.
 */
import { Atmosphere, type AtmosphereInit } from './atmosphere';

interface Slot { key: string; refs: number; promise: Promise<Atmosphere> }
let slot: Slot | null = null;

export function acquireAtmosphere(key: string, init: () => AtmosphereInit): { promise: Promise<Atmosphere>; release(): void } {
  if (!slot || slot.key !== key || slot.refs <= 0) slot = { key, refs: 0, promise: Atmosphere.create(init()) };
  const mine = slot; mine.refs++;
  return { promise: mine.promise, release() { mine.refs = Math.max(0, mine.refs - 1); } };
}
/** The atmosphere currently held, if it has finished loading (for systems that only ask questions: rain for the pond, light for the animals). */
let current: Atmosphere | null = null;
export const currentAtmosphere = () => current;
export function setCurrentAtmosphere(a: Atmosphere | null) { current = a; }
