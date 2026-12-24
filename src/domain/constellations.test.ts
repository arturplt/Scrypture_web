import { describe, expect, it } from 'vitest';
import { CONSTELLATIONS, figureAt, horizontal, siderealHours, skyAt, skyView } from './constellations';

describe('the figure under a point', () => {
  const star = (x: number, y: number, figure?: string) => ({ x, y, mag: 1, name: '', figure });
  const a = star(0, 0, 'A'), b = star(100, 0, 'A'), c = star(50, 30, 'B'), lone = star(50, 60), sky = { stars: [a, b, c, lone], lines: [[a, b]] as [typeof a, typeof b][] };
  it('is the nearest, by line or star, within reach', () => {
    expect(figureAt(sky, 50, 8, 24)).toBe('A');
    expect(figureAt(sky, 50, 20, 24)).toBe('B');
    expect(figureAt(sky, 50, 8, 5)).toBeUndefined();
    expect(figureAt(sky, 50, 60, 10)).toBeUndefined();
  });
  it('is nothing where no stars show', () => expect(figureAt(sky, 50, 8, 24, (y) => y > 10)).toBe('B'));
});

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
    const view = skyView(364, 400, 480), names = (d: string) => skyAt(new Date(d), view).stars.filter((s) => s.y < 480 && s.x > 0 && s.x < 364).map((s) => s.name);
    expect(names('2026-01-15T21:00:00Z')).toContain('Betelgeuse');
    expect(names('2026-07-15T21:00:00Z')).not.toContain('Betelgeuse');
    expect(names('2026-07-15T21:00:00Z')).toContain('Vega');
    expect(skyAt(new Date('2026-01-15T21:00:00Z'), view).stars[0]).not.toEqual(skyAt(new Date('2026-01-15T23:00:00Z'), view).stars[0]);
  });
  it('figures keep their true shapes in any picture, wherever they stand', () => {
    const rad = Math.PI / 180, apart = (a: { ra: number; dec: number }, b: { ra: number; dec: number }) =>
      Math.acos(Math.sin(a.dec * rad) * Math.sin(b.dec * rad) + Math.cos(a.dec * rad) * Math.cos(b.dec * rad) * Math.cos((a.ra - b.ra) * 15 * rad));
    const dipper = CONSTELLATIONS[0].stars.slice(0, 4);   // (the bowl)
    for (const [w, span] of [[364, 400], [390, 640], [1400, 380]]) for (const pan of [0, 300, -500]) for (const hour of ['03', '12', '21']) {
      const { stars } = skyAt(new Date('2026-04-15T' + hour + ':00:00Z'), skyView(w, span, span, pan));
      const at = dipper.map((d) => stars.find((s) => s.name === d.name));
      if (at.some((s) => !s)) continue;
      const scale = [[0, 1], [1, 2], [2, 3], [3, 0]].map(([i, j]) => Math.hypot(at[i]!.x - at[j]!.x, at[i]!.y - at[j]!.y) / apart(dipper[i], dipper[j]));
      expect(Math.max(...scale) / Math.min(...scale)).toBeLessThan(1.3);
    }
  });
});
