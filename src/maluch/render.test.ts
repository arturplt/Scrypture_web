import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadArt } from './draw';
import { beginLighting, buildLit, lightingStats, MaterialSheet, shade, skyAt, tint, type Shade } from './lighting';
import { Rally } from './rally';
import { paintBack, type View } from './scenery';
import { visibleRange } from './trackCache';
import { PX } from './tuning';

afterEach(() => {
  beginLighting(false);
  vi.unstubAllGlobals();
});

describe('Maluchrite rendering', () => {
  it('keeps the road when a phone sees only the middle of a long straight', () => {
    const road = [[-8, 0], [8, 0], [40, 1]] as const;
    expect(visibleRange(road, 0, 2, -6, 6)).toEqual([0, 1]);
    expect(visibleRange(road, 0, 2, 16, 16)).toEqual([1, 2]);
    expect(visibleRange(road, 1, 2, -5, 0)).toEqual([1, 1]);
    expect(visibleRange(road, 0, 1, 10, 12)).toEqual([1, 1]);
    expect(visibleRange([[8, 0], [-8, 1], [-9, 0]], 0, 2, -6, 6)).toEqual([0, 1]);
  });

  it('loads car and near materials on phones without the large scenery maps or a retained driver', () => {
    const urls: string[] = [];
    vi.stubGlobal('Image', class { set src(url: string) { urls.push(url); } });
    const art = loadArt(null, 'silver_steel', false, 'polonez', true);
    expect(urls.some(u => u.endsWith('atlas_lit.png'))).toBe(true);
    expect(urls.some(u => u.endsWith('lights_right.png'))).toBe(true);
    expect(urls.some(u => u.endsWith('cars/5/materials.png'))).toBe(true);
    expect(urls.some(u => u.endsWith('materials_near.png'))).toBe(true);
    expect(urls.some(u => /atlas_albedo|atlas_normal|materials_far/.test(u))).toBe(false);
    expect(art.atlas?.listeners.size).toBe(0);
    const fiat = loadArt(null, 'silver_steel', false, 'maluch', true);
    expect(urls.some(u => u.endsWith('maluch/materials.png'))).toBe(true);
    expect(fiat.maps.shaded('right', skyAt(0))).toBeNull(); // still loading
    // A later full-quality view must still be able to upgrade the shared atlas.
    const full = loadArt(null, 'silver_steel', false, 'polonez');
    expect(full.atlas).toBe(art.atlas);
    expect(urls.some(u => u.endsWith('materials_far.png'))).toBe(true);
    expect(urls.filter(u => u.endsWith('materials_near.png'))).toHaveLength(1);
    expect(full.maps).toBeDefined();
  });

  it('culls distant buildings before lighting them and batches a level lawn into two fills', () => {
    const fillRect = vi.fn(), noop = () => {};
    const ctx = { fillRect, drawImage: noop, save: noop, restore: noop, translate: noop, scale: noop } as unknown as CanvasRenderingContext2D;
    const rally = new Rally();
    vi.spyOn(rally, 'ready', 'get').mockReturnValue(true);
    vi.spyOn(rally, 'glow').mockReturnValue(null);
    const shade = vi.spyOn(rally, 'shaded').mockReturnValue({} as HTMLCanvasElement);
    const view: View = { ctx, w: 500, h: 450, ox: 250 - 40 * PX, oy: 300, cam: { x: 40, y: 0 },
      level: { ground: [[-8, 0], [300, 0]], apples: [], spikes: [], flower: [280, 0] },
      sky: skyAt(0), ticks: 0, rally, taken: [] };
    paintBack(view, []);
    expect(fillRect).toHaveBeenCalledTimes(2);   // castle at 40 m
    const ids = shade.mock.calls.map(([id]) => id);
    expect(ids).toContain('castle');
    expect(ids).not.toContain('gate_start');
    expect(ids).not.toContain('gate_finish');
    fillRect.mockClear();
    paintBack({ ...view, ox: 250 - 60 * PX }, []);
    expect(fillRect).not.toHaveBeenCalled();
  });

  it('reuses the same tint surface through dusk and skips unchanged colours', () => {
    const ctx = { drawImage: vi.fn(), fillRect: vi.fn() };
    vi.stubGlobal('HTMLImageElement', class {});
    const createElement = vi.fn(() => ({ getContext: () => ctx }));
    vi.stubGlobal('document', { createElement });
    const sprite = { width: 1024, height: 94 } as HTMLCanvasElement;
    const first = tint(sprite, [0.8, 0.8, 1]);
    expect(tint(sprite, [0.4, 0.4, 0.6])).toBe(first);
    tint(sprite, [0.4, 0.4, 0.6]);
    expect(createElement).toHaveBeenCalledTimes(1);
    expect(ctx.fillRect).toHaveBeenCalledTimes(2);
  });
});

