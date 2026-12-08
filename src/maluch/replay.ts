/** A run as what was pressed on each step. The engine is deterministic, so that is the whole replay. */
import { millis, newGame, tick, type Controls, type Game } from './game';
import type { Level } from './levels';
import { buildFrom, specOf } from './spec';

const code = (c: Controls) => (c.gas ? 1 : 0) | (c.brake ? 2 : 0) | (c.tilt < 0 ? 4 : 0) | (c.tilt > 0 ? 8 : 0) | (c.turn ? 16 : 0) | (c.boost ? 32 : 0);
const controls = (n: number): Controls => ({ gas: !!(n & 1), brake: !!(n & 2), tilt: n & 4 ? -1 : n & 8 ? 1 : 0, turn: !!(n & 16), boost: !!(n & 32) });

/** Run-length packed: comma-separated pieces, each one base-32 digit for the keys (with a '+' before it while boosting) and then a base-36 count. */
export function pack(log: readonly Controls[]): string {
  const out: string[] = [];
  for (let i = 0, j = 0; i < log.length; i = j) {
    const n = code(log[i]);
    while (j < log.length && code(log[j]) === n) j++;
    out.push((n & 32 ? '+' : '') + (n & 31).toString(32) + (j - i).toString(36));
  }
  return out.join(',');
}
export function unpack(run: string, max = 120 * 600): Controls[] {
  const log: Controls[] = [];
  for (const piece of run.split(',')) {
    const plus = piece[0] === '+' ? 1 : 0, n = parseInt(piece[plus], 32), count = parseInt(piece.slice(plus + 1), 36);
    if (!(n >= 0) || !(count > 0) || log.length + count > max) return [];
    for (let i = 0; i < count; i++) log.push(controls(n | plus << 5));
  }
  return log;
}

export interface Ghost { game: Game; log: Controls[] }
/** The recorded run, ready to drive again, or null if it no longer finishes in its time (the level or the physics has changed, or another browser rounds differently). */
export function newGhost(level: Level, saved: { ms: number; run: string; build?: string } | undefined): Ghost | null {
  if (!saved) return null;
  const log = unpack(saved.run), spec = specOf(buildFrom(saved.build)), check = newGame(level, spec);
  for (const c of log) tick(check, c);
  return check.status === 'won' && millis(check) === saved.ms ? { game: newGame(level, spec), log } : null;
}
export function tickGhost(g: Ghost) {
  const c = g.log[g.game.ticks];
  if (c) tick(g.game, c);
}
