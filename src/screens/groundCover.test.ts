import { expect, it, vi } from 'vitest';
import { coverBiome, coverNames } from '../domain/groundCover';
import { GRASS, SAND, WATER, World } from '../domain/worldgen';
import { buildChunk, BLOCK_BYTES } from '../domain/chunkbuild';
import { coverPages, coverWidth, coverHeight } from './flightScenery';
import { WorldGL, type GroundChunk } from './worldgl';
import manifest from '../assets/flight-biomes.json';

it('matches biome indices to atlas pages and keeps every frame inside its strip', () => {
  expect(manifest.map(p => p.name)).toEqual(coverNames);
  expect([coverBiome('grassland', GRASS, 0), coverBiome('forest', GRASS, 9), coverBiome('lake', GRASS, 3),
    coverBiome('desert', SAND, 1), coverBiome('ocean', SAND, 1), coverBiome('desert', SAND, 30),
    coverBiome('desert', SAND, 60)]).toEqual([0, 1, 2, 3, 4, 5, 6]);
  for (const p of manifest) {
    expect(p.sprites).toHaveLength(6);
    for (const s of p.sprites) {
      expect(s.frames).toHaveLength(3);
      for (const [x, y, w, h] of s.frames) {
        expect(x + w).toBeLessThanOrEqual(coverWidth);
        expect(y + h).toBeLessThanOrEqual(p.height);
      }
    }
  }
});

it('scatters reproducibly on unoccupied land away from roads and water', () => {
  const world = new World(77), block = new Uint8ClampedArray(BLOCK_BYTES);
  const build = (x: number) => buildChunk(world, () => block, (_, y) => y % 2 === 0, x, 0);
  let count = 0;
  for (let cx = -5; cx <= 5; cx++) {
    const { cover, decos } = build(cx);
    expect(cover).toEqual(build(cx).cover);
    for (const word of cover) {
      const x = cx * 16 + (word & 15), y = (word >>> 4) & 15;
      const terrain = world.terrainAt(x, y);
      expect(terrain).not.toBe(WATER);
      expect(terrain === SAND && y % 2 === 0).toBe(false);
      expect(decos.some(d => d.x === x && d.y === y)).toBe(false);
      count++;
    }
  }
  expect(count).toBeGreaterThan(50);
});

it('requests only nearby pages, respects the quad budget and skips subpixel art', () => {
  const biomePages = coverPages(320, 0, (x, y, w, h) => ({u0:x, v0:y, u1:x+w, v1:y+h}));
  const vp = new Float32Array(16), quad = vi.fn(), requestPage = vi.fn(page => { page.requested = true; });
  vp[15] = 2;
  const view: WorldGL = Object.assign(Object.create(WorldGL.prototype), {
    vp, quad, biomePages, requestPage, reach: 80, H: 600, dpr: 1, tanY: 0.5, R: [1,0,0], U: [0,0,-1],
  });
  const chunks = [{ cx: 0, cy: 0, cover: new Uint32Array(1200) },
    { cx: 5, cy: 0, cover: new Uint32Array([1 << 8]) }] as GroundChunk[];
  const draw = () => view.groundCover(chunks, 0, 0, 100, 1, () => true);
  expect(coverHeight).toBeGreaterThan(0);
  draw();
  expect(requestPage).toHaveBeenCalledTimes(1);
  expect(quad).not.toHaveBeenCalled();
  biomePages[0].ready = true;
  draw();
  expect(quad).toHaveBeenCalledTimes(900);
  vp[15] = 1000;
  draw();
  expect(quad).toHaveBeenCalledTimes(900);
});
