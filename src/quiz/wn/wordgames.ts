import type { Rng } from '../types';
import { mix, pickOf, rn, type Outcome } from './core';
import { anagramsOf, bfs, oneApart, pathTo, solveGrid, tracePath, type Kit } from './words';

/* ---------------- Anagrams ---------------- */
export const ANAGRAM_LEN = [4, 4, 5, 5, 5, 6, 6, 7, 7, 8, 9, 10];
export interface AnagramPuzzle { word: string; tiles: string[]; n: number; time: number }
export function genAnagram(kit: Kit, level: number, r: Rng): AnagramPuzzle {
  const n = ANAGRAM_LEN[level - 1], pool = (kit.commonByLen.get(n) ?? []).filter(w => !w.endsWith('s') && new Set(w).size > 2);
  const word = pickOf(r, pool.length ? pool : kit.commonByLen.get(n)!);
  let tiles: string[], g = 0;
  do { tiles = mix(r, [...word]); } while ((tiles.join('') === word || kit.all.has(tiles.join(''))) && ++g < 60);
  return { word, tiles, n, time: Math.max(20, 44 - level * 2) + (n >= 7 ? 8 : 0) + (n >= 9 ? 8 : 0) };
}
/** Any real word made of exactly these letters counts. */
export const anagramAccepts = (p: AnagramPuzzle, kit: Kit, guess: string) => guess.length === p.n && [...guess].sort().join('') === [...p.word].sort().join('') && (guess === p.word || kit.all.has(guess));
export function anagramOutcome(p: AnagramPuzzle, kit: Kit, level: number, got: string | null, hints: number, left: number, ms: number): Outcome {
  if (!got) return { ok: false, pts: 0, msg: `${p.word.toUpperCase()}`, note: p.word, ms: null, upN: 3, down: true };
  const alt = anagramsOf(kit, got).filter(x => kit.common.has(x)).slice(0, 3);
  return { ok: hints === 0, pts: Math.round((10 * p.n + left) * level / (1 + hints)), msg: `${got.toUpperCase()}${got !== p.word ? ` (${p.word.toUpperCase()})` : alt.length ? ` · ${alt.map(x => x.toUpperCase()).join(', ')}` : ''}`, note: got, ms, upN: 3, down: true };
}

/* ---------------- Word Ladder ---------------- */
export const LADDER_TAB: [number, number][] = [[3, 2], [3, 3], [4, 3], [4, 3], [4, 4], [4, 4], [5, 4], [4, 5], [5, 5], [5, 6], [6, 5], [6, 6]];
export interface LadderPuzzle { start: string; goal: string; par: number; route: string[]; time: number }
/** A start and goal `d` common-word steps apart whose shortest route over the whole list is not much shorter. */
export function genLadder(kit: Kit, level: number, r: Rng): LadderPuzzle {
  const [n, d] = LADDER_TAB[level - 1], pool = kit.commonByLen.get(n) ?? [], ps = new Set(pool);
  for (let t = 0; t < 80; t++) {
    const s = pickOf(r, pool), { dist } = bfs(kit, s, true), c = [...dist].filter(([w, k]) => k === d && ps.has(w)).map(x => x[0]);
    if (!c.length) continue;
    const e = pickOf(r, c), full = bfs(kit, s, false, e), opt = full.dist.get(e)!;
    if (opt >= Math.max(2, d - 1)) return { start: s, goal: e, par: opt, route: pathTo(full.prev, e), time: 45 + opt * 15 };
  }
  const s = pickOf(r, pool), { prev, dist } = bfs(kit, s, false);
  const far = [...dist].filter(([w, k]) => k >= 2 && ps.has(w)).sort((a, b) => b[1] - a[1])[0] ?? [s, 0];
  return { start: s, goal: far[0], par: far[1], route: pathTo(prev, far[0]), time: 45 + far[1] * 15 };
}
export type LadderError = 'len' | 'diff' | 'unknown' | 'dup';
export function ladderStep(kit: Kit, chain: string[], w: string, n: number): LadderError | null {
  if (w.length !== n) return 'len';
  if (!oneApart(chain[chain.length - 1], w)) return 'diff';
  if (!kit.all.has(w)) return 'unknown';
  return chain.includes(w) ? 'dup' : null;
}
/** The next word on a shortest route from where the chain is now (null when the chain is cut off from the goal). */
export function ladderHint(kit: Kit, chain: string[], goal: string): string | null {
  const last = chain[chain.length - 1], { prev } = bfs(kit, last, false, goal), p = pathTo(prev, goal);
  return p.length >= 2 && p[0] === last ? p[1] : null;
}
export function ladderOutcome(p: LadderPuzzle, level: number, chain: string[], won: boolean, hints: number, ms: number): Outcome {
  const steps = chain.length - 1;
  if (!won) return { ok: false, pts: 0, msg: p.route.map(w => w.toUpperCase()).join(' > '), note: `${p.start}-${p.goal}`, ms: null, upN: 2, down: true };
  return { ok: steps <= p.par + 1 && hints === 0, pts: Math.max(5, Math.round(30 * level * Math.min(1, p.par / steps)) - hints * 10 * level), msg: `${steps}/${p.par}`, note: `${p.start}-${p.goal}`, ms, upN: 2, down: true };
}

