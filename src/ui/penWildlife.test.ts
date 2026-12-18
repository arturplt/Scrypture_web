import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { advancePhase, artOf, clipFor, frameAt, hitBox, pickLevel, quadFor, type WManifest } from './penWildlife';

// the build's output (scripts/build-wildlife-pages.py): the pointer says which hashed folder is current
const files = import.meta.glob('../../public/assets/wildlife/*/manifest.json', { eager: true, import: 'default' }) as Record<string, WManifest>;
const pointer = import.meta.glob('../../public/assets/wildlife/current.json', { eager: true, import: 'default' }) as Record<string, { dir: string }>;
const cur = Object.values(pointer)[0].dir;
const m = Object.entries(files).find(([k]) => k.includes(`/${cur}/`))![1];
const dir = 'public/assets/wildlife';

describe('compiled wildlife pages', () => {
  it('maps both gameplay ids to one art id', () => {
    expect(artOf(m, 'b02')).toBe('b02');
    expect(artOf(m, 'B01-05')).toBe('b02');
    expect(artOf(m, 'b61')).toBeUndefined();   // (a heron: too big for the pen, not compiled)
  });
  it('has every clip, at every level, for every compiled species, and a body size the walk keeps', () => {
    expect(Object.keys(m.art).length).toBeGreaterThan(40);
    for (const id of ['ACT-M03-10', 'ACT-M02-04', 'ACT-A01-01']) expect(artOf(m, id)).toBe(id);   // (hare, fox, frog)
    for (const [id, a] of Object.entries(m.art)) {
      for (const c of ['walk', 'run', 'idle', ...(/^b\d+$/.test(id) ? ['peck', 'flight'] : [])]) expect(a[c], `${id} ${c}`).toBeDefined();
      expect(a.walk.levels).toHaveLength(3);
      const cu = a.idle.canvasUnit ?? a.idle.levels[0].unit, idle = quadFor(a.idle, 0, 0, 0, 0, 1 / cu, false), walk = quadFor(a.walk, 0, 0, 0, 0, 1 / cu, false);
      // idle -> walk must not resize the bird by more than a third (the fit is rounded to a quarter)
      expect(walk.h / idle.h, id).toBeGreaterThan(0.67);
      expect(walk.h / idle.h, id).toBeLessThan(1.5);
    }
  });
  it('has every clip the bird slot needs, at all three levels for the gaits', () => {
    const a = m.art.b02;
    for (const c of ['walk', 'run', 'idle', 'peck', 'flight']) expect(a[c]).toBeDefined();
    expect(a.walk.levels).toHaveLength(3);
    expect(a.walk.levels[0].frames).toHaveLength(8);
    expect(a.run.levels[0].frames).toHaveLength(10);
    expect(a.flight.levels[0].frames).toHaveLength(3);
  });
  it('keeps every frame inside its page (with the gutter) and the PNGs match the manifest', async () => {
    for (const p of m.pages) {
      const meta = await sharp(`${dir}/${cur}/${p.file}`).metadata();
      expect([meta.width, meta.height]).toEqual([p.w, p.h]);
    }
    for (const clip of Object.values(m.art.b02)) for (const lv of clip.levels) for (const f of lv.frames) {
      const p = m.pages[f.page];
      expect(f.x - m.gutter).toBeGreaterThanOrEqual(0);
      expect(f.y - m.gutter).toBeGreaterThanOrEqual(0);
      expect(f.x + f.w + m.gutter).toBeLessThanOrEqual(p.w);
      expect(f.y + f.h + m.gutter).toBeLessThanOrEqual(p.h);
    }
  });
});

describe('level choice', () => {
  it('uses L2 below 24, L1 from 24 to 63, L0 from 64', () => {
    expect(pickLevel(10, null)).toBe(2);
    expect(pickLevel(30, null)).toBe(1);
    expect(pickLevel(80, null)).toBe(0);
  });
  it('holds the old level inside a 15% band', () => {
    expect(pickLevel(62, 0)).toBe(0);      // just under 64, still near
    expect(pickLevel(50, 0)).toBe(1);      // well under: leaves
    expect(pickLevel(66, 1)).toBe(1);      // just over 64, still middle
    expect(pickLevel(80, 1)).toBe(0);
    expect(pickLevel(22, 1)).toBe(1);
    expect(pickLevel(20, 1)).toBe(2);
    expect(pickLevel(26, 2)).toBe(2);
    expect(pickLevel(30, 2)).toBe(1);
  });
});

