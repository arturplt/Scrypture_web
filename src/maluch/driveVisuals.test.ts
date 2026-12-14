import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCarBatch } from './carGl';
import { DriveEffects } from './effects';
import { MaterialSheet, skyAt } from './lighting';
import materials from './materials.json';
import { displaySettings, FramePacing, lastReport, RunMonitor, saveDisplay } from './performance';
import { newCar } from './physics';
import { localLight, nearby, trace } from './surfaces';
import { PX } from './tuning';

afterEach(() => vi.unstubAllGlobals());

describe('road lighting', () => {
  it('stops at the first crest in either direction, regardless of segment order', () => {
    const hill = [[3, -1, 4, 1], [1, 1, 3, -1]] as const;
    expect(trace(hill, 0, 0, 5, 0)).toMatchObject({ x: 2, y: 0, slope: -1 });
    expect(trace(hill, 5, 0, -5, 0)).toMatchObject({ x: 3.5, y: 0, slope: 2 });
    expect(trace(hill, 0, 0, 1, 0)).toBeUndefined();
    expect(trace(hill, 0, 0, 3, -3)).toBeUndefined();
  });
  it('keeps light on the bridge and allows it through a hole to the floor below', () => {
    const edges = nearby({
      ground: [[0, 3], [9, 3]], apples: [], spikes: [], platforms: [[[0, 0], [2, 0]]],
      segments: [[0, 3, 9, 3], [0, 0, 2, 0], [4, 0, 6, 0], [20, -1, 21, 0]],
    }, 3);
    expect(edges).toHaveLength(3);
    expect(trace(edges, 1, -1, 0, 5)?.y).toBe(0);
    expect(trace(edges, 3, -1, 0, 2)).toBeUndefined();
    expect(trace(edges, 3, -1, 0, 5)?.y).toBe(3);
    expect(trace(edges, 1, 1, 0, 5)?.y).toBe(3);
  });
  it('follows the same loop phase as the car', () => {
    const level = { ground: [[0, 4], [10, 4]], segments: [[0, 4, 10, 4]], spikes: [], apples: [],
      loops: [{ x: 0, y: 0, cx: 2, cy: 0, r: 2, x1: 0, x2: 4,
        segs: [{ s: [0, 0, 4, 0], when: 0 }, { s: [0, 1, 4, 1], when: 1 }] }] } as const;
    expect(trace(nearby(level, 2, 6, [0]), 2, -1, 0, 4)?.y).toBe(0);
    expect(trace(nearby(level, 2, 6, [1]), 2, -1, 0, 4)?.y).toBe(1);
  });
  it('blends overlapping lamps and drops all influence outside their range', () => {
    const bulbs = [[-PX * 2, -PX], [PX * 2, -PX]] as const;
    const middle = localLight([...bulbs], 0, 0, 1);
    expect(middle.dx).toBeCloseTo(0);
    expect(middle.dy).toBeCloseTo(-PX);
    expect(Math.abs(localLight([...bulbs], 1, 0, 1).dx)).toBeLessThan(4);
    expect(localLight([...bulbs], PX * 10, 0, 1).k).toBe(0);
  });
  it.each([6, 18])('avoids a light reversal at %i:00', hour => {
    vi.stubGlobal('mlHour', hour);
    const [a, b] = [skyAt(-1), skyAt(1)];
    expect(Math.abs(a.light[0] - b.light[0])).toBeLessThan(0.01);
    expect(skyAt(0).light[1]).toBeCloseTo(1);
    expect(Math.abs(a.lamps - b.lamps)).toBeLessThan(0.01);
  });
  it('keeps cropped banners aligned and turn lights inside all twelve end views', () => {
    for (const frame of [materials.near.banner_start, materials.near.banner_meta])
      expect(frame.slice(2)).toEqual([306, 42, 7, 11]);
    expect(materials.lights).toHaveLength(6);
    materials.lights.forEach((side, car) => {
      for (const id of ['front', 'rear'] as const) {
        const [, , width, height] = materials.cars[car][id];
        for (const runs of side[id]) {
          expect(runs.length).toBeGreaterThan(0);
          expect(runs.length % 3).toBe(0);
          for (let i = 0; i < runs.length; i += 3) {
            const [x, y, size] = runs.slice(i, i + 3);
            expect(x >= 0 && y >= 0 && y < height && size > 0 && x + size <= width).toBe(true);
          }
        }
      }
    });
  });
});

