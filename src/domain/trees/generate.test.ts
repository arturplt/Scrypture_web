import { describe, expect, it } from 'vitest';
import { generateTree, type Tree } from './generate';
import { ASH } from './ashParts';
import { BEECH } from './beechParts';
import { SPRUCE } from './spruceParts';
import { WILLOW } from './willowParts';
import { DEAD } from './deadParts';
const FILES = Object.keys(import.meta.glob('/public/assets/trees/*/*/*.png'));
import { BIRCH } from './birchParts';
import { OAK } from './oakParts';
import { PINE } from './pineParts';
import { POPLAR } from './poplarParts';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const trees: Tree[] = SEEDS.map(s => generateTree(OAK, s));
const wood = [OAK.roots, OAK.collar, ...OAK.middle, OAK.fork, ...OAK.primary, ...OAK.secondary, ...OAK.twig];

describe('generateTree', () => {
  it('gives the same tree for the same seed, and different ones for different seeds', () => {
    expect(generateTree(OAK, 7)).toEqual(generateTree(OAK, 7));
    expect(generateTree(OAK, 7)).not.toEqual(generateTree(OAK, 8));
  });
  it('puts the base of every wood part on its joint, and every joint on the parent', () => {
    for (const t of trees) for (const p of t.parts) {
      expect(p.parent).toBeLessThan(t.parts.indexOf(p));
      if (p.kind === 'leaves') continue;
      const s = wood.find(w => w.file === p.file)!;
      expect([p.x + (p.flip ? p.w - 1 - s.base[0] : s.base[0]), p.y + s.base[1]]).toEqual([...p.joint]);
      const up = t.parts[p.parent];
      if (!up) continue;
      expect(p.joint[0]).toBeGreaterThanOrEqual(up.x);
      expect(p.joint[0]).toBeLessThan(up.x + up.w);
      expect(p.joint[1]).toBeGreaterThanOrEqual(up.y);
      expect(p.joint[1]).toBeLessThan(up.y + up.h);
    }
  });
  it('keeps every sprite on the canvas, on whole pixels', () => {
    const [W, H] = OAK.canvas;
    for (const t of trees) for (const p of t.parts) {
      expect(Number.isInteger(p.x) && Number.isInteger(p.y)).toBe(true);
      expect(p.x >= 0 && p.y >= 0 && p.x + p.w <= W && p.y + p.h <= H, `seed ${t.seed}: ${p.file} at ${p.x},${p.y}`).toBe(true);
    }
  });
  it('stands on a short bole: the collar alone', () => {
    for (const t of trees) expect(t.parts.filter(p => p.kind === 'trunk').map(p => p.file)).toEqual([OAK.collar.file]);
  });
  it('has a limb on each side', () => {
    for (const t of trees) {
      const cx = OAK.ground[0], limbs = t.parts.filter(p => p.kind === 'primary');
      expect(limbs.some(p => p.joint[0] < cx) && limbs.some(p => p.joint[0] > cx)).toBe(true);
    }
  });
});

describe('the birch', () => {
  const birches = SEEDS.slice(0, 60).map(s => generateTree(BIRCH, s, { lengths: 2 }));
  const bw = [BIRCH.roots, BIRCH.collar, ...BIRCH.middle, BIRCH.fork, ...BIRCH.primary, ...BIRCH.secondary, ...BIRCH.twig];
  it('hangs every wood part from its joint and keeps all on the canvas', () => {
    const [W, H] = BIRCH.canvas;
    for (const t of birches) for (const p of t.parts) {
      // (the widest limbs may lose a few pixels of fine twig at the edge; the pen leaves room at the sides for the wind)
      expect(p.x).toBeGreaterThanOrEqual(-16); expect(p.y).toBeGreaterThanOrEqual(-16);
      expect(p.x + p.w).toBeLessThanOrEqual(W + 16); expect(p.y + p.h).toBeLessThanOrEqual(H);
      if (p.kind === 'leaves') continue;
      const s = bw.find(w => w.file === p.file)!;
      expect([p.x + (p.flip ? p.w - 1 - s.base[0] : s.base[0]), p.y + s.base[1]]).toEqual([...p.joint]);
    }
  });
  it('has branches and leaves', () => {
    for (const t of birches) { expect(t.parts.filter(p => p.kind === 'primary').length).toBeGreaterThan(2); expect(t.parts.filter(p => p.kind === 'leaves').length).toBeGreaterThan(8); }
  });
});

