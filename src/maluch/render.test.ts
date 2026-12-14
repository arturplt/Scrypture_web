import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadArt } from './draw';
import { skyAt, tint } from './lighting';
import { Rally } from './rally';
import { paintBack, type View } from './scenery';
import { visibleRange } from './trackCache';
import { PX } from './tuning';

afterEach(() => vi.unstubAllGlobals());

describe('Maluchrite rendering', () => {
  it('keeps the road when a phone sees only the middle of a long straight', () => {
    const road = [[-8, 0], [8, 0], [40, 1]] as const;
    expect(visibleRange(road, 0, 2, -6, 6)).toEqual([0, 1]);
    expect(visibleRange(road, 0, 2, 16, 16)).toEqual([1, 2]);
    expect(visibleRange(road, 1, 2, -5, 0)).toEqual([1, 1]);
    expect(visibleRange(road, 0, 1, 10, 12)).toEqual([1, 1]);
    expect(visibleRange([[8, 0], [-8, 1], [-9, 0]], 0, 2, -6, 6)).toEqual([0, 1]);
  });

  it('loads pre-lit scenery and car lights without requesting normal maps or retaining a driver', () => {
    const urls: string[] = [];
    vi.stubGlobal('Image', class { set src(url: string) { urls.push(url); } });
    const art = loadArt(null, 'silver_steel', false, 'polonez', true);
    expect(urls.some(u => u.endsWith('atlas_lit.png'))).toBe(true);
    expect(urls.some(u => u.endsWith('lights_right.png'))).toBe(true);
    expect(urls.some(u => /albedo|normal/.test(u))).toBe(false);
    expect(art.atlas?.listeners.size).toBe(0);
    expect(art.maps).toBeUndefined();
    // A later full-quality view must still be able to upgrade the shared atlas.
    const full = loadArt(null, 'silver_steel', false, 'polonez');
    expect(full.atlas).toBe(art.atlas);
    expect(urls.some(u => u.endsWith('atlas_normal.png'))).toBe(true);
    expect(full.maps).toBeDefined();
  });

  it('culls distant buildings before lighting them and batches a level lawn into two fills', () => {
    const fillRect = vi.fn(), noop = () => {};
    const ctx = { fillRect, drawImage: noop, save: noop, restore: noop, translate: noop, scale: noop } as unknown as CanvasRenderingContext2D;
    const rally = new Rally();
    vi.spyOn(rally, 'ready', 'get').mockReturnValue(true);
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
