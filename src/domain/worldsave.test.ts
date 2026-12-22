import { describe, expect, it } from 'vitest';
import { GRASS, tileKey, type TileState } from './worldgen';
import { decodeChanges, encodeChanges, MAX_CHANGES, newSavedWorld, sanitizeWorlds } from './worldsave';

const tile: TileState = { t: GRASS, v: 0, d: 0, s: 1 };

describe('saving a world with more changes than a save holds', () => {
  const m = new Map<number, TileState>();
  for (let i = 0; m.size < MAX_CHANGES + 500; i++) m.set(tileKey(i % 300, Math.floor(i / 300)), tile);   // (old changes, near the start)
  for (let i = 0; i < 400; i++) m.set(tileKey(5000 + (i % 20), 5000 + Math.floor(i / 20)), tile);          // (the newest, where the player is)

  it('keeps the tiles round the plane, through a save and a reload', () => {
    const saved = encodeChanges(m, { x: 5010, y: 5010 });
    expect(saved).toHaveLength(MAX_CHANGES);
    const world = { ...newSavedWorld('w', 'W', 1, 0), changes: saved };
    const back = new Map(decodeChanges(sanitizeWorlds({ list: [world] }).list[0].changes));
    for (let i = 0; i < 400; i++) expect(back.has(tileKey(5000 + (i % 20), 5000 + Math.floor(i / 20)))).toBe(true);
  });
  it('keeps everything, in order, when it fits', () => {
    const few = new Map([...m].slice(0, 50));
    expect(encodeChanges(few, { x: 9e5, y: 0 }).map(c => tileKey(c[0], c[1]))).toEqual([...few.keys()]);
  });
});
