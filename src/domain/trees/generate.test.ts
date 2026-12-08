import { describe, expect, it } from 'vitest';
import { generateTree, type Tree } from './generate';
import { OAK } from './oakParts';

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