describe('sprite lighting', () => {
  const right: Shade = { light: [1, 0, 0.55], key: [1, 1, 1], ambient: [0.2, 0.2, 0.2] };
  const left: Shade = { ...right, light: [-1, 0, 0.55] };
  // Three texels. Change just the middle height or normal, leaving colour,
  // depth and roughness identical so neither map can silently be ignored.
  function surface(height = 128, nx = 128) {
    const rgba = (r: number, g: number, b: number) => [r, g, b, 255];
    const a = rgba(150, 150, 150), n = rgba(128, 128, 255), t = rgba(128, 128, 255);
    const data = new Uint8ClampedArray([...a, ...a, ...a, ...n, ...rgba(nx, 128, 255), ...n, ...t, ...rgba(height, 128, 255), ...t]);
    return buildLit({ width: 3, height: 3, data } as ImageData);
  }
  function capture() {
    const putImageData = vi.fn(), ctx = {
      createImageData: () => ({ data: new Uint8ClampedArray(12) }), putImageData,
    };
    const createElement = vi.fn(() => ({ getContext: () => ctx }));
    vi.stubGlobal('document', { createElement });
    const pixels = () => [...putImageData.mock.lastCall![0].data] as number[];
    return { pixels, createElement, putImageData };
  }
  it('moves highlights with the normal and casts a directional shadow from height alone', () => {
    const { pixels } = capture();
    const tilted = surface(128, 255), raised = surface(240);
    shade(tilted, right);
    const facing = pixels()[4];
    shade(tilted, left);
    expect(pixels()[4]).toBeLessThan(facing);
    shade(raised, right);
    expect(pixels()[0]).toBeLessThan(pixels()[8]);
    shade(raised, left);
    expect(pixels()[0]).toBeGreaterThan(pixels()[8]);
  });
  it('lights a passing car independently of the sky and bounds cache allocations', () => {
    const { pixels, putImageData, createElement } = capture();
    const map = surface();
    const before = { ...lightingStats };
    const original = shade(map, left);
    const base = pixels();
    shade(map, left);
    expect(putImageData).toHaveBeenCalledOnce();
    for (let x = -240; x <= 0; x += 12) shade(map, { ...left, bulb: { x, y: -48, k: 1 } });
    expect(pixels()[0]).toBeGreaterThan(base[0]);
    expect(pixels()[0]).toBeGreaterThan(pixels()[2]);
    expect(lightingStats.bases - before.bases).toBe(1);
    expect(lightingStats.reflections - before.reflections).toBe(21);
    expect(createElement).toHaveBeenCalledTimes(2);
    const player = shade(map, { ...left, bulb: { x: 0, y: -48, k: 1 } });
    const ghost = shade(map, { ...left, ghost: true, bulb: { x: 64, y: -48, k: 0.6 } });
    expect(ghost).not.toBe(player);
    expect(shade(map, left)).toBe(original);
    expect(createElement).toHaveBeenCalledTimes(3);
    expect(putImageData).toHaveBeenCalledTimes(23);
  });
  it('defers scenery work when the frame budget is used but still relights the car', () => {
    const { putImageData } = capture();
    const road = surface();
    let elapsed = 0;
    vi.stubGlobal('performance', { now: () => elapsed += 3 });
    beginLighting(true);
    const first = shade(road, right, true);
    expect(shade(road, left, true)).toBe(first);
    shade(surface(), left);
    expect(putImageData).toHaveBeenCalledTimes(2);
    beginLighting(true);
    expect(shade(road, left, true)).not.toBe(first);
  });
  it('allows a deferred oversized sprite on a fresh frame and bypasses limits for the editor', () => {
    capture();
    const large = buildLit({ data: new Uint8ClampedArray(256 * 120 * 12), width: 256, height: 360 } as ImageData);
    beginLighting(false);
    const old = shade(large, right, true);
    for (let i = 0; i < 5; i++) {
      beginLighting(true, 0);
      expect(shade(large, left, true)).toBe(old);
    }
    beginLighting(true, 0);
    expect(shade(large, left, true)).not.toBe(old);
    beginLighting(false);
    expect(shade(large, right, true)).toBe(old);
  });
  it('staggers cold scenery reads and reads only the selected material rectangle once', () => {
    const pixels = (_x: number, _y: number, width: number, height: number) =>
      ({ width, height, data: new Uint8ClampedArray(width * height * 4) });
    const ctx = {
      drawImage: vi.fn(), getImageData: vi.fn(pixels), putImageData: vi.fn(),
      createImageData: (w: number, h: number) => pixels(0, 0, w, h),
    };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) });
    const image = { complete: true, naturalWidth: 640, naturalHeight: 2052 } as HTMLImageElement;
    const sheet = new MaterialSheet(image, { road: [213, 501, 128, 48] });
    beginLighting(true);
    expect(sheet.shaded('road', right, true)).toBeNull();
    beginLighting(true);
    expect(sheet.shaded('road', right, true)).toBeNull();
    expect(ctx.getImageData).not.toHaveBeenCalled();
    beginLighting(true);
    expect(sheet.shaded('road', right, true)).toBeTruthy();
    expect(ctx.drawImage.mock.calls.map(args => args[2])).toEqual([501, 1185, 1869]);
    expect(ctx.getImageData).toHaveBeenCalledWith(0, 0, 128, 144);
    sheet.shaded('road', left, true);
    expect(ctx.getImageData).toHaveBeenCalledOnce();
  });
});
