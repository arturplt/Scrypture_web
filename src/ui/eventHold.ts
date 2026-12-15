import { useEffect, useRef, useSyncExternalStore } from 'react';
import { store } from '../data/hooks';

/** An achievement or a level-up is on the screen (EventHost): whatever was going on stands still until it is dismissed. (The XP toast is not: it is gone in a moment.) */
export const eventHeld = (): boolean => { const e = store.getEvents()[0]; return !!e && e.type !== 'taskComplete'; };
export const useEventHold = (): boolean => useSyncExternalStore(store.subscribe, eventHeld, () => false);

/** For a game that has its own pause: it is paused while an event is up and goes on by itself after, unless the player had paused it meanwhile. `paused`: whether the game is paused now. */
export function useEventPause(paused: boolean, pause: (p: boolean) => void, active = true) {
  const held = useEventHold(), mine = useRef(false), p = useRef(pause); p.current = pause;
  useEffect(() => {
    if (held && active && !paused) { mine.current = true; p.current(true); }
    else if (!held && mine.current) { mine.current = false; p.current(false); }
  }, [held, active, paused]);
}
