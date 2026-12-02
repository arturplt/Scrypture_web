/** The 22 grooves of the pattern picker. A groove sets the meter, the backing beat and the tempo range; the level table sets how hard the bar to echo is. */
import { levelOf, type Level } from './levels';

export interface Groove {
  id: string; name: string; sig: string;
  /** steps in one cycle (a step is a sixteenth, except in the shared-cycle polyrhythms) and steps per pulse (a beat) */
  steps: number; ppulse: number;
  /** suggested learning tempo */
  bpm: [number, number];
  /** backing parts: one char per step, x = hit */
  kick: string; snare: string; hat: string;
}
const g = (id: string, name: string, sig: string, steps: number, ppulse: number, bpm: [number, number], kick: string, snare: string, hat: string): Groove => ({ id, name, sig, steps, ppulse, bpm, kick, snare, hat });
const H16 = 'x.x.x.x.x.x.x.x.';
export const GROOVES: readonly Groove[] = [
  g('march', 'March', '2/4', 8, 4, [60, 120], 'x.......', '....x...', 'x.x.x.x.'),
  g('waltz', 'Waltz', '3/4', 12, 4, [60, 120], 'x...........', '....x...x...', 'x.x.x.x.x.x.'),
  g('rock', 'Basic rock', '4/4', 16, 4, [60, 140], 'x.......x.x.....', '....x.......x...', H16),
  g('four', 'Four on the floor', '4/4', 16, 4, [80, 140], 'x...x...x...x...', '....x.......x...', '..x...x...x...x.'),
  g('hiphop', 'Hip-hop', '4/4', 16, 4, [70, 100], 'x.....x..x......', '....x.......x...', H16),
  g('boombap', 'Boom bap', '4/4', 16, 4, [75, 100], 'x.....x...x.x...', '....x.......x...', H16),
  g('funk', 'Funk', '4/4', 16, 4, [70, 120], 'x..x......x.x...', '....x..x.x..x...', 'xxxxxxxxxxxxxxxx'),
  g('disco', 'Disco', '4/4', 16, 4, [100, 130], 'x...x...x...x...', '....x.......x...', '..x...x...x...x.'),
  g('reggae', 'Reggae one drop', '4/4', 16, 4, [60, 90], '........x.......', '........x.......', '..x...x...x...x.'),
  g('ska', 'Ska', '4/4', 16, 4, [80, 160], 'x...x...x...x...', '..x...x...x...x.', H16),
  g('shuffle', 'Shuffle', '4/4', 16, 4, [60, 120], 'x.......x.......', '....x.......x...', 'x..x..x..x..x..x'),
  g('swing', 'Jazz swing', '4/4', 16, 4, [80, 180], 'x...x...x...x...', '..x......x......', 'x..x..x.x..x..x.'),
  g('bossa', 'Bossa nova', '4/4', 16, 4, [80, 140], 'x..x..x.x..x..x.', 'x..x..x...x..x..', H16),
  g('clave23', 'Son clave 2-3', '4/4, two bars', 32, 4, [60, 120], 'x.......x.......x.......x.......', '....x...x.......x.....x.....x...', 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.'),
  g('clave32', 'Son clave 3-2', '4/4, two bars', 32, 4, [60, 120], 'x.......x.......x.......x.......', 'x.....x.....x.......x...x.......', 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.'),
  g('samba', 'Samba-inspired', '2/4', 8, 4, [80, 130], 'x...x...', '..x..x.x', 'x.x.x.x.'),
  g('dnb', 'Drum and bass', '4/4', 16, 4, [120, 180], 'x.........x.....', '....x.......x...', H16),
  g('halftime', 'Half-time groove', '4/4', 16, 4, [60, 140], 'x.........x.....', '........x.......', H16),
  g('jig', 'Compound jig', '6/8', 12, 2, [50, 120], 'x.....x.....', '..x.....x...', 'x.x.x.x.x.x.'),
  g('balkan', 'Balkan-style asymmetric metre', '7/8', 14, 2, [60, 120], 'x...x...x.....', '..x...x.x.....', 'x.x.x.x.x.x.x.'),
  g('triplet', 'Triplets', '4/4', 12, 3, [60, 120], 'x..x..x..x..', '...x.....x..', 'xxxxxxxxxxxx'),
  g('swing8', 'Swung eighths', '4/4', 12, 3, [60, 120], 'x.....x.....', '...x.....x..', 'x.xx.xx.xx.x'),
  g('poly32', 'Polyrhythm 3:2', 'shared cycle', 12, 4, [40, 100], 'x...x...x...', 'x.....x.....', 'x.x.x.x.x.x.'),
  g('poly43', 'Polyrhythm 4:3', 'shared cycle', 12, 4, [40, 100], 'x..x..x..x..', 'x...x...x...', 'x.x.x.x.x.x.'),
];
export const grooveById = (id: string): Groove => GROOVES.find(x => x.id === id) ?? GROOVES[2];

const GRID = { Q: 1, E: 0.5, S: 0.25 } as const;
/** Steps between the grid slots a level allows (quarters, eighths or sixteenths of a pulse-based bar). */
export const gridStep = (lv: Level, ppulse: number) => Math.max(1, Math.round(ppulse * GRID[lv.grid]));
/** Tempo for a groove: the level's tempo, kept inside the groove's suggested range. */
export const grooveBpm = (g: Groove, bpm: number) => Math.max(g.bpm[0], Math.min(g.bpm[1], Math.round(bpm)));

function weight(step: number, lv: Level, p: number): number {
  if (lv.bias === 'off') return step % p !== 0 ? 3 : 1;
  if (lv.bias === 'sync') return step % 2 === 1 ? 3 : step % p !== 0 ? 2 : 1;
  return 1;
}
/** The bar to echo: step numbers (sorted) of a groove at a level. Levels 1-4 always start on the first slot; `rng` is injectable for tests. */
export function makeBar(gr: Groove, level: number, rng: () => number = Math.random): number[] {
  const lv = levelOf(level), gs = gridStep(lv, gr.ppulse), slots: number[] = [];
  for (let s = 0; s < gr.steps; s += gs) slots.push(s);
  const n = Math.min(slots.length, lv.min + Math.floor(rng() * (lv.max - lv.min + 1)));
  const out: number[] = [];
  if (lv.bias === 'start') out.push(slots.shift()!);
  while (out.length < n && slots.length) {
    const w = slots.map(s => weight(s, lv, gr.ppulse)), total = w.reduce((a, b) => a + b, 0);
    let r = rng() * total, i = 0;
    while (i < slots.length - 1 && r >= w[i]) { r -= w[i]; i++; }
    out.push(slots.splice(i, 1)[0]);
  }
  return out.sort((a, b) => a - b);
}

/** Named patterns for practice: A, B, C... are fixed bars (the same for a groove and level every time); R is a random bar each time. */
export const PATTERN_TYPES = ['R', 'A', 'B', 'C', 'D', 'E', 'F'] as const;
export type PatternType = (typeof PATTERN_TYPES)[number];
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export interface NamedPattern { type: PatternType; notes: number[]; name: string }

/** Words for what a bar feels like, best fit first. */
function describe(notes: number[], ppulse: number): string[] {
  const n = notes.length, gaps = notes.slice(1).map((v, i) => v - notes[i]), minGap = Math.min(...gaps, Infinity);
  const off = notes.filter(v => v % ppulse !== 0).length, even = gaps.length > 0 && gaps.every(g => g === gaps[0]);
  let run = 1, longest = 1;
  for (const g of gaps) { run = g === minGap && minGap < ppulse ? run + 1 : 1; longest = Math.max(longest, run); }
  const out: string[] = [];
  if (even && off === 0) out.push('Steady');
  if (even) out.push('Even Skip');
  if (longest >= 3) out.push('Gallop');
  if (longest === 2) out.push('Double Tap');
  if (off === n) out.push('Offbeat');
  if (off / n >= 0.6) out.push('Syncopated');
  if (notes[0] !== 0) out.push('Late Start');
  if (off === 0) out.push('On the Beat');
  if (n >= 7) out.push('Busy'); if (n <= 3) out.push('Sparse');
  return [...out, 'Wanderer', 'Ripple', 'Tumble', 'Skip', 'Sway', 'Hop', 'Drift', 'Spark', 'Rattle', 'Stride'];
}

const sets = new Map<string, NamedPattern[]>();
/**
 * The named patterns of a groove at a level: A, B, C... in order, every one different from the others and with its own name. Fewer than six
 * when the level has too few possible bars (quarter notes in 4/4 allow only a handful). Fixed: the same every time.
 */
export function patternSet(gr: Groove, level: number): NamedPattern[] {
  const key = `${gr.id}/${level}`, hit = sets.get(key);
  if (hit) return hit;
  const out: NamedPattern[] = [], seen = new Set<string>(), names = new Set<string>();
  for (const type of PATTERN_TYPES.slice(1)) {
    let notes: number[] | null = null;
    for (let salt = 0; salt < 80 && !notes; salt++) {
      const cand = makeBar(gr, level, seeded(hash(`${key}/${type}/${salt}`)));
      if (!seen.has(cand.join(','))) { seen.add(cand.join(',')); notes = cand; }
    }
    if (!notes) continue;
    const words = describe(notes, gr.ppulse);
    const name = words.find(w => !names.has(w)) ?? `${words[0]} II`;
    names.add(name); out.push({ type, notes, name });
  }
  sets.set(key, out);
  return out;
}
export const patternNamed = (gr: Groove, level: number, type: string) => patternSet(gr, level).find(p => p.type === type) ?? null;

/** A bar for a type: A, B, C... the named fixed bar (a random bar if that letter does not exist at this level); R, a random bar. */
export function patternFor(gr: Groove, level: number, type: string, rng: () => number = Math.random): number[] {
  return patternNamed(gr, level, type)?.notes ?? makeBar(gr, level, rng);
}
