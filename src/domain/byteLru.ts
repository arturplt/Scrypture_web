/**
 * A least-recently-used set with a byte budget (docs/archive/PEN_ENVIRONMENT_ROADMAP.md, phase 5): the valley's pictures stay while they are in use, the
 * ones not used for the longest go first when the total is over the budget, and nothing used within the `pin` window is ever dropped (a picture
 * a canvas is being painted from is not pulled out from under it). Pure: time is passed in, and what is dropped is returned for the caller to free.
 */
export class ByteLru<K> {
  private items = new Map<K, { bytes: number; used: number }>();
  private total = 0;
  constructor(readonly budget: number, readonly pinMs = 1500) {}

  /** Marks a key used now (adding it, with no size yet, when new). */
  touch(key: K, now: number) {
    const e = this.items.get(key);
    if (e) { e.used = now; this.items.delete(key); this.items.set(key, e); }   // (the map keeps least-recent first)
    else this.items.set(key, { bytes: 0, used: now });
  }
  /** Records a key's size once known (an image's, when it has loaded). */
  size(key: K, bytes: number) {
    const e = this.items.get(key); if (!e) return;
    this.total += bytes - e.bytes; e.bytes = bytes;
  }
  has(key: K) { return this.items.has(key); }
  get bytes() { return this.total; }
  get count() { return this.items.size; }
  delete(key: K) { const e = this.items.get(key); if (!e) return; this.total -= e.bytes; this.items.delete(key); }

  /** The keys to drop now: least recently used first, only until the total fits, never one used within the pin window. */
  evict(now: number): K[] {
    const out: K[] = [];
    if (this.total <= this.budget) return out;
    for (const [key, e] of this.items) {
      if (this.total <= this.budget) break;
      if (now - e.used < this.pinMs) continue;
      out.push(key); this.total -= e.bytes; this.items.delete(key);
    }
    return out;
  }
}
