import { describe, expect, it, vi } from 'vitest';
import { setDbg } from '../domain/dbg';
import { WorldGL } from './worldgl';

// Record submissions without a browser. Leave the actual camera, uploads, model
// transforms, terrain selection and stencil state changes in WorldGL.
function renderer() {
  const ranks: number[] = [], modes: number[] = [], buffers: Float32Array[] = [];
  let rank = 0;
  const gl = new Proxy({
    GEQUAL: 518,
    stencilFunc(test: number, value: number) { expect(test).toBe(518); rank = value; },
    drawElements() { ranks.push(rank); },
    uniform1i(loc: string, value: number) { if (loc === 'uRigid') modes.push(value); },
    bufferData(_: number, data: unknown) { if (data instanceof Float32Array) buffers.push(data.slice()); },
    createBuffer: () => ({}), createTexture: () => ({}),
  }, { get: (obj, key) => Reflect.get(obj, key) ?? vi.fn() });
  const relativeVP = new Float32Array(16);
  const view: WorldGL = Object.assign(Object.create(WorldGL.prototype), {
    gl, loc: { uRigid: 'uRigid' }, cells: { dot: { u0: 0, u1: 1, v0: 0, v1: 1 } },
    eye: [0, 0, -10], sm: {}, smAt: 0, vp: new Float32Array(16), relativeVP, skyRadius: 360,
    drawK: 1, nearCap: 80, farOn: true, nearReach: 80, farMin: 0, cubeN: 3360, ringCount: 2,
    terrain: () => 0, farIbos: new Map(), farStage: new Float32Array(0),
    poses: [], model: { local: new Float32Array([0.5, 0, 0, 0, 0.3, 0, 0, -0.3, 0]), uv: new Float32Array(6), out: new Float32Array(27), n: 3 },
  });
  return { view, ranks, modes, buffers, relativeVP };
}