/* ---------------- Letter Grid ---------------- */
const LETTERS = 'eeeeeeeeeeeaaaaaaaaiiiiiiiooooooonnnnnnrrrrrrttttttllllsssssuuuuddddgggbbccmmmppffhhhvvwwyykjxqz';
export const gridPoints = (w: string) => (w.length <= 4 ? 1 : w.length === 5 ? 2 : w.length === 6 ? 3 : w.length === 7 ? 5 : 11);
export interface GridPuzzle { tiles: string[]; size: number; min: number; sol: Set<string>; common: string[]; total: number; time: number }
export function genGrid(kit: Kit, level: number, r: Rng, force?: number): GridPuzzle {
  const size = force ?? (level <= 6 ? 4 : 5), min = size === 6 ? (level <= 4 ? 3 : 4) : level <= 8 ? 3 : 4, need = size === 4 ? 22 : size === 5 ? 45 : 80, trie = kit.trie(), tries = size === 6 ? 5 : 40;
  let tiles: string[] = [], sol = new Set<string>(), best: { tiles: string[]; sol: Set<string>; n: number } | null = null;
  for (let t = 0; t < tries; t++) {
    tiles = Array.from({ length: size * size }, () => { const c = pickOf(r, LETTERS as unknown as string[]); return c === 'q' ? 'qu' : c; });
    let v = tiles.filter(c => 'aeiou'.includes(c[0])).length;
    for (let i = 0; v < size * size * .32 && i < tiles.length; i++) if (!'aeiou'.includes(tiles[i][0]) && rn(r, 2)) { tiles[i] = pickOf(r, 'aaeeeiioou' as unknown as string[]); v++; }
    sol = solveGrid(trie, tiles, size, min);
    const n = [...sol].filter(w => kit.common.has(w)).length;
    if (!best || n > best.n) best = { tiles, sol, n };
    if (n >= need) break;
  }
  ({ tiles, sol } = best!);
  const common = [...sol].filter(w => kit.common.has(w));
  return { tiles, size, min, sol, common, total: common.reduce((a, w) => a + gridPoints(w), 0), time: size === 6 ? 300 : Math.max(90, 190 - level * 10) };
}
export type GridVerdict = 'short' | 'dup' | 'ok' | 'no';
export const gridJudge = (p: GridPuzzle, found: string[], w: string): GridVerdict => w.length < p.min ? 'short' : found.includes(w) ? 'dup' : p.sol.has(w) ? 'ok' : 'no';
export const gridTrace = (p: GridPuzzle, s: string) => tracePath(p.tiles, p.size, s);
export function gridOutcome(p: GridPuzzle, level: number, found: string[], score: number): Outcome {
  const pct = p.total ? Math.min(1, score / p.total) : 0, ok = pct >= .2;
  return { ok, pts: score * level, msg: `${found.length} · ${score}/${p.total} (${Math.round(pct * 100)}%)`, note: `${found.length} words ${Math.round(pct * 100)}%`, ms: null, upN: 1, down: pct < .07 };
}

/* ---------------- Letter Grid marathon (6 x 6) ---------------- */
/** A 6 x 6 board with five minutes on the clock; words of 4+ letters from level 5. */
export function genMarathon(kit: Kit, level: number, r: Rng): GridPuzzle {
  return genGrid(kit, level, r, 6);
}

