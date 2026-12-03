/** `prefers-reduced-motion`, read when asked and watched for changes while the page is open (a setting changed at runtime takes effect at once). */
const query = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null);
export const prefersReducedMotion = () => !!query()?.matches;
/** Calls `cb` with the new value whenever the setting changes; returns the function that stops it. */
export function onReducedMotion(cb: (reduced: boolean) => void): () => void {
  const mq = query();
  if (!mq) return () => {};
  const on = () => cb(mq.matches);
  mq.addEventListener?.('change', on);
  return () => mq.removeEventListener?.('change', on);
}
