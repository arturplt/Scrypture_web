import { describe, expect, it } from 'vitest';
import { CONSTELLATIONS, horizontal, siderealHours, skyAt } from './constellations';

describe('constellations', () => {
  it('has valid line indices and real coordinates', () => {
    for (const c of CONSTELLATIONS) {
      for (const [a, b] of c.lines) expect(c.stars[a] && c.stars[b]).toBeTruthy();
      for (const st of c.stars) {
        expect(st.ra).toBeGreaterThanOrEqual(0);
        expect(st.ra).toBeLessThan(24);
        expect(Math.abs(st.dec)).toBeLessThanOrEqual(90);
      }
    }
  });
  it('sidereal time matches a known instant (J2000 noon at Greenwich: 18.697 h)', () => {
    expect(siderealHours(new Date('2000-01-01T12:00:00Z'), 0)).toBeCloseTo(18.697, 2);
  });
  it('Polaris stays near the altitude of the latitude and circumpolar stars never set', () => {
    const polaris = CONSTELLATIONS[1].stars[0];
    for (let h = 0; h < 24; h += 3) {
      const { alt } = horizontal(polaris, h, 51.5);
      expect(alt * 180 / Math.PI).toBeGreaterThan(50);
      expect(alt * 180 / Math.PI).toBeLessThan(53);
    }
  });
  it('Orion is up on a winter night and gone on a summer one; the sky turns', () => {
    const names = (d: string) => skyAt(new Date(d)).stars.map((s) => s.name);
    expect(names('2026-01-15T21:00:00Z')).toContain('Betelgeuse');
    expect(names('2026-07-15T21:00:00Z')).not.toContain('Betelgeuse');
    expect(names('2026-07-15T21:00:00Z')).toContain('Vega');
    expect(skyAt(new Date('2026-01-15T21:00:00Z')).stars[0]).not.toEqual(skyAt(new Date('2026-01-15T23:00:00Z')).stars[0]);
  });
});
