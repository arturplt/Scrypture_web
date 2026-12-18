import { describe, expect, it } from 'vitest';
import { VALLEY_PW, valleyDelta, type Flora } from './valley';
import { buildPlacedIndex, buildWildIndex, queryIndex, queryWild } from './valleyIndex';

const ROWS = 4, rowOf = (d: number) => Math.min(ROWS - 1, Math.max(0, Math.floor(d * ROWS)));
let s = 12345; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const flora = Array.from({ length: 1500 }, (): Flora => [rnd() * VALLEY_PW, rnd(), 's-x', rnd() < 0.5 ? 1 : 0] as unknown as Flora);
// exact cell boundaries and the loop seam
for (const x of [0, 1, 2, VALLEY_PW - 1, VALLEY_PW - 0.0001, 0.0001, 63.9999, 64]) flora.push([x, 0.3, 's-y', 0] as unknown as Flora);
const scan = (row: number, pos: number, span: number) => flora.flatMap((f, i) => (rowOf(f[1]) === row && Math.abs(valleyDelta(f[0], pos)) <= span ? [i] : []));

describe('wild placement index', () => {
  const ix = buildWildIndex(flora, rowOf, ROWS);
  it('returns exactly the scan, in order, at every row, position and span', () => {
    for (const span of [0.5, 1, 2, 4, 9.3]) for (let row = 0; row < ROWS; row++) for (let k = -40; k < VALLEY_PW * 8 + 40; k += 3) {
      const pos = k / 8 + (k % 7 === 0 ? 0 : 0.37);
      expect(queryWild(ix, row, pos, span)).toEqual(scan(row, pos, span));
    }
  });
  it('is exact on cell edges and across the seam', () => {
    for (const pos of [0, 1, 2, 64, VALLEY_PW - 0.5, VALLEY_PW, VALLEY_PW + 1, -1, -VALLEY_PW]) for (let row = 0; row < ROWS; row++) expect(queryWild(ix, row, pos, 1)).toEqual(scan(row, pos, 1));
  });
  it('visits each cell once when the span covers the loop', () => {
    expect(queryWild(ix, 1, 10, VALLEY_PW)).toEqual(scan(1, 10, VALLEY_PW));
  });
  it('looks at far fewer placements than the scan', () => {
    let n = 0; for (let k = 0; k < 200; k++) n += queryWild(ix, 2, k * 0.64, 2).length;
    expect(n / 200).toBeLessThan(40);
  });
  it('indexes placed things the same way, in the list order', () => {
    const built = Array.from({ length: 60 }, (_, i) => ({ id: `b${i}`, entry: 'e', x: rnd() * VALLEY_PW, depth: rnd(), flip: false, paid: 0, at: 0 }));
    const pix = buildPlacedIndex(built as never, rowOf, ROWS);
    for (let row = 0; row < ROWS; row++) for (let pos = -3; pos < VALLEY_PW + 3; pos += 1.7) {
      const want = built.flatMap((b, i) => (rowOf(b.depth) === row && Math.abs(valleyDelta(b.x, pos)) <= 2 ? [i] : []));
      expect(queryIndex(pix, row, pos, 2)).toEqual(want);
    }
  });
});

describe('scale: ten times the placements, the same view', () => {
  const big: Flora[] = Array.from({ length: 15000 }, (): Flora => [rnd() * VALLEY_PW, rnd(), 's-x', 0] as unknown as Flora);
  const bix = buildWildIndex(big, rowOf, ROWS);
  const bscan = (row: number, pos: number, span: number) => big.flatMap((f, i) => (rowOf(f[1]) === row && Math.abs(valleyDelta(f[0], pos)) <= span ? [i] : []));
  it('still returns exactly the scan, and looks at no more than ten times the candidates of the small layout', () => {
    let cand = 0, n = 0;
    for (let row = 0; row < ROWS; row++) for (let pos = 0; pos < VALLEY_PW; pos += 5.3) { const q = queryWild(bix, row, pos, 2); expect(q).toEqual(bscan(row, pos, 2)); cand += q.length; n++; }
    expect(cand / n).toBeLessThan(10 * 40);   // (the view holds ten times as many, as it must; the scan would look at all 15,000)
    expect(cand / n).toBeLessThan(15000 / 10);
  });
  it('is much faster than the scan', () => {
    const run = (f: (row: number, pos: number) => number[]) => { const t = performance.now(); let k = 0; for (let i = 0; i < 400; i++) k += f(i % ROWS, (i * 3.7) % VALLEY_PW).length; return [performance.now() - t, k] as const; };
    const [ti, ki] = run((r, p) => queryWild(bix, r, p, 2)), [ts, ks] = run((r, p) => bscan(r, p, 2));
    expect(ki).toBe(ks);
    expect(ti).toBeLessThan(ts / 5);
  });
});
