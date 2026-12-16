/**
 * Things the splash screen waits for before it leaves, so nothing pops in after it: the first screen holds the gate while its scene (the
 * onboarding's pen, the Starwatcher, the sky) loads and lets go when everything is drawn. A hold nobody lets go of is given up after `maxMs`.
 */
const holds = new Set<string>();
let waiters: (() => void)[] = [];

export const holdScene = (key: string) => { holds.add(key); };
export const releaseScene = (key: string) => {
  if (!holds.delete(key) || holds.size) return;
  const w = waiters; waiters = []; w.forEach(f => f());
};
/** Resolves when nothing is held (at once if nothing is), or after `maxMs` whatever happens. */
export const sceneClear = (maxMs: number) => new Promise<void>(resolve => {
  if (!holds.size) { resolve(); return; }
  waiters.push(resolve);
  setTimeout(resolve, maxMs);
});
