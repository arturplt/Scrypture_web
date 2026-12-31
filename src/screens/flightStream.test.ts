import { describe, it, expect } from 'vitest';
import { CHUNK } from '../domain/worldgen';
import { CourseTracker, aheadPoint, chunkCost, ringLead, KEEP_BEHIND } from './flightStream';

const east = (speed: number, turn = 0) => ({ speed, course: 0, turn });
describe('looking ahead', () => {
  it('goes straight on, and north is up the map', () => {
    expect(aheadPoint(10, 20, east(16), 2)).toEqual({ x: 42, y: 20 });
    const n = aheadPoint(0, 0, { speed: 10, course: Math.PI / 2, turn: 0 }, 1); expect(n.x).toBeCloseTo(0); expect(n.y).toBeCloseTo(-10);
  });
  it('follows the turn: the same place as flying it step by step', () => {
    const h = east(20, 0.8); let x = 0, y = 0, c = 0; const n = 20000, dt = 1.5 / n;
    for (let i = 0; i < n; i++) { x += Math.cos(c) * 20 * dt; y -= Math.sin(c) * 20 * dt; c += 0.8 * dt; }
    const p = aheadPoint(0, 0, h, 1.5); expect(p.x).toBeCloseTo(x, 2); expect(p.y).toBeCloseTo(y, 2);
  });
  it('a circling plane looks round its circle, not off along the tangent', () => { const p = aheadPoint(0, 0, east(12, 0.6), 4), r = 12 / 0.6; expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(2 * r + 1e-6); });
  it('measures the turn, and is not fooled by a cut edge turning the chart', () => {
    const t = new CourseTracker(); let c = 0;
    for (let i = 0; i < 120; i++) { t.step(Math.cos(c) * 16, Math.sin(c) * 16, 1 / 60); c += 0.5 / 60; }
    expect(t.now.turn).toBeCloseTo(0.5, 1);
    const was = t.now.turn; c += Math.PI / 2; t.step(Math.cos(c) * 16, Math.sin(c) * 16, 1 / 60); expect(t.now.turn).toBe(was); expect(t.now.course).toBeCloseTo(c);
  });
});
describe('what to fetch first', () => {
  it('nearest the point ahead first; what will be far behind is not fetched, a little behind is kept', () => {
    const at = { x: 0, y: 0 }, h = east(100);
    expect(chunkCost(1, 0, at, h, 100)).toBeLessThan(chunkCost(3, 0, at, h, 100));
    expect(chunkCost(-1 - Math.ceil(KEEP_BEHIND / CHUNK), 0, at, h, 100)).toBe(Infinity);
    expect(chunkCost(-2, 0, at, h, 100)).toBeLessThan(Infinity);
    expect(chunkCost(-6, 0, at, h, 1)).toBeLessThan(Infinity);
  });
  it('a ring leads the plane but the plane stays well inside it', () => {
    expect(ringLead(5, 5, east(0), 1, 60, 220)).toEqual({ x: 5, y: 5 });
    expect(ringLead(0, 0, east(12), 0.5, 60, 220).x).toBeCloseTo(36);
    expect(ringLead(0, 0, east(240), 1, 60, 220).x).toBeCloseTo(77);
  });
});