/* ---------------- Word Builder ---------------- */
export interface BuilderPuzzle { letters: string[]; centre: string; sol: Set<string>; common: string[]; total: number; pangrams: string[]; time: number }
export const BUILDER_MIN = 4;
export const builderPoints = (w: string, k: number) => (w.length === BUILDER_MIN ? 1 : w.length) + (new Set(w).size === k ? 7 : 0);
export function genBuilder(kit: Kit, level: number, r: Rng): BuilderPuzzle {
  const k = level <= 6 ? 7 : level <= 10 ? 8 : 9, need = k === 7 ? 20 : 25;
  const cands = [...kit.common].filter(w => w.length >= k && new Set(w).size === k);
  let best: BuilderPuzzle | null = null;
  for (let t = 0; t < 30; t++) {
    const base = pickOf(r, cands), letters = [...new Set(base)], centre = pickOf(r, letters), set = new Set(letters);
    const sol = new Set<string>();
    for (const w of kit.all) if (w.length >= BUILDER_MIN && w.includes(centre) && [...w].every(c => set.has(c))) sol.add(w);
    const common = [...sol].filter(w => kit.common.has(w));
    if (!best || common.length > best.common.length) best = { letters: mix(r, letters), centre, sol, common, total: common.reduce((a, w) => a + builderPoints(w, k), 0), pangrams: [...sol].filter(w => new Set(w).size === k), time: 150 + (k - 7) * 30 };
    if (common.length >= need) break;
  }
  return best!;
}
export type BuilderVerdict = 'short' | 'centre' | 'letters' | 'dup' | 'ok' | 'no';
export function builderJudge(p: BuilderPuzzle, found: string[], w: string): BuilderVerdict {
  if (w.length < BUILDER_MIN) return 'short';
  if (![...w].every(c => p.letters.includes(c))) return 'letters';
  if (!w.includes(p.centre)) return 'centre';
  return found.includes(w) ? 'dup' : p.sol.has(w) ? 'ok' : 'no';
}
export function builderOutcome(p: BuilderPuzzle, found: string[], score: number): Outcome {
  const pct = p.total ? Math.min(1, score / p.total) : 0;
  return { ok: pct >= .25, pts: score, msg: '', note: `${found.length} words ${Math.round(pct * 100)}%`, ms: null, upN: 1, down: pct < .1 };
}

/* ---------------- All anagrams ---------------- */
export const ALLANA_LEN = [4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 8];
export interface AllAnaPuzzle { words: string[]; tiles: string[]; time: number }
const groupCache = new WeakMap<Kit, Map<number, string[][]>>();
/** Sets of letters that spell 3+ words, at least two of them common (listen, silent, enlist, tinsel). */
function anagramGroups(kit: Kit, n: number): string[][] {
  let byLen = groupCache.get(kit);
  if (!byLen) groupCache.set(kit, byLen = new Map());
  let g = byLen.get(n);
  if (!g) {
    const m = new Map<string, string[]>();
    for (const w of kit.all) if (w.length === n) { const k = [...w].sort().join(''), l = m.get(k); if (l) l.push(w); else m.set(k, [w]); }
    g = [...m.values()].filter(l => l.length >= 3 && l.length <= 8 && l.filter(w => kit.common.has(w)).length >= 2).map(l => l.sort());
    byLen.set(n, g);
  }
  return g;
}
export function genAllAna(kit: Kit, level: number, r: Rng): AllAnaPuzzle {
  const words = pickOf(r, anagramGroups(kit, ALLANA_LEN[level - 1]));
  let tiles: string[], g = 0;
  do { tiles = mix(r, [...words[0]]); } while (words.includes(tiles.join('')) && ++g < 60);
  return { words, tiles, time: 30 + words.length * 12 };
}
export function allAnaOutcome(p: AllAnaPuzzle, found: string[]): Outcome {
  const n = found.length, all = n === p.words.length;
  return { ok: all, pts: n * 12 + (all ? 20 : 0), msg: all ? '' : p.words.filter(w => !found.includes(w)).map(w => w.toUpperCase()).join(', '), note: `${n}/${p.words.length}`, ms: null, upN: 2, down: n * 2 < p.words.length };
}