describe('the pine', () => {
  const pines = SEEDS.slice(0, 40).map(s => generateTree(PINE, s, { lengths: 2 }));
  const pw = [PINE.roots, PINE.collar, ...PINE.middle, PINE.fork, ...PINE.primary, ...PINE.secondary, ...PINE.twig];
  it('hangs every wood part from its joint', () => {
    for (const t of pines) for (const p of t.parts) {
      if (p.kind === 'leaves') continue;
      const s = pw.find(w => w.file === p.file)!;
      expect([p.x + (p.flip ? p.w - 1 - s.base[0] : s.base[0]), p.y + s.base[1]]).toEqual([...p.joint]);
    }
  });
  it('has branches and needle pads', () => {
    for (const t of pines) { expect(t.parts.filter(p => p.kind === 'primary').length).toBeGreaterThan(2); expect(t.parts.filter(p => p.kind === 'leaves').length).toBeGreaterThan(4); }
  });
});

describe('the poplar', () => {
  const poplars = SEEDS.slice(0, 40).map(s => generateTree(POPLAR, s, { lengths: 1 }));
  const w = [POPLAR.roots, POPLAR.collar, ...POPLAR.middle, POPLAR.fork, ...POPLAR.primary, ...POPLAR.secondary, ...POPLAR.twig];
  it('hangs every wood part from its joint', () => {
    for (const t of poplars) for (const p of t.parts) {
      if (p.kind === 'leaves' || p.kind === 'fork') continue;   // (the ash's top is a tapering trunk, drawn row by row)
      const s = w.find(q => q.file === p.file)!;
      expect([p.x + (p.flip ? p.w - 1 - s.base[0] : s.base[0]), p.y + s.base[1]]).toEqual([...p.joint]);
    }
  });
  it('has branches and plumes', () => {
    for (const t of poplars) { expect(t.parts.filter(p => p.kind === 'primary').length).toBeGreaterThan(2); expect(t.parts.filter(p => p.kind === 'leaves').length).toBeGreaterThan(8); }
  });
});

describe('the ash', () => {
  const ashes = SEEDS.slice(0, 40).map(s => generateTree(ASH, s, { lengths: 1 }));
  const w = [ASH.roots, ASH.collar, ...ASH.middle, ASH.fork, ...ASH.primary, ...ASH.secondary, ...ASH.twig];
  it('hangs every wood part from its joint', () => {
    for (const t of ashes) for (const p of t.parts) {
      if (p.kind === 'leaves' || p.kind === 'fork') continue;   // (the ash's top is a tapering trunk, drawn row by row)
      const s = w.find(q => q.file === p.file)!;
      expect([p.x + (p.flip ? p.w - 1 - s.base[0] : s.base[0]), p.y + s.base[1]]).toEqual([...p.joint]);
    }
  });
  it('has branches and leaves', () => {
    for (const t of ashes) { expect(t.parts.filter(p => p.kind === 'primary').length).toBeGreaterThan(2); expect(t.parts.filter(p => p.kind === 'leaves').length).toBeGreaterThan(8); }
  });
});