describe('flight rendering', () => {
  it('keeps the view perpendicular when switching from a side view to the nose', () => {
    const { view } = renderer();
    for (const k of [0.001, 0.25, 0.5, 0.75, 1]) {
      view.setCamera({ x: 0, y: 0, upX: 0, upY: -1, T: 20, W: 960, H: 600, tilt: 1,
        eye: [-3, 0, 5], lookH: 5, fpv: { x: 0, y: 0, eyeH: 5, pitch: 0, air: true, k } });
      const axes = [view.R, view.U, view['F']];
      for (const a of axes) for (const b of axes) {
        expect(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]).toBeCloseTo(a === b ? 1 : 0);
      }
    }
  });

  it('keeps the backdrop visible through a partial upload and honours the requested minimum ring', () => {
    const { view, ranks } = renderer();
    const upload = (i: number) => view.farLodUpload(i, { pos: new Float32Array(9), col: new Float32Array(9), idx: new Uint32Array([0, 1, 2]) });
    const frame = () => { ranks.length = 0; view.ground([], 16); return [...ranks]; };
    Array.from(upload(2));
    Array.from(upload(3));
    const wide = upload(1);
    expect(wide.next().done).toBe(false);
    expect(frame()).toEqual([252, 252]);
    expect(wide.next().done).toBe(true);
    expect(frame()).toEqual([253, 252, 252]);
    Array.from(upload(0));
    expect(frame()).toEqual([254, 253, 252, 252]);
    view.farMin = 1;
    expect(frame()).toEqual([253, 252, 252]);
    setDbg('coarse', true);
    try { expect(frame()).toEqual([252, 252]); } finally { setDbg('coarse', false); }
  });

  it('eases each ring from its parent, preserves progress on refresh and reverses without a snap', () => {
    const { view } = renderer();
    const upload = (index: number) => {
      const pos = new Float32Array(27);
      for (let i = 0; i < 9; i++) {
        pos[3 * i] = (i % 3 - 1) * 16;
        pos[3 * i + 1] = (Math.floor(i / 3) - 1) * 16;
      }
      Array.from(view.farLodUpload(index, { pos, col: new Float32Array(27), idx: new Uint32Array([0, 1, 2]) }));
    };
    upload(2); upload(1); upload(0);
    view['camDt'] = 0.04;
    const frame = () => { view.ground([], 16); return view['farMesh']![0].progress!; };
    expect(frame()).toBe(0);
    expect(view['farMesh']![1].progress).toBeGreaterThan(0);
    for (let i = 0; i < 14; i++) frame();
    const mid = frame();
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    upload(0);
    expect(view['farMesh']![0].progress).toBe(mid);
    view.farMin = 1;
    expect(frame()).toBeLessThan(mid);
    view.farMin = 0;
    expect(frame()).toBeCloseTo(mid);
    for (let i = 0; i < 11; i++) frame();
    expect(frame()).toBe(1);
    view.farMin = 1;
    for (let i = 0; i < 11; i++) frame();
    expect(frame()).toBe(0);
  });

  it('ties the near ground to the inner ring gradually when the ring arrives or leaves', () => {
    const { view } = renderer();
    view['farMesh'] = [{ progress: 0 }, { progress: 1 }] as never;
    view['camDt'] = 0.04; view.nearDetail = 0.5; view['nearLink'] = 0;
    const amounts: number[] = [];
    view['bindParent'] = (i: number, amount: number) => { if (i === 0) amounts.push(amount); };
    view['drawFar'] = () => {};
    const frames = (n: number) => { for (let i = 0; i < n; i++) view.ground([], 16); };
    frames(30);                          // the ring fades in, then the ground is tied to it
    view.farMin = 1; frames(15);         // and let go again
    const steps = amounts.map((a, i) => Math.abs(a - (i ? amounts[i - 1] : 1)));
    expect(Math.min(...amounts)).toBeCloseTo(0.5);
    expect(amounts[amounts.length - 1]).toBeGreaterThan(0.95);
    expect(Math.max(...steps)).toBeLessThan(0.06);
  });

  it('projects the same banked plane identically at different map positions and altitudes', () => {
    const { view, modes, buffers, relativeVP } = renderer();
    const frame = (x: number, y: number, h: number) => {
      view.setCamera({ x, y, upX: 0, upY: -1, T: 20, W: 960, H: 600, tilt: 1, eye: [x, y + 3, h + 2], lookH: h, lockTo: [x, y] });
      view.drawModel(x, y, h, 0, -1, 0, 0, 0.3, 0, 0, 0, { f: [0, 1, 0], u: [0.6, 0, 0.8] });
      view['flushModel']();
      expect(relativeVP[15]).toBe(0);
      return { vertices: buffers.pop(), projection: relativeVP.slice() };
    };
    const start = frame(0, 0, 15);
    expect(start.vertices?.[0]).toBe(0);
    expect(start.vertices?.[1]).toBeCloseTo(-3.15);
    expect(start.vertices?.[2]).toBeCloseTo(2);
    expect(frame(7560.25, -1470.5, 1200)).toEqual(start);
    expect(modes).toEqual([1, 0, 1, 0]);
  });

  it('stands far trees on the ground that is drawn there, and hands them over to the built ground without a step', () => {
    const { view } = renderer(), cols = 5, step = 100, heights = new Float32Array(cols * cols);
    for (let j = 0; j < cols; j++) for (let i = 0; i < cols; i++) heights[j * cols + i] = -(2 + i + 3 * j);   // (a slope, z down)
    const at = (x: number, y: number) => 2 + (x + 200) / step + 3 * (y + 200) / step;
    Object.assign(view, { farRing: [90, 260], nearBlend: 1, farMesh: [{ heights, progress: 1, grid: { cols, x0: -200, y0: -200, step } }] });
    expect(view.seenH(120, 30, 9, false)).toBeCloseTo(at(120, 30));
    expect(view.seenH(40, 10, 9, true)).toBe(9);                                // close by: the world's own height
    expect(view.seenH(80, 0, 9, true)).toBeCloseTo(at(80, 0), 3);              // at the edge of the built ground: the far ground's
    expect(view.seenH(80, 0, 9, true)).toBeCloseTo(view.seenH(80.01, 0, 9, false), 2);
    expect(view.seenH(5000, 0, 9, false)).toBe(9);                              // nothing drawn to stand on
    Object.assign(view, { nearBlend: -1 });
    expect(view.seenH(79, 0, 9, true)).toBe(9);                                 // the near ground is not being bent
  });
});