describe('gait phase', () => {
  it('advances by distance over stride and wraps', () => {
    expect(advancePhase(0, 16.8, 33.6)).toBeCloseTo(0.5);
    expect(advancePhase(0.75, 16.8, 33.6)).toBeCloseTo(0.25);
    expect(advancePhase(0.1, -33.6, 33.6)).toBeCloseTo(0.1);
  });
  it('picks the same pose from one phase at any frame count', () => {
    expect(frameAt(0, 8)).toBe(0);
    expect(frameAt(0.999, 8)).toBe(7);
    expect(frameAt(1.5, 10)).toBe(5);
  });
});

describe('poses to clips', () => {
  it('maps the wanderer', () => {
    expect(clipFor('fly', 2, false)).toEqual({ clip: 'flight', frame: 0 });
    expect(clipFor('fly', 4, false)).toEqual({ clip: 'flight', frame: 2 });
    expect(clipFor('eat', 1, false).clip).toBe('peck');
    expect(clipFor('eat', 0, false).clip).toBe('idle');
    expect(clipFor('idle', 0, true).clip).toBe('walk');
    expect(clipFor('idle', 0, false).clip).toBe('idle');
  });
});

describe('quads', () => {
  const walk = m.art.b02.walk;
  it('puts the pivot on the rounded anchor', () => {
    const lv = walk.levels[0], f = lv.frames[0];
    const q = quadFor(walk, 0, 0, 100.4, 50.6, 1, false);
    expect(q.x).toBe(100 + (f.ox - lv.pivot[0]) * lv.unit);
    expect(q.y).toBe(51 + (f.oy - lv.pivot[1]) * lv.unit);
  });
  it('mirrors about the same anchor', () => {
    const a = quadFor(walk, 0, 3, 200, 80, 1, false), b = quadFor(walk, 0, 3, 200, 80, 1, true);
    // the two rectangles are mirror images about x = 200
    expect(a.x + a.w - 200).toBeCloseTo(200 - b.x);
    expect(a.x - 200).toBeCloseTo(200 - (b.x + b.w));
    expect(a.y).toBe(b.y);
  });
  it('lands the same ground point at every level', () => {
    const feet = [0, 1, 2].map(l => { const q = quadFor(walk, l, 0, 0, 0, 1, false); return q.y + q.h; });
    // authored pivots (83, 82, 80 in level-0 pixels) round per level, so feet differ by up to 4 art px (x fit 1.5 = 6 world px, 2 canvas px): a known art limit to re-check on device
    expect(Math.max(...feet) - Math.min(...feet)).toBeLessThanOrEqual(6);
  });
  it('draws the walk at the same body size as the idle strip', () => {
    const idle = quadFor(m.art.b02.idle, 0, 0, 0, 0, 1, false), walk = quadFor(m.art.b02.walk, 0, 0, 0, 0, 1, false);
    expect(m.art.b02.walk.fit).toBe(1.5);
    expect(Math.abs(walk.h - idle.h)).toBeLessThanOrEqual(3);
  });
  it('keeps the tap box put across frames and flips', () => {
    expect(hitBox(walk, 10, 20, 1)).toEqual(hitBox(m.art.b02.run, 10, 20, 1));
  });
});

