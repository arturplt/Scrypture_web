import type { WordData } from '../words';

/** The word list as the word games use it: common words make the puzzles, every word is accepted as an answer. */
export interface Kit {
  common: Set<string>; all: Set<string>;
  commonByLen: Map<number, string[]>;
  /** Words of one length grouped by the pattern left when one letter is blanked (c_t), built when a game first needs that length. */
  bucket(n: number): Map<string, string[]>;
  /** The list as a packed letter tree (built when Letter Grid first needs it). */
  trie(): Trie;
}
export function makeKit({ common, all }: WordData): Kit {
  const commonSet = new Set(common), byLen = new Map<number, string[]>();
  for (const w of common) { const l = byLen.get(w.length); if (l) l.push(w); else byLen.set(w.length, [w]); }
  const buckets = new Map<number, Map<string, string[]>>();
  let trie: Trie | null = null;
  return {
    common: commonSet, all, commonByLen: byLen,
    bucket(n) {
      let m = buckets.get(n);
      if (m) return m;
      m = new Map();
      for (const w of all) if (w.length === n) for (let i = 0; i < n; i++) { const k = w.slice(0, i) + '_' + w.slice(i + 1); const a = m.get(k); if (a) a.push(w); else m.set(k, [w]); }
      buckets.set(n, m);
      return m;
    },
    trie() { return trie ??= buildTrie(all); },
  };
}

/** Words one letter away from `w`. */
export function neighbours(kit: Kit, w: string, commonOnly: boolean): string[] {
  const m = kit.bucket(w.length), out: string[] = [];
  for (let i = 0; i < w.length; i++) for (const v of m.get(w.slice(0, i) + '_' + w.slice(i + 1)) ?? []) if (v !== w && (!commonOnly || kit.common.has(v))) out.push(v);
  return out;
}
/** Breadth-first search from `start`; stops early at `goal`. */
export function bfs(kit: Kit, start: string, commonOnly: boolean, goal?: string) {
  const prev = new Map<string, string | null>([[start, null]]), dist = new Map<string, number>([[start, 0]]), q = [start];
  for (let h = 0; h < q.length; h++) {
    const w = q[h];
    if (w === goal) break;
    for (const v of neighbours(kit, w, commonOnly)) if (!prev.has(v)) { prev.set(v, w); dist.set(v, dist.get(w)! + 1); q.push(v); }
  }
  return { prev, dist };
}
export function pathTo(prev: Map<string, string | null>, goal: string): string[] {
  const p: string[] = [];
  for (let w: string | null | undefined = goal; w != null; w = prev.get(w)) p.unshift(w);
  return p;
}
export const oneApart = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++d > 1) return false; return d === 1; };

/** Words that use exactly the same letters. */
export const anagramsOf = (kit: Kit, w: string): string[] => {
  const sig = [...w].sort().join('');
  return [...kit.all].filter(x => x.length === w.length && x !== w && [...x].sort().join('') === sig);
};

/**
 * A letter tree in four typed arrays (first child, next sibling, letter, end-of-word): about 3 MB for the whole list, where one object
 * per letter would take tens of MB on a phone. Node 0 is the root; -1 means none.
 */
export interface Trie { letter: Uint8Array; end: Uint8Array; first: Int32Array; next: Int32Array; size: number }
export function buildTrie(words: Iterable<string>): Trie {
  const sorted = [...words].filter(w => /^[a-z]+$/.test(w)).sort();
  let cap = 1;
  for (const w of sorted) cap += w.length;
  const letter = new Uint8Array(cap), end = new Uint8Array(cap), first = new Int32Array(cap).fill(-1), next = new Int32Array(cap).fill(-1), last = new Int32Array(cap).fill(-1);
  let n = 1, prev = '';
  const stack = [0];
  for (const w of sorted) {
    if (w === prev) continue;
    let l = 0;
    const m = Math.min(w.length, prev.length);
    while (l < m && w[l] === prev[l]) l++;
    stack.length = l + 1;
    for (let i = l; i < w.length; i++) {
      const p = stack[i], id = n++;
      letter[id] = w.charCodeAt(i) - 96;
      if (first[p] < 0) first[p] = id; else next[last[p]] = id;
      last[p] = id;
      stack.push(id);
    }
    end[stack[w.length]] = 1;
    prev = w;
  }
  return { letter: letter.slice(0, n), end: end.slice(0, n), first: first.slice(0, n), next: next.slice(0, n), size: n };
}
const child = (t: Trie, node: number, code: number) => { for (let c = t.first[node]; c >= 0; c = t.next[c]) if (t.letter[c] === code) return c; return -1; };
export function trieHas(t: Trie, w: string): boolean {
  let n = 0;
  for (let i = 0; i < w.length; i++) { n = child(t, n, w.charCodeAt(i) - 96); if (n < 0) return false; }
  return t.end[n] === 1;
}

/** The squares touching each square of a size x size grid (diagonals too). */
export function neighbourTable(size: number): number[][] {
  return Array.from({ length: size * size }, (_, i) => {
    const r = (i / size) | 0, c = i % size, o: number[] = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const rr = r + dr, cc = c + dc; if ((dr || dc) && rr >= 0 && cc >= 0 && rr < size && cc < size) o.push(rr * size + cc); }
    return o;
  });
}
/** Every word of `min`+ letters that can be traced through the tiles ("qu" is one tile). */
export function solveGrid(t: Trie, tiles: string[], size: number, min: number): Set<string> {
  const N = size * size, out = new Set<string>(), seen = new Uint8Array(N), NB = neighbourTable(size);
  const dfs = (i: number, node: number, s: string) => {
    let n = node;
    for (const ch of tiles[i]) { n = child(t, n, ch.charCodeAt(0) - 96); if (n < 0) return; }
    const w = s + tiles[i];
    if (t.end[n] && w.length >= min) out.add(w);
    seen[i] = 1;
    for (const j of NB[i]) if (!seen[j]) dfs(j, n, w);
    seen[i] = 0;
  };
  for (let i = 0; i < N; i++) dfs(i, 0, '');
  return out;
}
/** A way to trace `s` through the tiles (square numbers), or null. */
export function tracePath(tiles: string[], size: number, s: string): number[] | null {
  const NB = neighbourTable(size), used: number[] = [];
  const go = (i: number, k: number): number[] | null => {
    const t = tiles[i];
    if (s.substr(k, t.length) !== t) return null;
    const nk = k + t.length;
    used.push(i);
    if (nk === s.length) return used.slice();
    for (const j of NB[i]) if (!used.includes(j)) { const r = go(j, nk); if (r) return r; }
    used.pop();
    return null;
  };
  for (let i = 0; i < tiles.length; i++) { const r = go(i, 0); if (r) return r; }
  return null;
}
