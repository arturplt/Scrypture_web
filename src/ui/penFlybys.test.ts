import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPenFlybys } from './penFlybys';
import { BIRDS } from '../domain/birds';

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

  it('a ground bird flies off the screen when it goes, and in from off it when it comes', () => {
    const { canvas, draws } = fake();
    const f = createPenFlybys(canvas, () => ({}), true, () => 0.3);
    f.resize(400, 300, 1);
    const bird = BIRDS[0];
    f.leave('g1', bird, 100, 200, 2);
    f.update(0.05, true, false);
    expect(f.visible().map(v => v.key)).toEqual(['g1']);    // (in the sky, to be followed)
    expect(draws.length).toBeGreaterThan(0);
    for (let i = 0; i < 100 && f.visible().some(v => v.key === 'g1'); i++) f.update(0.1, true, false);
    expect(f.visible().some(v => v.key === 'g1')).toBe(false);                    // (off the screen: gone)
    let landed = false;
    f.arrive('g2', bird, 300, 220, 2, () => { landed = true; });
    f.update(0.05, true, false);
    expect(landed).toBe(false);
    expect(f.visible().find(v => v.key === 'g2')!.x).toBeGreaterThan(400);   // (from the nearer side)               // (it starts off the screen)
    for (let i = 0; i < 100 && !landed; i++) f.update(0.1, true, false);
    expect(landed).toBe(true);
  });

  it('by day two crossings are set, there and back the other way; none at night', () => {
    const { canvas } = fake();
    const f = createPenFlybys(canvas, () => ({}), false, () => 0.3);
    f.resize(400, 300, 1);
    const at = (x: number, day = 5, dt = 0.05) => f.update(dt, true, false, { x, up: Math.sin(Math.PI * x), day });
    const flyers = () => f.visible().filter(v => v.key.startsWith('f'));
    const cross = (x: number, day = 5) => { const seen: number[] = []; for (let i = 0; i < 400 && (i === 0 || flyers().length); i++) { at(x, day, 0.1); if (flyers().length) seen.push(flyers()[0].x); } return seen; };
    at(0.05);
    expect(flyers()).toHaveLength(0);                   // (the sun has hardly risen: not yet)
    const a = cross(0.3);
    expect(a.length).toBeGreaterThan(3);
    expect(a[a.length - 1]).toBeGreaterThan(a[0]);      // (the first goes with the sun, left to right)
    expect(a.length * 0.1).toBeLessThan(15);            // (a crossing takes seconds, not the day)
    const b = cross(0.85);
    expect(b.length).toBeGreaterThan(3);
    expect(b[b.length - 1]).toBeLessThan(b[0]);         // (the second comes back)
    at(0.9, 5, 0.1);
    expect(flyers().filter(() => true).length).toBeLessThanOrEqual(1);
    f.update(0.1, true, false, { x: 0.99, up: 0, day: 5 });
    expect(flyers()).toHaveLength(0);                   // (night: none)
    at(0.3, 6);
    expect(flyers().length + cross(0.3, 6).length).toBeGreaterThan(0);   // (the next day, again)
  });

  it('a bird flies up to a branch, sits, and flies back down; it gives up when the tree is gone', () => {
    const { canvas } = fake();
    const f = createPenFlybys(canvas, () => ({}), true, () => 0.3);
    f.resize(400, 300, 1);
    let landed = false, tree: { x: number; y: number } | null = { x: 250, y: 100 };
    f.perch('g1', BIRDS[0], 100, 250, 2, () => tree, () => ({ x: 100, y: 250 }), 2, () => { landed = true; });
    let sat = false;
    for (let i = 0; i < 40; i++) { f.update(0.1, true, false); const v = f.visible().find(q => q.key === 'g1'); if (v && Math.abs(v.x - 250) < 1 && v.y < 130) sat = true; }
    expect(sat).toBe(true);                       // (it reached the branch and sat there)
    expect(landed).toBe(false);
    for (let i = 0; i < 80 && !landed; i++) f.update(0.1, true, false);
    expect(landed).toBe(true);                    // (and came down again)
    landed = false;
    f.perch('g2', BIRDS[0], 100, 250, 2, () => tree, () => ({ x: 100, y: 250 }), 5, () => { landed = true; });
    f.update(0.1, true, false);
    tree = null;
    f.update(0.1, true, false);
    expect(landed).toBe(true);                    // (the tree slid away: it is simply down again)
  });
});
