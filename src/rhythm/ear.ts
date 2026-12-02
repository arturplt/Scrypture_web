/** Ear training: rhythm dictation (hear a bar, write it on the grid) and spot the difference (are two bars the same?). Pure logic; the sound is played by the screens. */
import { barFromOnsets } from './bars';
import { gridStep, makeBar, type Groove } from './patterns';
import { levelOf } from './levels';

export interface Dictation { onsets: number[]; steps: number; /** steps in one cell of the answer grid */ grid: number; cells: number; level: number }

export function makeDictation(g: Groove, level: number, rng: () => number = Math.random): Dictation {
  const grid = gridStep(levelOf(level), g.ppulse);
  return { onsets: makeBar(g, level, rng), steps: g.steps, grid, cells: Math.ceil(g.steps / grid), level };
}

export interface DictationScore { right: number; missed: number[]; extra: number[]; pct: number }
/** `answer` is the set of grid cells the player marked. Right = marked and in the bar; each extra mark costs a quarter of a note like an extra tap does. */
export function scoreDictation(d: Dictation, answer: ReadonlySet<number>): DictationScore {
  const want = new Set(d.onsets.map(s => Math.round(s / d.grid)));
  const right = [...answer].filter(c => want.has(c)).length;
  const missed = [...want].filter(c => !answer.has(c)), extra = [...answer].filter(c => !want.has(c));
  const pct = Math.max(0, Math.round(((right - 0.25 * extra.length) / want.size) * 100));
  return { right, missed, extra, pct };
}

export interface Spot { a: number[]; b: number[]; same: boolean; /** what changed in b (for the reveal): a step that moved, was dropped or was added */ change?: { kind: 'moved' | 'dropped' | 'added'; from?: number; to?: number } }

/** Two bars: half the time identical, otherwise b has one note moved by one grid slot (or dropped, or added). Never equal when `same` is false. */
export function makeSpot(g: Groove, level: number, rng: () => number = Math.random): Spot {
  const grid = gridStep(levelOf(level), g.ppulse), a = makeBar(g, level, rng);
  if (rng() < 0.5) return { a, b: [...a], same: true };
  const taken = new Set(a), free = (s: number) => s >= 0 && s < g.steps && !taken.has(s) && s % grid === 0;
  const idx = Math.floor(rng() * a.length), from = a[idx], dir = rng() < 0.5 ? -1 : 1;
  for (const d of [dir, -dir]) {
    const to = from + d * grid;
    if (free(to)) return { a, b: a.map((s, i) => (i === idx ? to : s)).sort((x, y) => x - y), same: false, change: { kind: 'moved', from, to } };
  }
  if (a.length > 2) return { a, b: a.filter((_, i) => i !== idx), same: false, change: { kind: 'dropped', from } };
  for (let s = 0; s < g.steps; s += grid) if (free(s)) return { a, b: [...a, s].sort((x, y) => x - y), same: false, change: { kind: 'added', to: s } };
  return { a, b: [...a], same: true };
}

/** A bar string for a set of note starts on the groove's grid, for playing or showing. */
export const barOf = (g: Groove, level: number, onsets: number[]) => barFromOnsets(onsets, g.steps, gridStep(levelOf(level), g.ppulse));

/** One pulse bar: a note on every beat group (quarter notes in 4/4, dotted quarters in 6/8). Used by the inner clock and tempo-change drills. */
export function pulseBar(g: Groove): string {
  const group = g.ppulse === 2 ? 6 : g.ppulse;
  return g.steps % group === 0 ? ('x' + '-'.repeat(group - 1)).repeat(g.steps / group) : ('x' + '-'.repeat(g.ppulse - 1)).repeat(Math.floor(g.steps / g.ppulse)).padEnd(g.steps, '-');
}

/** Two-hands bars from a groove: the left hand plays its kick, the right hand its snare. null when the groove has no snare or no kick. */
export function twoHands(g: Groove): { left: string; right: string } | null {
  const only = (p: string) => Array.from(p, c => (c === 'x' ? 'x' : '.')).join('');
  return g.kick.includes('x') && g.snare.includes('x') ? { left: only(g.kick), right: only(g.snare) } : null;
}
