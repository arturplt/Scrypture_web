/**
 * What a plane carries from one world to the next when it flies between the planet and its moon (the moon is a linked world, see worldsave.ts `moon`). The world being left stores it
 * under the id of the world being opened; that world takes it once, when it is built, and places the plane exactly where the 3D flight (space.ts) had it: the same position and velocity
 * about the new body (the sphere of influence's edge), the same nose, the same clock.
 */
import type { V3 } from './kepler';

export interface Handoff {
  /** The shared sky clock (solar days), so the sun and moon stand where they were. */
  days: number;
  /** Seconds of burn left in the stage. */
  fuel: number;
  /** The plane's state about the body it arrives at, in that body's own frame (metres, m/s), and the attitude as 3D vectors in the same frame. */
  r: V3; v: V3; fwd: V3; top: V3; wing: V3;
  /** The time (s) the visit to the moon began: the moon frame's axes are the planet's direction then (ephemeris.ts moonBasis). The moon world keeps it for the way back. */
  t0: number;
  /** How far the sky's spin is held back (WorldMap spinHold), so the stars do not jump. */
  spinHold: number;
  /** The world the plane comes from. */
  from: string;
  /** What the pilot had set, so the crossing does not undo it (the assist mode, the open windows, the auto-warp switch). */
  ui?: { sas: string; planner: boolean; overview: boolean; autoWarp: boolean; /** The autopilot is flying the plane home from the moon (homeward.ts): it goes on over there. */ home?: boolean };
}
let box = new Map<string, Handoff>();
export const setHandoff = (worldId: string, h: Handoff) => { box.set(worldId, h); };
/** Taken once: the second call finds nothing. */
export function takeHandoff(worldId: string): Handoff | null { const h = box.get(worldId) ?? null; box.delete(worldId); return h; }
export const peekHandoff = (worldId: string): Handoff | null => box.get(worldId) ?? null;
export const clearHandoffs = () => { box = new Map(); };
