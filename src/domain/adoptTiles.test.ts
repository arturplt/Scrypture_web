import { describe, expect, it } from 'vitest';
import { World, tileKey } from './worldgen';

describe('taking a chunk\'s tiles from the worker', () => {
  it('uses them, unless the ground changed since they were asked for or the page has its own', () => {
    const a = new World(7, undefined, 'terraced'), b = new World(7, undefined, 'terraced');
    const g = a.ownTiles(3, 4), at = b.field!.epoch;
    expect(b.adoptTiles(3, 4, g, at)).toBe(true); expect(b.adoptTiles(3, 4, g, at)).toBe(false);
    for (let i = 0; i < 16; i++) expect(b.terrainAt(48 + i, 64 + i)).toBe(a.terrainAt(48 + i, 64 + i));
    let x = 0, y = 0;   // some land to raise
    out: for (y = -200; y < 200; y += 8) for (x = -200; x < 200; x += 8) if (b.layerAt(x, y) > 2) break out;
    const h = a.ownTiles(Math.floor(x / 16), Math.floor(y / 16)), asked = b.field!.epoch, keys = b.sculpt([[x, y]], 1);
    expect(keys).toContain(tileKey(Math.floor(x / 16), Math.floor(y / 16)));
    expect(b.adoptTiles(Math.floor(x / 16), Math.floor(y / 16), h, asked)).toBe(false);
  });
});