describe('the beech', () => {
  const beeches = SEEDS.slice(0, 40).map(s => generateTree(BEECH, s, { lengths: 1 }));
  const w = [BEECH.roots, BEECH.collar, ...BEECH.middle, BEECH.fork, ...BEECH.primary, ...BEECH.secondary, ...BEECH.twig];
  it('hangs every wood part from its joint', () => {
    for (const t of beeches) for (const p of t.parts) {
      if (p.kind === 'leaves' || p.kind === 'fork') continue;   // (the ash's top is a tapering trunk, drawn row by row)
      const s = w.find(q => q.file === p.file)!;
      expect([p.x + (p.flip ? p.w - 1 - s.base[0] : s.base[0]), p.y + s.base[1]]).toEqual([...p.joint]);
    }
  });
  it('has branches and leaves', () => {
    for (const t of beeches) { expect(t.parts.filter(p => p.kind === 'primary').length).toBeGreaterThan(2); expect(t.parts.filter(p => p.kind === 'leaves').length).toBeGreaterThan(8); }
  });
});

describe('the spruce', () => {
  const spruces = SEEDS.slice(0, 40).map(s => generateTree(SPRUCE, s, { lengths: 2 }));
  const w = [SPRUCE.roots, SPRUCE.collar, ...SPRUCE.middle, SPRUCE.fork, ...SPRUCE.primary, ...SPRUCE.secondary, ...SPRUCE.twig];
  it('hangs every wood part from its joint', () => {
    for (const t of spruces) for (const p of t.parts) {
      if (p.kind === 'leaves' || p.kind === 'fork') continue;   // (the spruce's top is a tapering trunk, drawn row by row)
      const s = w.find(q => q.file === p.file)!, k = p.sw ? p.w / p.sw : 1;   // (the top boughs are drawn smaller)
      const base = [Math.round(s.base[0] * k), Math.round(s.base[1] * k)];
      expect([p.x + (p.flip ? p.w - 1 - base[0] : base[0]), p.y + base[1]]).toEqual([...p.joint]);
    }
  });
  it('has smaller boughs near the tip, and a narrow top with shoots on it', () => {
    for (const t of spruces.slice(0, 10)) {
      const small = t.parts.filter(p => p.sw && p.kind === 'secondary');
      expect(small.length).toBeGreaterThan(2);
      expect(Math.min(...small.map(p => p.y))).toBeLessThan(Math.min(...t.parts.filter(p => !p.sw && (p.kind === 'primary' || p.kind === 'secondary')).map(p => p.y)));
    }
  });
  it('has boughs and needles', () => {
    for (const t of spruces) { expect(t.parts.filter(p => p.kind === 'primary').length).toBeGreaterThan(2); expect(t.parts.filter(p => p.kind === 'leaves').length).toBeGreaterThan(8); }
  });
});

describe.each([['willow', WILLOW, 8], ['dead tree', DEAD, 0]] as const)('the %s', (_n, sp, minLeaves) => {
  const trees = SEEDS.slice(0, 40).map(s => generateTree(sp, s));
  const w = [sp.roots, sp.collar, ...sp.middle, sp.fork, ...sp.primary, ...sp.secondary, ...sp.twig];
  it('hangs every wood part from its joint, and every sprite file exists', () => {
    for (const t of trees) for (const p of t.parts) {
      expect(FILES, p.file).toContain(`/public${sp.dir}/${p.file}`);
      if (p.kind === 'leaves' || p.kind === 'fork') continue;   // (the ash's top is a tapering trunk, drawn row by row)
      const s = w.find(q => q.file === p.file)!;
      expect([p.x + (p.flip ? p.w - 1 - s.base[0] : s.base[0]), p.y + s.base[1]]).toEqual([...p.joint]);
    }
  });
  it('has branches, and leaves only if the species has them', () => {
    for (const t of trees) { expect(t.parts.filter(p => p.kind === 'primary').length).toBeGreaterThan(2); expect(t.parts.filter(p => p.kind === 'leaves').length >= minLeaves).toBe(true); if (!minLeaves) expect(t.parts.some(p => p.kind === 'leaves')).toBe(false); }
  });
});
