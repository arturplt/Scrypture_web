import { describe, expect, it } from 'vitest';
import { InstanceBuffer, STRIDE } from './instances';
import { buildSideInstances, DEFAULT_SIDE, layerFocus, sideLayerViews, type SideFrame } from './sideScene';
import { SEQUENCES, WeatherController } from './weatherController';
import { testAtmosphere } from './testkit';
import { altToTiles, TILE_M } from '../screens/planeSky';

const frame = (over: Partial<SideFrame> = {}): SideFrame => ({ width: 1280, height: 720, horizon: 660, pxScale: 3, camPx: 0, focusX: 0, focusY: 0, ...over });
const SKY = { sun: { x: 0.5, up: 0.9 } as never, moon: { x: 0.2, up: -0.5 } as never, moonLit: 0.5, night: 0, sunWorld: [0.1, -0.3, 0.9] as [number, number, number] };

function cloudy(preset: 'overcast' | 'partly_cloudy' = 'partly_cloudy', f = frame()) {
  const a = testAtmosphere({ quality: 'high' });
  a.forceWeather(preset); a.setSky(SKY as never); a.sim.setLayerViews(sideLayerViews(f, DEFAULT_SIDE));
  for (let i = 0; i < 12; i++) a.update(5, i * 5000, 0);
  return a;
}

describe('instance buffer', () => {
  it('stores the 20 floats of an instance and refuses past its capacity', () => {
    const b = new InstanceBuffer(2);
    expect(b.push(1, 2, 1, 0.5, 3, 4, 5, 6, 7, 8, 1, 2, 1, 1, 1, 0.6, 0.1, 9, 1, 0)).toBe(true);
    expect(b.data[0]).toBe(1); expect(b.data[STRIDE - 1]).toBe(0); expect(b.data[11]).toBe(2);
    b.push(0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1, 1, 1, 0, 0, 0, 0);
    expect(b.push(0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1, 1, 1, 0, 0, 0, 0)).toBe(false);
    b.clear(); expect(b.count).toBe(0);
  });
});

describe('side-view scene', () => {
  it('puts every sprite on whole device pixels, inside the buffer, and never more than the quality budget', () => {
    const f = frame(), a = cloudy('overcast', f), buf = new InstanceBuffer(192);
    const p = buildSideInstances(a, f, DEFAULT_SIDE, buf, 0.5);
    expect(buf.count).toBeGreaterThan(0); expect(buf.count).toBeLessThanOrEqual(a.quality.spriteBudget);
    expect(p.pxScale).toBe(3);
    for (let i = 0; i < buf.count; i++) {
      const o = i * STRIDE; expect(Number.isInteger(buf.data[o])).toBe(true); expect(Number.isInteger(buf.data[o + 1])).toBe(true);
      expect(Math.abs(buf.data[o + 2])).toBe(1);   // (the art is never scaled: only mirrored)
      expect(buf.data[o + 3]).toBeGreaterThan(0); expect(buf.data[o + 3]).toBeLessThanOrEqual(1);
    }
  });
  it('a far layer follows the camera less than a near one', () => {
    const f = frame({ camPx: 4000 });
    const near = Math.abs(layerFocus(f, DEFAULT_SIDE, 5) - f.focusX), far = Math.abs(layerFocus(f, DEFAULT_SIDE, 0) - f.focusX);
    expect(near).toBeGreaterThan(far * 4); expect(far).toBeGreaterThan(0);
  });
  it('the layers\' world windows follow their own focus', () => {
    const v = sideLayerViews(frame({ camPx: 4000 }), DEFAULT_SIDE);
    expect(v.length).toBe(6); expect(v[5].x0).toBeGreaterThan(v[0].x0);
    for (const w of v) { expect(w.x1).toBeGreaterThan(w.x0); expect(w.y1).toBeGreaterThan(w.y0); }
  });
  it('a lower quality draws fewer sprites without moving the others', () => {
    const f = frame(), a = cloudy('overcast', f), big = new InstanceBuffer(192), small = new InstanceBuffer(192);
    buildSideInstances(a, f, DEFAULT_SIDE, big, 1);
    const at = (b: InstanceBuffer) => { const m = new Map<number, string>(); for (let i = 0; i < b.count; i++) m.set(b.rec[i], `${b.data[i * STRIDE]},${b.data[i * STRIDE + 1]}`); return m; };
    const hi = at(big); a.setQuality('low'); a.sim.seek(a.sim.t); buildSideInstances(a, f, DEFAULT_SIDE, small, 1);
    const lo = at(small); expect(lo.size).toBeLessThanOrEqual(24); expect(lo.size).toBeLessThanOrEqual(hi.size);
    for (const [r, pos] of lo) if (hi.has(r)) expect(hi.get(r)).toBe(pos);
  });
});

describe('weather sequences', () => {
  it('steps through a named sequence in order, then hands the sky back', () => {
    const c = new WeatherController(), seq = SEQUENCES['front'];
    c.runSequence('front', 0); expect(c.current).toBe(seq[0][0]);
    let t = 0; const seen: (string | null)[] = [c.current];
    for (let i = 0; i < 12000; i++) { t += 1; c.tick(t); if (c.current !== seen[seen.length - 1]) seen.push(c.current); }
    expect(seen.slice(0, seq.length)).toEqual(seq.map(s => s[0]));
    expect(c.state.sequence).toBeNull(); expect(c.current).toBeNull();
  });
  it('an unknown sequence changes nothing; the state survives a save', () => {
    const c = new WeatherController(); c.runSequence('nope', 0); expect(c.state.sequence).toBeNull();
    c.set('rain', 10, 300); const d = new WeatherController(); d.load(JSON.parse(JSON.stringify(c.state))); expect(d.current).toBe('rain');
  });
});

describe('Paperplane mapping', () => {
  it('altitude climbs into the world: low cumulus well under cirrus, always above the ground clouds minimum', () => {
    expect(altToTiles(1500)).toBeGreaterThan(70); expect(altToTiles(1500)).toBeLessThan(100);
    expect(altToTiles(9000)).toBeGreaterThan(200); expect(altToTiles(9000)).toBeLessThan(altToTiles(12000));
    expect(altToTiles(0)).toBeGreaterThan(55); expect(TILE_M).toBeGreaterThan(0);   // (above the tallest hills, some 45 tiles)
  });
});
