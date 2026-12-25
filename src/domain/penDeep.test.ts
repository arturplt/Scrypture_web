import { describe, expect, it } from 'vitest';
import { CAVE_ROWS, cavern, CELL, CENTRE, CHUNKS, CURVE, deepest, deepStops, depthText, fault, fold, kmAt, layerAt, LAYERS, LOOP, noise, rockFrom, rockTo, shaftAt, SOIL_END, ways } from './penDeep';

describe('the layers of the earth', () => {
  it('are sixteen, one under the other, down to the middle', () => {
    expect(LAYERS).toHaveLength(16);
    expect(LAYERS[3].bottom).toBe(SOIL_END);
    expect(LAYERS[10].bottom).toBe(CURVE);
    expect(LAYERS[15].bottom).toBe(CENTRE);
    LAYERS.forEach((l, i) => { if (i) expect(l.top).toBe(LAYERS[i - 1].bottom); });
    expect([layerAt(-5), layerAt(0), layerAt(767), layerAt(768), layerAt(99999)]).toEqual([0, 0, 3, 4, 15]);
  });
  it('get deeper all the way, to 6,371 km', () => {
    for (let y = 1; y <= CENTRE; y++) expect(kmAt(y)).toBeGreaterThan(kmAt(y - 1));
    expect(depthText(CENTRE)).toBe('6371 km');
    expect(depthText(0)).toBe('0.0 m');
  });
  it('have a stop each, and the last puts the middle of the planet in the middle of the picture', () => {
    for (const H of [180, 400, 800, 1100]) {
      const rest = Math.round(H * .63) + 70, stops = deepStops(H, rest, Math.min(610, Math.round(H * .42) + 70));
      stops.forEach((s, i) => { if (i) expect(s).toBeGreaterThan(stops[i - 1]); });
      expect(stops[stops.length - 1]).toBe(deepest(H, rest));
      expect(rest - deepest(H, rest) + CENTRE).toBe(Math.round(H / 2));
      expect(stops.length).toBeGreaterThanOrEqual(12);
    }
  });
});

describe('the rock and its caves', () => {
  it('close round the valley without a seam', () => {
    for (let y = 800; y < 3800; y += 97) {
      expect(fold(0, y)).toBeCloseTo(fold(LOOP, y), 6);
      expect(noise(LOOP - .001, y, 64, 44, 3)).toBeCloseTo(noise(0, y, 64, 44, 3), 2);
    }
    expect([rockFrom(LOOP), rockTo(LOOP)]).toEqual([rockFrom(0), rockTo(0)]);
    for (let j = 0; j < CAVE_ROWS; j++) {
      expect(cavern(-1, j)).toEqual(cavern(CHUNKS - 1, j));
      expect(ways(CHUNKS, j)).toEqual(ways(0, j));
    }
  });
  it('are the same each time, and every kind is there', () => {
    const seen = new Set<string>();
    let faults = 0;
    for (let i = 0; i < CHUNKS; i++) {
      if (fault(i)) faults++;
      for (let j = 0; j < CAVE_ROWS; j++) {
        const c = cavern(i, j);
        expect(c).toEqual(cavern(i, j));
        if (!c) continue;
        seen.add(c.filling);
        // (in its own cell's reach, clear of the mantle)
        expect(c.x - c.rx).toBeGreaterThan(-32);
        expect(SOIL_END + j * CELL + c.y + c.ry).toBeLessThanOrEqual(CURVE - 48);
      }
    }
    expect([...seen].sort()).toEqual(['dry', 'flooded', 'lava', 'pool']);
    expect(faults).toBeGreaterThan(20);
  });
  it('are reached from the soil wherever it has a shaft down', () => {
    let shafts = 0;
    for (let i = 0; i < CHUNKS; i++) {
      const x = shaftAt(i);
      if (x === null) continue;
      shafts++;
      expect(ways(i, 0).some((w) => w.points[0].x === x && w.points[0].y < 0)).toBe(true);
    }
    expect(shafts).toBeGreaterThan(30);
  });
});
