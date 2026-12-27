import { afterEach, expect, it, vi } from 'vitest';
import { AtlasManager, type AtlasSprite } from './atlasManager';
import { DAY } from './penLight';

afterEach(() => vi.unstubAllGlobals());

function setup(budget?: number) {
  const batches: number[][] = [];
  const gl = new Proxy({
    drawingBufferWidth: 256, drawingBufferHeight: 240, NO_ERROR: 0,
    createProgram: () => ({}), createShader: () => ({}), createTexture: () => ({}),
    getProgramParameter: () => true, getError: () => 0, isContextLost: () => false,
    bufferSubData: (_target: number, _offset: number, data: Float32Array, start: number, length: number) =>
      batches.push(Array.from(data.subarray(start, start + length))),
    drawArraysInstanced: vi.fn(), deleteTexture: vi.fn(),
  }, { get: (target, key) => Reflect.get(target, key) ?? (() => undefined) });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => gl }) });
  const g = { drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
  const manager = new AtlasManager(budget);
  return { manager, batches, gl, paint: (sprites: AtlasSprite[]) => manager.paint(g, sprites, 256, 240, DAY) };
}

const page = () => ({ naturalWidth: 1024, naturalHeight: 1024 }) as HTMLImageElement;
const sprite = (): AtlasSprite => ({
  page: page(), normal: page(), x: 2, y: 3, w: 32, h: 32,
  u: 12, v: 13, sw: 16, sh: 16, flip: false,
});

it('reuses pages and splits only at the instance buffer limit', () => {
  const { paint, gl, manager } = setup();
  const s = sprite();
  expect(paint(Array(1000).fill(s))).toBe(true);
  paint(Array(4097).fill(s));
  expect(gl.drawArraysInstanced.mock.calls.map(call => call[3])).toEqual([1000, 2048, 2048, 1]);
  expect(manager.stats).toMatchObject({ draws: 4, instances: 5097, uploads: 2, bytes: 8388608 });
  manager.destroy();
  expect(gl.deleteTexture).toHaveBeenCalledTimes(2);
  expect(manager.stats.bytes).toBe(0);
});

it('preserves depth order, mirrored UVs and lighting across shelf switches', () => {
  const { paint, batches } = setup(64 * 1048576);
  const a = sprite(), b = sprite();
  paint([a, b, { ...a, flip: true }, sprite(), sprite(), { ...sprite(), normal: null }]);
  expect(batches.map(batch => batch.filter((_, i) => i % 10 === 8))).toEqual([[0, 1, 0, 2, 3], [0]]);
  expect(batches[0].slice(20, 30)).toEqual([2, 3, 32, 32, 28, 13, -16, 16, 0, -1]);
  expect(batches[1][9]).toBe(0);
});

it('pins the working set, evicts cold textures and declines oversized rows before upload', () => {
  const { manager, paint } = setup(16 * 1048576);
  const a = sprite(), b = sprite(), c = sprite();
  paint([a, b]);
  paint([c, a]);
  expect(manager.stats).toMatchObject({ uploads: 6, evictions: 2, bytes: 16 * 1048576 });
  expect(paint([a, b, c])).toBe(false);
  paint([a, c]);
  expect(manager.stats).toMatchObject({ uploads: 6, draws: 3 });
});
