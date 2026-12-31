// @ts-ignore (node's fs, in the test run only: the app's tsconfig has no node types)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setCubeSize } from './cube';
import { PLANE_SIZES, bendOffset, castDown, easeTo, planeAxes, restHeight, shadowPieces } from './planeFit';

/** The model's own vertices, as planemodel.ts reads them (forward, right, up; 1 long). */
function modelPoints(): number[][] {
  const b = readFileSync('src/assets/paper_plane.glb'), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = 20 + jl + 8, a = j.accessors[j.meshes[0].primitives[0].attributes.POSITION], v = j.bufferViews[a.bufferView];
  const n = j.nodes[0], [x, y, z, w] = n.rotation, R = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]];
  const pts = Array.from({ length: a.count }, (_, i) => { const p = [0, 1, 2].map(k => b.readFloatLE(bin + (v.byteOffset ?? 0) + (i * 3 + k) * 4) * n.scale[k]); return R.map((r, k) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + n.translation[k]); });
  const lo = [0, 1, 2].map(k => Math.min(...pts.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...pts.map(p => p[k]))), len = hi[0] - lo[0];
  return pts.map(p => [-(p[0] - (lo[0] + hi[0]) / 2) / len, -p[2] / len, (p[1] - (lo[1] + hi[1]) / 2) / len]);
}
const STEP = 0.45, slope = (x: number) => Math.floor(x / 0.6) * STEP, tall = (x: number) => (x > 0.3 ? 6 * STEP : 0);

describe('the plane against the ground', () => {
  it('no vertex of the model is under the ground, whatever its size, bank and pitch, beside a cliff and on a slope', () => {
    const verts = modelPoints(); let low = Infinity;
    for (const size of PLANE_SIZES) for (const ground of [() => 0, slope, (x: number) => slope(-x), tall]) for (let head = 0; head < 6.28; head += 0.7) for (const roll of [-1.2, -0.5, 0, 0.5, 1.2]) for (const pitch of [-0.8, 0, 0.5]) {
      const a = planeAxes(Math.cos(head), Math.sin(head), roll, pitch), h = restHeight(a, size, 0, 0, ground, 0.06 * size / 2.4);
      for (const [f, r, u] of verts) {
        const p = [0, 1, 2].map(k => (a.f[k] * f + a.r[k] * r + a.u[k] * u) * size);
        low = Math.min(low, (h + p[2] - Math.min(ground(p[0] - size * 0.012), ground(p[0] + size * 0.012))) / size);   // (the kept corners are rounded: a step's edge may fall within a hundredth of a plane length of one)
      }
    }
    expect(low).toBeGreaterThan(-0.02);   // (in plane lengths)
  });
  it('the two ways to give the attitude agree', () => {
    const psi = 0.7, a = planeAxes(Math.cos(psi), -Math.sin(psi), 0, 0), b = planeAxes(0, 0, 0, 0, { f: [Math.cos(psi), Math.sin(psi), 0], u: [0, 0, 1] });
    for (const k of ['f', 'r', 'u'] as const) for (let i = 0; i < 3; i++) expect(b[k][i]).toBeCloseTo(a[k][i], 6);
  });
  it('eases', () => { expect(easeTo(0, 1, 0.1, 0.1, 1)).toBeCloseTo(1 - Math.exp(-1)); expect(easeTo(1, 0, 0.1, 0.1, 1)).toBeCloseTo(Math.exp(-0.1)); });
});
describe('its shadow', () => {
  const flat = planeAxes(1, 0, 0, 0);
  it('lies on the shelf below each part of it: on two shelves across a ledge, in one piece on level ground', () => {
    const over = (g: (x: number) => number) => { const hs = new Set<number>(); let n = 0; shadowPieces(flat, 2.4, 0, 0, 3, 0.12, 0.25, g, (c, h) => { n++; hs.add(h); const mx = c.reduce((s, p) => s + p[0], 0) / 4; expect(Math.abs(g(mx) - h)).toBeLessThan(1e-6); }); return { n, hs: [...hs].sort() }; };
    expect(over(() => 0)).toEqual({ n: 3, hs: [0] });
    expect(over(x => (x > 0.2 ? 0.45 : 0)).hs).toEqual([0, 0.45]);
  });
  it('is thrown further onto lower ground', () => { const hi = castDown(0, 0, 5, 0.12, 0.25, () => 2), lo = castDown(0, 0, 5, 0.12, 0.25, () => 0); expect(lo[0]).toBeGreaterThan(hi[0]); expect(lo[2]).toBe(0); });
});
describe('the plane on the ball', () => {
  it('is moved with the ground near a corner of the cube, and not at all on the flat chart or an endless map', () => {
    setCubeSize(3360); const R = 2 * 3360 / Math.PI, eye = [-1539, 2613.5, -9.3], at = [-1535.4, 2610.7, -6.4] as const;
    expect(bendOffset(...at, eye, R, 0)).toEqual([0, 0, 0]); expect(bendOffset(...at, eye, 0, 1)).toEqual([0, 0, 0]);
    expect(Math.hypot(...bendOffset(...at, eye, R, 1))).toBeGreaterThan(0.4);
    expect(Math.hypot(...bendOffset(3, 2, -6.4, [0, 0, -9.3], R, 1))).toBeLessThan(0.05);
    setCubeSize(0);
  });
});
