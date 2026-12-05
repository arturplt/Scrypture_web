import { useSyncExternalStore } from 'react';

/**
 * The world being made ready behind the Home screen. Pressing the plane in the pen does not cover the screen with a loading picture: the world is built hidden (App.tsx keeps it mounted),
 * Bobr says in the pen how far it is, and when it is ready a FLY! button appears; pressing it runs the pixel transition into the game (worldIntro.ts playWorldOut).
 */
export interface Stage {
  id: string | null; progress: number; ready: boolean; go: boolean;
  /** Go as soon as it is ready (a flight to the moon or home: no FLY! button); and the route to stay on while it is built (the world being flown now). */
  auto: boolean; from: string | null;
  /** The world that is on the screen and was mounted by App (a staged world once it has gone, or a flight's far end): it stays mounted while the next one is built behind it, so a swap is a change of which is shown. */
  live: string | null;
}
const NONE: Stage = { id: null, progress: 0, ready: false, go: false, auto: false, from: null, live: null };
let stage: Stage = NONE;
const subs = new Set<() => void>();
const set = (s: Stage) => { stage = s; subs.forEach(f => f()); };

export const getStage = (): Stage => stage;
/** Start building a world behind the Home screen. */
export const stageStart = (id: string, o: { auto?: boolean; from?: string } = {}) => set({ id, progress: 0, ready: false, go: false, auto: !!o.auto, from: o.from ?? null, live: stage.live });
/** How far the ground is (0..1), told by the world. */
export function stageProgress(p: number) { if (stage.id && !stage.go && Math.round(p * 100) !== Math.round(stage.progress * 100)) set({ ...stage, progress: Math.max(stage.progress, Math.min(1, p)) }); }
/** The world has all its ground and waits for the pilot. */
export function stageReady() { if (stage.id && !stage.ready) set({ ...stage, progress: 1, ready: true }); }
/** The pilot pressed FLY!: the world starts, and the screen shows it. */
export function stageGo() { if (stage.id && !stage.go) set({ ...stage, go: true }); }
export function stageClear() { if (stage.id) set({ ...NONE, live: stage.live }); }
/** The built world takes the screen: it is the live one now, and the one that was shown (a route's, or the old live one) goes when the route changes. (The caller navigates to it.) */
export function stageSwap() { if (stage.id && stage.ready) set({ ...NONE, live: stage.id }); }
/** A staged world that has gone (the pilot pressed FLY!) becomes the live one, so the next one can be built behind it. */
export function stagePromote() { if (stage.id && stage.go) set({ ...NONE, live: stage.id }); }
export function liveClear() { if (stage.live) set({ ...stage, live: null }); }
/** Whether App has this world mounted already (building or live): the route must not mount a second copy. */
export const isMounted = (id: string): boolean => stage.id === id || stage.live === id;
export const useStage = (): Stage => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, getStage);
