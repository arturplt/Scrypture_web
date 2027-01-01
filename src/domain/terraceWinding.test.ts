import { expect, it } from 'vitest';
import { World } from './worldgen';
import { farIndices, terraceChunkMesh } from './terrace';

// The renderer has the graphics card skip triangles by their winding (worldgl.ts): a wall wound the wrong way round would be a hole, or cost the time it is there to save.
it('every shelf and wall of a chunk is wound the same way, seen from the side it faces', () => {
  const w = new World(42, undefined, 'terraced'); let walls = 0, wrong = 0, shelves = 0;
  for (let cy = -12; cy < 12; cy += 3) for (let cx = -12; cx < 12; cx += 3) {
    const m = terraceChunkMesh(w.field!.grid(cx, cy).e, cx, cy), P = m.pos, N = m.nrm;
    for (let t = 0; t < m.idx.length; t += 3) {
      const [a, b, c] = [m.idx[t] * 3, m.idx[t + 1] * 3, m.idx[t + 2] * 3], u = [0, 1, 2].map(i => P[b + i] - P[a + i]), v = [0, 1, 2].map(i => P[c + i] - P[a + i]);
      const g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...g);
      if (l < 1e-5) continue;   // (a sliver has no side)
      if (Math.abs(N[a + 2]) < 0.02) walls++; else shelves++;
      if ((g[0] * N[a] + g[1] * N[a + 1] + g[2] * N[a + 2]) / l > 0.05) wrong++;
    }
  }
  expect(walls).toBeGreaterThan(1000); expect(shelves).toBeGreaterThan(1000);
  expect(wrong / (walls + shelves)).toBeLessThan(0.002);   // (a wall's normal is the blended slope of the ground, not its own: on a sharp corner the two can disagree)
});

// The far ground is drawn from above only, so that a coarse level over a valley is no ceiling to someone standing in it: every triangle must have its top on the side that is seen.
it('every triangle of a far level has its top on the side that is drawn', () => {
  const cols = 9, idx = farIndices(cols), x = (k: number) => k % cols, y = (k: number) => Math.floor(k / cols);
  for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]]; expect((x(b) - x(a)) * (y(c) - y(a)) - (y(b) - y(a)) * (x(c) - x(a))).toBeGreaterThan(0); }
});
