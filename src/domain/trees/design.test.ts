import { describe, expect, it } from 'vitest';
import { DEFAULT_TREES, GEN, defaultDesign, sanitizeDesign, sanitizeTrees, SHAPE_LIMITS, type TreeShape } from './design';
import { generateTree } from './generate';
import { OAK } from './oakParts';
import { sanitizePen } from '../penSettings';

const count = (seed: number, shape: TreeShape, kind: string) => generateTree(OAK, seed, shape).parts.filter(p => p.kind === kind).length;
/** the branches that hang from the crown connector itself (the rest grow out from these) */
const onFork = (shape: TreeShape, kind: string) => { const { parts } = generateTree(OAK, 4, shape); return parts.filter(p => p.kind === kind && parts[p.parent]?.kind === 'fork').length; };

describe('tree shape', () => {
  it('changes nothing when nothing is asked', () => {
    for (let s = 1; s < 30; s++) expect(generateTree(OAK, s, { lengths: 0, limbs: null, arms: null, low: 2, leaves: 1 })).toEqual(generateTree(OAK, s));
  });
  it('does what each control says', () => {
    for (const n of [0, 1, 2, 3]) expect(count(4, { lengths: n }, 'trunk')).toBe(n + 1);
    for (const n of [0, 1, 2]) expect(onFork({ limbs: n }, 'primary')).toBe(6 + n);   // (4 above, and the 2 boughs below)
    expect(onFork({ arms: 6 }, 'secondary') - onFork({ arms: 2 }, 'secondary')).toBeGreaterThanOrEqual(4);
    for (const lengths of [0, 2]) for (const low of [0, 1, 2, 3, 4]) {
      const { parts } = generateTree(OAK, 4, { lengths, low });
      expect(parts.filter(p => p.kind === 'primary' && parts[p.parent]?.kind === 'trunk').length).toBe(low);
    }
    expect(count(4, { leaves: 0 }, 'leaves')).toBe(0);
    expect(count(4, { leaves: 0.5 }, 'leaves')).toBeLessThan(count(4, {}, 'leaves'));
    const wood = (leaves: number) => generateTree(OAK, 4, { leaves }).parts.filter(p => p.kind !== 'leaves');
    expect(wood(0.3)).toEqual(wood(1));
  });
  it('stays on the canvas at every limit', () => {
    const [W, H] = OAK.canvas;
    for (let s = 0; s < 60; s++) for (const lengths of SHAPE_LIMITS.lengths) for (const limbs of SHAPE_LIMITS.limbs) for (const arms of SHAPE_LIMITS.arms) for (const low of SHAPE_LIMITS.low) {
      for (const p of generateTree(OAK, s, { lengths, limbs, arms, low }).parts) expect(p.x >= 0 && p.y >= 0 && p.x + p.w <= W && p.y + p.h <= H, `seed ${s} ${p.file}`).toBe(true);
    }
  });
});

describe('saved trees', () => {
  it('falls back to the defaults and keeps what is valid, inside the limits', () => {
    expect(sanitizeTrees('x')).toEqual(DEFAULT_TREES);
    const t = sanitizeTrees([{ seed: 42, lengths: 9, limbs: 1, arms: 'lots', leaves: -2, size: 3 }]);
    expect(t[0]).toEqual({ species: 'oak', form: 'upright', seed: 42, lengths: 3, limbs: 1, arms: null, low: 2, leaves: 0, size: 1.2, gen: 0 });
    expect(t.slice(1)).toEqual(DEFAULT_TREES.slice(1));
    expect(sanitizeTrees([{ species: 'birch' }, { species: 'elm' }])[0].species).toBe('birch');
    expect(sanitizeTrees([{ species: 'birch' }, { species: 'elm' }])[1].species).toBe('oak');
  });
  it('is kept with the pen settings only once something was planted', () => {
    expect(sanitizePen({}).trees).toBeUndefined();
    expect(sanitizePen({ trees: [{ seed: 9 }] }).trees?.[0].seed).toBe(9);
  });
});

describe('generator version', () => {
  it('is stamped on new designs, kept on saves, and 0 on saves from before versions', () => {
    const d = defaultDesign('oak', 6);
    expect(d.gen).toBe(GEN);
    expect(sanitizeDesign({ ...d }, d).gen).toBe(GEN);
    expect(sanitizeDesign({ species: 'oak', seed: 2 }, d).gen).toBe(0);
    expect(sanitizeDesign({ ...d, gen: 0 }, d).gen).toBe(0);
  });
  it('holds a number from a newer app, or junk, to what this one knows', () => {
    const d = defaultDesign('oak', 6);
    expect(sanitizeDesign({ ...d, gen: GEN + 5 }, d).gen).toBe(GEN);
    expect(sanitizeDesign({ ...d, gen: -3 }, d).gen).toBe(0);
    expect(sanitizeDesign({ ...d, gen: 'x' }, d).gen).toBe(0);
  });
});
