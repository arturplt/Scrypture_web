/**
 * Turns a bar string (see bars.ts) into written notation: note values, dots, ties across beats, beams and rests. Pure: no drawing here.
 * Positions are in steps (so the same x as the dot lanes and the playhead). Meters drawn: 2/4, 3/4, 4/4 (a beat = 4 steps), 6/8 (two groups of 6 steps)
 * and triplets (a beat = 3 steps). Anything else (7/8, shared-cycle polyrhythm) is not drawn: `layoutBar` returns null.
 */
import { parseBar } from './bars';

export type Value = 'whole' | 'half' | 'quarter' | 'eighth' | 'sixteenth';
export interface Piece { kind: 'note' | 'rest'; step: number; steps: number; val: Value; dots: 0 | 1; /** a note tied to the next piece */ tieNext: boolean; /** pieces with the same id are beamed together (-1: none) */ beam: number }
export interface NotationBar { steps: number; /** steps in a beat group */ group: number; /** steps in a written bar (bar lines) */ barSteps: number; sig: string; triplets: boolean; pieces: Piece[] }

type Cut = { steps: number; val: Value; dots: 0 | 1 };
const SIXTEENTH_GRID: Cut[] = [
  { steps: 16, val: 'whole', dots: 0 }, { steps: 12, val: 'half', dots: 1 }, { steps: 8, val: 'half', dots: 0 }, { steps: 6, val: 'quarter', dots: 1 },
  { steps: 4, val: 'quarter', dots: 0 }, { steps: 3, val: 'eighth', dots: 1 }, { steps: 2, val: 'eighth', dots: 0 }, { steps: 1, val: 'sixteenth', dots: 0 },
];
const TRIPLET_GRID: Cut[] = [
  { steps: 12, val: 'whole', dots: 0 }, { steps: 9, val: 'half', dots: 1 }, { steps: 6, val: 'half', dots: 0 }, { steps: 3, val: 'quarter', dots: 0 },
  { steps: 2, val: 'quarter', dots: 0 }, { steps: 1, val: 'eighth', dots: 0 },
];

/** Cut a stretch (start, length) into written values. A note that starts on a beat may run on over later beats; one that starts off the beat is tied at the next beat. A bar line is never crossed. */
function cut(start: number, len: number, grid: Cut[], group: number, barSteps: number): Cut[] {
  const out: Cut[] = [];
  let s = start, left = len;
  while (left > 0) {
    const toBar = barSteps - (s % barSteps), onGroup = s % group === 0;
    const max = Math.min(left, toBar, onGroup ? left : group - (s % group));
    const c = grid.find(g => g.steps <= max) ?? grid[grid.length - 1];
    out.push(c); s += c.steps; left -= c.steps;
  }
  return out;
}

export function layoutBar(bar: string, groove: { steps: number; ppulse: number; sig: string }): NotationBar | null {
  const { steps, ppulse } = groove;
  if (bar.length !== steps || groove.sig === 'shared cycle') return null;
  const triplets = ppulse === 3, group = ppulse === 2 ? 6 : ppulse;
  if (![2, 3, 4].includes(ppulse) || steps % group !== 0) return null;
  const barSteps = ppulse === 4 && steps % 16 === 0 ? 16 : steps;
  const grid = triplets ? TRIPLET_GRID : SIXTEENTH_GRID;
  const { onsets, durs } = parseBar(bar);
  const pieces: Piece[] = [];
  const addRest = (from: number, to: number) => { let s = from; for (const c of cut(from, to - from, grid, group, barSteps)) { pieces.push({ kind: 'rest', step: s, steps: c.steps, val: c.val, dots: c.dots, tieNext: false, beam: -1 }); s += c.steps; } };
  let at = 0;
  onsets.forEach((o, i) => {
    if (o > at) addRest(at, o);
    let s = o;
    const cs = cut(o, durs[i], grid, group, barSteps);
    cs.forEach((c, k) => { pieces.push({ kind: 'note', step: s, steps: c.steps, val: c.val, dots: c.dots, tieNext: k < cs.length - 1, beam: -1 }); s += c.steps; });
    at = o + durs[i];
  });
  if (at < steps) addRest(at, steps);
  // beams: consecutive eighth / sixteenth notes (not rests) inside one beat group
  let id = 0, run: Piece[] = [];
  const flush = () => { if (run.length > 1) { run.forEach(p => { p.beam = id; }); id++; } run = []; };
  for (const p of pieces) {
    const beamable = p.kind === 'note' && (p.val === 'eighth' || p.val === 'sixteenth');
    if (beamable && run.length && Math.floor(run[0].step / group) !== Math.floor(p.step / group)) flush();
    if (beamable) run.push(p); else flush();
  }
  flush();
  return { steps, group, barSteps, sig: groove.sig.split(',')[0], triplets, pieces };
}

/** Total steps covered by the pieces (always the bar length for a well-formed layout). */
export const coveredSteps = (nb: NotationBar) => nb.pieces.reduce((n, p) => n + p.steps, 0);
