/**
 * Relics of the moon: unique things lying about on it, to find on foot. They come from the moon world's seed like the sticks do (one chance per RELIC_CELL x RELIC_CELL tile cell, fixed
 * place and kind), a few more stand round the landing site, and which ones have been picked up is kept in the saved moon world (`moon.relics`, by id). Each of the KINDS is a different thing,
 * so finding them all is a collection; the achievements count the kinds (relics.ts RELIC_KINDS) and the total.
 */
import { hash01 } from './worldgen';
import { insideFace } from './cube';

export const RELIC_CELL = 40;
export const RELIC_CHANCE = 0.55;
export const RELIC_PICK_RADIUS = 1.1;   // tiles
/** The kinds: a short id (kept in the save), the name shown on pickup, the colour of its glint (r, g, b, 0..1), and how the ground sprite is tinted. */
export const RELIC_KINDS = [
  { id: 'flag', name: 'Old flag', tint: [0.95, 0.35, 0.3] },
  { id: 'geode', name: 'Moon geode', tint: [0.6, 0.45, 0.95] },
  { id: 'lens', name: 'Glass lens', tint: [0.5, 0.85, 0.95] },
  { id: 'coin', name: 'Strange coin', tint: [0.95, 0.8, 0.3] },
  { id: 'seed', name: 'Frozen seed', tint: [0.55, 0.9, 0.5] },
  { id: 'rover', name: 'Rover wheel', tint: [0.75, 0.75, 0.8] },
  { id: 'note', name: 'Folded note', tint: [0.95, 0.92, 0.8] },
  { id: 'crystal', name: 'Blue crystal', tint: [0.35, 0.55, 1.0] },
  { id: 'bone', name: 'Beaver bone', tint: [0.92, 0.88, 0.78] },
  { id: 'helmet', name: 'Tiny helmet', tint: [0.9, 0.9, 0.95] },
  { id: 'star', name: 'Fallen star', tint: [1.0, 0.95, 0.5] },
  { id: 'egg', name: 'Moon egg', tint: [0.9, 0.55, 0.8] },
] as const;
export type RelicKind = (typeof RELIC_KINDS)[number]['id'];
export interface Relic { id: string; kind: number; x: number; y: number }

export function relicInCell(seed: number, i: number, j: number): Relic | null {
  const s = seed & 0xffff;
  if (hash01(i, j, s, 701) > RELIC_CHANCE) return null;
  const x = (i + 0.1 + 0.8 * hash01(i, j, s, 702)) * RELIC_CELL, y = (j + 0.1 + 0.8 * hash01(i, j, s, 703)) * RELIC_CELL;
  if (!insideFace(x, y, 8)) return null;
  const kind = Math.floor(hash01(i, j, s, 704) * RELIC_KINDS.length);
  return { id: `${RELIC_KINDS[kind].id}:${i},${j}`, kind, x, y };
}
/** The relics whose cells touch the rectangle (tiles). */
export function relicsIn(seed: number, x0: number, y0: number, x1: number, y1: number): Relic[] {
  const out: Relic[] = [];
  for (let j = Math.floor(y0 / RELIC_CELL); j <= Math.floor(y1 / RELIC_CELL); j++) for (let i = Math.floor(x0 / RELIC_CELL); i <= Math.floor(x1 / RELIC_CELL); i++) { const r = relicInCell(seed, i, j); if (r) out.push(r); }
  return out;
}
/** The kind ids found among picked-up relic ids. */
export const kindsFound = (ids: readonly string[]): Set<string> => new Set(ids.map(k => k.split(':')[0]));
/** Achievement events for a found-list: the first relic, five, and one of every kind (names for `actions.flewOverLake`, which keeps each once). */
export function relicEvents(ids: readonly string[]): string[] {
  const ev: string[] = [];
  if (ids.length >= 1) ev.push('ev:moon_relic_1');
  if (ids.length >= 5) ev.push('ev:moon_relic_5');
  if (kindsFound(ids).size >= RELIC_KINDS.length) ev.push('ev:moon_relic_all');
  return ev;
}
