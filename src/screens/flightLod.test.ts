import { afterEach, describe, expect, it } from 'vitest';
import { CUBE_N, MOON_N, setCubeSize } from '../domain/cube';
import { FAR_LEVEL_FROM_HILLS, TERRACE_FAR_LODS_HILLS } from '../domain/terrace';
import { flightLod, nextGroundMesh, visibleGroundFaces } from './flightLod';

describe('flight terrain streaming', () => {
  const rings = TERRACE_FAR_LODS_HILLS.slice(0, 2), here = { x: 0, y: 0 };
  afterEach(() => setCubeSize(0));

  it('builds the visible globe first, then wide to fine, then the hidden faces', () => {
    const faces = [false, false, false];
    const pick = (centres: (typeof here | null)[]) => nextGroundMesh(rings, centres, 0, 0, 0, [1, 0], faces);
    expect(pick([null, null])).toBe(3);
    faces[1] = true;
    expect(pick([null, null])).toBe(2);
    faces[0] = true;
    expect(pick([null, null])).toBe(1);
    expect(pick([null, here])).toBe(0);
    expect(pick([here, here])).toBe(4);
    faces[2] = true;
    expect(pick([here, here])).toBeNull();
  });

  it('keeps the widest fallback ahead of stale or missing fine rings on an endless map', () => {
    const pick = (x: number, first: number) => nextGroundMesh(rings, [here, here], first, x, 0, [], []);
    expect(pick(200, 0)).toBe(1);
    expect(pick(60, 0)).toBe(0);
    expect(pick(60, 1)).toBeNull();
    expect(pick(59, 0)).toBeNull();
  });

  it.each([CUBE_N, MOON_N])('prioritises the face under the camera and both sides of a seam at size %i', size => {
    setCubeSize(size);
    expect(visibleGroundFaces(size, [size, 0, -10])[0]).toBe(1);
    const seam = visibleGroundFaces(size, [size / 2 - 1, 0, -10]);
    expect(seam[0]).toBe(0);
    expect(seam).toContain(1);
    expect(seam).not.toContain(2);
  });

  it('holds a coarser ring across small altitude and speed fluctuations', () => {
    let state = { level: 0, fast: false };
    const step = (h: number, v: number) => (state = flightLod(h, v, FAR_LEVEL_FROM_HILLS, state.level, state.fast)).level;
    expect([59, 60, 59, 60, 54, 53].map(h => step(h, 0))).toEqual([0, 1, 1, 1, 1, 0]);
    expect([59, 61, 59, 55, 54].map(v => step(10, v))).toEqual([0, 2, 2, 2, 0]);
    expect(flightLod(3000, 90, [0], 0, false).level).toBe(0);
  });
});
