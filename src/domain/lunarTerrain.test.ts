import { afterEach, describe, expect, it } from 'vitest';
import { CUBE_N, MOON_N, FACES, netToDir, setCubeSize } from './cube';
import { elevation, elevationBroad, terraceFarMesh, terraceLakeAt, terraceLakesIn, setGenParams } from './terrace';
import { MOON_GEN } from './worldsave';
import { WATER, World } from './worldgen';

afterEach(() => { setCubeSize(0); setGenParams(null); });

describe('orbital terrain', () => {
  it('keeps lunar basins and corners dry at every scale', () => {
    const world = new World(137, undefined, 'terraced', null, MOON_N, MOON_GEN);
    const h = MOON_N / 2;
    expect(terraceLakesIn(-3*h, -3*h, 5*h, 3*h, world.seed)).toEqual([]);
    for (const face of FACES) {
      for (let j = -h; j <= h; j += 80) for (let i = -h; i <= h; i += 80) {
        const x = face.ix * MOON_N + i, y = face.iy * MOON_N + j;
        expect(elevation(x, y, world.seed)).toBeGreaterThanOrEqual(1);
        expect(elevationBroad(x, y, world.seed)).toBeGreaterThanOrEqual(1);
        expect(terraceLakeAt(x, y, world.seed)).toBe(false);
      }
      expect(world.terrainAt(face.ix * MOON_N + h - 1, face.iy * MOON_N + h - 1)).not.toBe(WATER);
    }
  });

  it.each([MOON_N, CUBE_N])('joins all six distant faces at size %i', size => {
    setCubeSize(size);
    setGenParams(size === MOON_N ? MOON_GEN : null);
    const edges = new Map<string, number>(), dir = [0, 0, 0];
    const divisions = 28, up = 2;
    for (const f of FACES) {
      const gen = terraceFarMesh(137, f.ix * size, f.iy * size, size / divisions, size / 2, false, 0, up);
      let result = gen.next();
      while (!result.done) result = gen.next();
      const { cols, pos } = result.value;
      for (let y = 0; y < cols; y++) for (let x = 0; x < cols; x++) {
        if (x && y && x < cols - 1 && y < cols - 1) continue;
        const i = (y * cols + x) * 3;
        expect(netToDir(pos[i], pos[i+1], dir)).toBe(true);
        const key = dir.map(v => Math.round(v * 1e7)).join(',');
        const height = pos[i+2];
        if (edges.has(key)) expect(height, key).toBeCloseTo(edges.get(key)!, 5);
        edges.set(key, height);
      }
    }
    expect(edges.size).toBe(12 * (divisions * up - 1) + 8);
  });
});
