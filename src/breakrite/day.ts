/** Today's date where the player is, YYYY-MM-DD: the Daily Challenge's seed. */
export function todayKey(d = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