import { WildDriver } from './penWildlife';
describe('WildDriver', () => {
  const mk = () => new WildDriver(m.art.b02, 1);
  const st = (o: Partial<{ x: number; h: number; dir: 1 | -1; pose: 'idle' | 'eat' | 'fly'; frame: number }>) => ({ x: 80, h: 0, dir: 1 as const, pose: 'idle' as const, frame: 0, ...o });
  it('sends once, then nothing while the picture is the same, and a hidden actor while away', () => {
    const d = mk();
    expect(d.step(st({}), 0.1, 160, 62, 3, false, false)).toBeInstanceOf(Float32Array);
    expect(d.step(st({}), 0.1, 160, 62, 3, false, false)).toBeUndefined();
    expect(d.step(st({}), 0.1, 160, 62, 3, true, false)![1]).toBe(-1);
    expect(d.step(st({}), 0.1, 160, 62, 3, true, false)).toBeUndefined();
  });
  it('walks by distance: the frame follows x, not time', () => {
    const d = mk(), frames: number[] = [];
    for (let i = 0; i < 40; i++) {
      const a = d.step(st({ x: 20 + i * 0.7 }), 0.05, 160, 62, 3, false, false);
      if (a) frames.push(a[2] * 1000 + a[3]);   // (the rectangle on the page tells the frame apart)
    }
    expect(new Set(frames).size).toBeGreaterThan(4);
  });
  it('keeps the quad inside the canvas fractions and mirrors with the direction', () => {
    const a = mk().step(st({ dir: 1 }), 0.1, 160, 62, 3, false, false)!, b = mk().step(st({ dir: -1 }), 0.1, 160, 62, 3, false, false)!;
    expect(a[10]).toBe(0); expect(b[10]).toBe(1);
    expect(a[0]).toBe(1);
    expect(a[6]).toBeGreaterThan(0); expect(a[6] + a[8]).toBeLessThan(1);
  });
  it('uses no baked-hop lift on the ground and the flight lift in the air', () => {
    const g = mk().step(st({ h: 2 }), 0.1, 160, 62, 3, false, false)!;
    const f = mk().step(st({ pose: 'fly', frame: 3, h: 20 }), 0.1, 160, 62, 3, false, false)!;
    expect(f[7]).toBeLessThan(g[7]);
  });
});

import { PageResidency } from './penWildlife';
describe('PageResidency', () => {
  it('fits pages under the budget without dropping anything while there is room', () => {
    const r = new PageResidency(10);
    expect(r.plan(4, 0)).toEqual([]); r.add(1, 4, 0);
    expect(r.plan(6, 0)).toEqual([]); r.add(2, 6, 0);
    expect(r.bytes).toBe(10);
  });
  it('drops the least recently used page that is not in use', () => {
    const r = new PageResidency(10, 1000);
    r.add(1, 4, 0); r.add(2, 4, 500); r.touch(1, 3000);
    expect(r.plan(4, 3100)).toEqual([2]);   // page 2 is older than page 1
  });
  it('never drops a page used within the pin window, and says so when nothing can go', () => {
    const r = new PageResidency(8, 1000);
    r.add(1, 4, 0); r.add(2, 4, 0); r.touch(1, 4900); r.touch(2, 4950);
    expect(r.plan(4, 5000)).toBeNull();
    expect(r.plan(4, 6200)).toEqual([1]);   // page 1 is idle by then; dropping it is enough
  });
  it('drops several when one is not enough', () => {
    const r = new PageResidency(10, 0);
    r.add(1, 3, 0); r.add(2, 3, 1); r.add(3, 3, 2);
    expect(r.plan(8, 10)).toEqual([1, 2, 3]);
  });
});

describe('WildDriver for an animal', () => {
  const clips = m.art['ACT-M02-04'];
  const at = (x: number) => ({ x, h: 0, dir: 1 as const, pose: 'idle' as const, frame: 0 });
  it('stands on its first walk frame, walks slowly and runs when it is fast', () => {
    const d = new WildDriver(clips, 1);
    const still = d.step(at(50), 0.1, 190, 36, 3, false, false)!;
    const walk = clips.walk.levels[1].frames[0], p = (a: Float32Array) => [a[1], a[2], a[3]].join();
    expect(p(still)).toBe([walk.page, walk.x, walk.y].join());   // (L1 at 3 px a canvas px: the idle is the first walk frame)
    const seen = new Set<string>();
    for (let i = 1; i <= 12; i++) seen.add(p(d.step(at(50 + i * 1.4), 0.1, 190, 36, 3, false, false)!));   // 14 px/s: a walk
    expect(seen.size).toBeGreaterThan(3);
    const run = new WildDriver(clips, 1); run.step(at(50), 0.1, 190, 36, 3, false, false);
    const fast = run.step(at(50 + 3.4), 0.1, 190, 36, 3, false, false)!;   // 34 px/s: a run
    const runFrames = new Set(clips.run.levels[1].frames.map(f => [f.page, f.x, f.y].join()));
    expect(runFrames.has(p(fast))).toBe(true);
  });
});