describe('frame pacing and visual effects', () => {
  it('ignores interruptions, drops detail after sustained misses and recovers gradually', () => {
    const pace = new FramePacing();
    const frames = (n: number, ms: number) => { for (let i = 0; i < n; i++) pace.sample(ms); };
    frames(3, 1400); frames(5, 34); frames(100, 16);
    expect(pace.detail).toBe(2);
    frames(40, 34);
    expect(pace.detail).toBe(1);
    frames(40, 34);
    expect(pace.detail).toBe(0);
    frames(350, 16);
    expect(pace.detail).toBe(1);
    frames(350, 16);
    expect(pace.detail).toBe(2);
  });
  it('saves timing windows and the preferences locally, counting hitches separately', () => {
    const stored = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => stored.get(key), setItem: (k: string, v: string) => stored.set(k, v) });
    expect(displaySettings()).toMatchObject({ weather: 'clear', gpu: false, monitor: false });
    const settings = { ...displaySettings(), weather: 'rain' as const, monitor: true };
    saveDisplay(settings);
    expect(displaySettings()).toEqual(settings);
    const run = new RunMonitor();
    let messages = 0;
    for (let i = 0; i < 3500; i++) if (run.record(20, 1, 3, 2)) messages++;
    expect(messages).toBe(140);
    run.record(60, 1, 3, 1);
    run.save();
    expect(lastReport()).toMatchObject({ frames: 3501, p95: 20, over50: 1, simulationMs: 1, drawingMs: 3,
      first2s: { frames: 100 }, seconds5to20: { frames: 750 }, lastMinute: { frames: 2998, max: 60 } });
  });
  it('distinguishes rolling uphill from locked wheels and clears slip on restart', () => {
    const car = newCar(0, 0), effects = new DriveEffects();
    const scene = { car, ticks: 0, level: { ground: [[0, 0], [8, 0]] as const, apples: [], spikes: [] }, taken: [] };
    const wheel = car.wheels[0];
    car.touching[0] = true;
    wheel.vx = 3; wheel.vy = -4; wheel.w = 5 / car.spec.geo.wheelR;
    effects.step(scene, 'clear', 2);
    effects.step({ ...scene, ticks: 2 }, 'rain', 2);
    expect(effects.slip).toBeCloseTo(0);
    wheel.w = 0;
    effects.step({ ...scene, ticks: 4 }, 'rain', 2);
    expect(effects.slip).toBe(5);
    effects.step(scene, 'clear', 0);
    expect(effects.slip).toBe(0);
  });
  it('batches two distinct light slots, clears old lamps and stops drawing on context loss', () => {
    const draw = vi.fn(), loseContext = vi.fn();
    let lost = false, uniforms: number[] = [];
    const gl = new Proxy({
      createProgram: () => ({}), createTexture: () => ({}), createShader: () => ({}),
      getProgramParameter: () => true, getUniformLocation: () => ({}),
      getExtension: () => ({ loseContext }), getError: () => 0, NO_ERROR: 0,
      isContextLost: () => lost, drawArraysInstanced: draw, TRIANGLE_STRIP: 5,
      uniform4fv: (_: unknown, data: Float32Array) => { uniforms = [...data]; },
    }, { get: (o, k) => Reflect.get(o, k) ?? (() => {}) });
    const canvas = { getContext: () => gl };
    vi.stubGlobal('document', { createElement: () => canvas });
    const image = { naturalWidth: 408, naturalHeight: 180 } as HTMLImageElement;
    const batch = createCarBatch(new MaterialSheet(image, materials.cars[0]))!;
    const s = skyAt(0);
    expect(batch.queue('right', { ...s, bulb: { x: 84, y: 20, k: 1 } })).toBe(0);
    expect(batch.queue('front', s)).toBe(1);
    expect(batch.flush()).toBe(canvas);
    expect(draw).toHaveBeenCalledWith(5, 0, 4, 2);
    expect(uniforms.slice(20, 23)).toEqual([84, 20, 1]);
    expect(uniforms.slice(24, 28)).toEqual(materials.cars[0].front);
    batch.queue('rear', s); batch.flush();
    expect(uniforms.slice(20, 23)).toEqual([0, 0, 0]);
    lost = true;
    expect(batch.queue('right', s)).toBeUndefined();
    expect(batch.flush()).toBeNull();
    expect(draw).toHaveBeenCalledTimes(2);
    batch.dispose();
    expect(loseContext).toHaveBeenCalledOnce();
  });
  it('falls back to the 2D path when WebGL 2 is unavailable', () => {
    const getContext = vi.fn(() => null);
    vi.stubGlobal('document', { createElement: () => ({ getContext }) });
    const image = { naturalWidth: 408, naturalHeight: 180 } as HTMLImageElement;
    expect(createCarBatch(new MaterialSheet(image, materials.cars[0]))).toBeNull();
    expect(getContext).toHaveBeenCalledWith('webgl2', expect.any(Object));
  });
});
