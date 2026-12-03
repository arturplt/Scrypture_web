import { describe, expect, it } from 'vitest';
import { wavePhase, windAt } from './environmentWind';

describe('the meadow wind', () => {
  it('stays inside its bounds, now and after weeks', () => {
    for (const base of [0, 1234.5, 3_600_000, 86_400 * 40]) for (let i = 0; i < 4000; i++) {
      const w = windAt(base + i * 0.37);
      expect(w.lean).toBeGreaterThanOrEqual(-1); expect(w.lean).toBeLessThanOrEqual(1);
      expect(w.gust).toBeGreaterThanOrEqual(0.35 - 1e-9); expect(w.gust).toBeLessThanOrEqual(1 + 1e-9);
      expect(w.turbulence).toBeGreaterThanOrEqual(0.3 - 1e-9); expect(w.turbulence).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
  it('is deterministic and smooth (no sudden jumps)', () => {
    expect(windAt(42.5)).toEqual(windAt(42.5));
    let worst = 0;
    for (let t = 0; t < 4000; t += 0.05) { const a = windAt(t), b = windAt(t + 0.05); worst = Math.max(worst, Math.abs(a.gust - b.gust), Math.abs(a.lean - b.lean), Math.abs(a.turbulence - b.turbulence)); }
    expect(worst).toBeLessThan(0.08);
  });
  it('mostly pushes to the right, with gusts that come and go, and sometimes swings the other way', () => {
    let right = 0, left = 0, lo = 9, hi = 0;
    const n = 60000;
    for (let i = 0; i < n; i++) { const w = windAt(i * 0.7); if (w.lean > 0.2) right++; if (w.lean < 0) left++; lo = Math.min(lo, w.gust); hi = Math.max(hi, w.gust); }
    expect(right / n).toBeGreaterThan(0.6);
    expect(left).toBeGreaterThan(0);
    expect(hi - lo).toBeGreaterThan(0.5);
  });
  it('gives the shader a small, steady wave angle', () => {
    for (const t of [0, 1.5, 9e6, -3, 123456.789]) { const a = wavePhase(t, 1.7); expect(a).toBeGreaterThanOrEqual(0); expect(a).toBeLessThan(2 * Math.PI); }
    expect(wavePhase(1, 2)).toBeCloseTo(2);
    expect(wavePhase(2 * Math.PI, 1)).toBeCloseTo(0, 5);
  });
});
