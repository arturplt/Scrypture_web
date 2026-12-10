import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPenFlybys } from './penFlybys';

/** a canvas that only remembers what was drawn on it, and pictures that are always loaded */
function fake() {
  const draws: { dx: number; dy: number; size: number }[] = [];
  let tx = 0, ty = 0, flip = 1;   // (a mirrored bird is drawn after a translate and a scale(-1, 1): its left edge is tx - size)
  const lens: string[] = [];
  const g = { arc() {}, beginPath() {}, clip() {}, stroke() {}, fillText(t: string) { lens.push(t); }, measureText: () => ({ width: 10 }), clearRect() {}, fillRect() {}, save() {}, restore() { tx = 0; ty = 0; flip = 1; }, translate(x: number, y: number) { tx = x; ty = y; }, scale(x: number) { flip = x; }, imageSmoothingEnabled: false, fillStyle: '', drawImage(_i: unknown, _sx: number, _sy: number, _sw: number, _sh: number, dx: number, dy: number, size: number) { draws.push({ dx: flip < 0 ? tx - dx - size : tx + dx, dy: ty + dy, size }); } };
  const canvas = { width: 0, height: 0, getContext: () => g } as unknown as HTMLCanvasElement;
  return { canvas, draws, lens };
}

describe('flybys over the pen', () => {
  beforeEach(() => { vi.stubGlobal('Image', class { complete = true; naturalWidth = 160; set src(_: string) {} }); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('stay away while off or reduced, then come, and can be tapped where they are drawn', () => {
    const { canvas, draws, lens } = fake();
    const f = createPenFlybys(canvas, () => ({}), true, () => 0.3);
    f.resize(400, 300, 1);
    for (let i = 0; i < 40; i++) f.update(1, false, false);
    expect(draws).toHaveLength(0);                       // (off: nothing flies)
    for (let i = 0; i < 40; i++) f.update(1, true, true);
    expect(draws).toHaveLength(0);                       // (reduced motion: none starts)
    for (let i = 0; i < 12 && !draws.length; i++) f.update(1, true, false);
    expect(draws.length).toBeGreaterThan(0);
    const d = draws[draws.length - 1];
    const mid = { x: (d.dx + d.size / 2) / 1, y: (d.dy + d.size / 2) / 1 };
    const hit = f.hit(mid.x, mid.y);
    expect(hit).not.toBeNull();
    expect(hit!.bird.id).toMatch(/^b\d+$/);
    expect(f.hit(-50, -50)).toBeNull();
    expect(hit!.fresh).toBe(true);
    hit!.look('Discovered');
    draws.length = 0; lens.length = 0; f.update(0.05, true, false);
    expect(lens).toContain('Discovered');                                                          // (the binoculars show the label over the bird)
    expect(draws.some(x => Math.abs(x.dx - d.dx) < 12 && Math.abs(x.dy - d.dy) < 12)).toBe(true);   // (the bird stays and flies on)
    expect(f.hit(mid.x, mid.y)?.fresh ?? false).toBe(false);                                        // (looked at once: not a new sighting)
  });

  it('is put away when the sky goes dark', () => {
    const { canvas, draws } = fake();
    const f = createPenFlybys(canvas, () => ({}), true, () => 0.3);
    f.resize(400, 300, 1);
    for (let i = 0; i < 12 && !draws.length; i++) f.update(1, true, false);
    expect(f.hit(draws[0].dx + draws[0].size / 2, draws[0].dy + draws[0].size / 2)).not.toBeNull();
    f.update(0.1, false, false);
    expect(f.hit(draws[0].dx + draws[0].size / 2, draws[0].dy + draws[0].size / 2)).toBeNull();
  });
});
