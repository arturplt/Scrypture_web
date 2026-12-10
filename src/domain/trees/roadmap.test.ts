import { describe, expect, it } from 'vitest';
import { maxLengths, sanitizeDesign, defaultDesign, SPECIES_NAMES, type SpeciesName } from './design';
import { formsOf } from './forms';
import { generateTree } from './generate';
import { LIFE, treeAtAge } from './life';
import { treePose } from './pose';
import { sapling, SAPLING_STAGES } from './sapling';
import { SPECIES } from './species';
import { bareFile } from './bare';
// @ts-ignore (node's fs, in the test run only: the app's tsconfig has no node types)
import { readFileSync } from 'node:fs';

describe('every species, form and length stays on the canvas', () => {
  // (rectangles, as the roadmap's audit counts them; a spruce's lowest tiers and a willow's long strands used to run off the bottom)
  for (const name of SPECIES_NAMES) {
    it(name, () => {
      const sp = SPECIES[name], [W, H] = sp.canvas;
      for (const form of formsOf(name)) for (const seed of [0, 1, 2, 3, 4]) for (const lengths of new Set([0, maxLengths(name)])) {
        for (const p of generateTree(sp, seed, { form, lengths }).parts) {
          expect(p.x >= 0 && p.y >= 0 && p.x + p.w <= W && p.y + p.h <= H, `${name} ${form} seed ${seed} lengths ${lengths}: ${p.file} (${p.x},${p.y})-(${p.x + p.w},${p.y + p.h})`).toBe(true);
        }
      }
    });
  }
});

describe('the wind', () => {
  it('moves no part more than a pixel from its parent, in every species', () => {
    for (const name of SPECIES_NAMES) for (const seed of [0, 1]) {
      const tree = generateTree(SPECIES[name], seed, { lengths: 0 });
      for (let wave = 0; wave < 6.3; wave += 0.35) {
        const pose = treePose(tree, 1, 1, wave);
        tree.parts.forEach((p, i) => { if (p.parent >= 0) expect(Math.abs(pose[i] - pose[p.parent]), `${name} ${p.file} wave ${wave}`).toBeLessThanOrEqual(1); });
      }
    }
  });
});

describe('saved designs', () => {
  it('drop a form the species does not take (a spruce has no pollard) and keep one it does', () => {
    const d = defaultDesign('spruce', 1);
    expect(sanitizeDesign({ species: 'spruce', form: 'pollard' }, d).form).toBe('upright');
    expect(sanitizeDesign({ species: 'oak', form: 'pollard' }, defaultDesign('oak', 1)).form).toBe('pollard');
    expect(sanitizeDesign({ species: 'spruce', form: 'leaning' }, d).form).toBe('leaning');
  });
});

describe('saplings', () => {
  it('take any stage number: out of range or odd ones are clamped, not a crash', () => {
    const sp = SPECIES.oak;
    expect(sapling(sp, 3, -4)).toEqual(sapling(sp, 3, 0));
    expect(sapling(sp, 3, 99)).toEqual(sapling(sp, 3, SAPLING_STAGES - 1));
    expect(sapling(sp, 3, NaN)).toEqual(sapling(sp, 3, 0));
    expect(sapling(sp, 3, 2.7)).toEqual(sapling(sp, 3, 2));
  });
});

describe('hanging strands (willow, birch)', () => {
  it('hang from the strand above, and a thinner crown keeps every parent', () => {
    for (const name of ['willow', 'birch'] as const) {
      let chained = 0;
      for (const seed of [0, 1, 2, 3]) for (const leaves of [1, 0.6, 0.3, 0]) {
        const t = generateTree(SPECIES[name], seed, { leaves, lengths: 0 });
        t.parts.forEach((p, i) => {
          if (p.kind !== 'roots') { expect(p.parent, `${name} ${seed} ${leaves}`).toBeGreaterThanOrEqual(0); expect(p.parent).toBeLessThan(i); }
          if (p.kind === 'leaves' && t.parts[p.parent]?.kind === 'leaves') chained++;
        });
      }
      if (name === 'willow') expect(chained).toBeGreaterThan(0);
    }
  });
  it('fall together: nothing hangs from a strand that has gone', () => {
    const tree = generateTree(SPECIES.willow, 2, { lengths: 0 });
    for (let a = LIFE.fall; a < LIFE.gone; a += 0.5) treeAtAge(tree, a, []).tree.parts.forEach((p, i) => { if (p.kind !== 'roots') { expect(p.parent).toBeGreaterThanOrEqual(0); expect(p.parent).toBeLessThan(i); } });
  });
  it('start from their own species when a saved tree names only the species', () => {
    const d = sanitizeDesign({ species: 'spruce' }, defaultDesign('oak', 6));
    expect(d).toMatchObject({ species: 'spruce', lengths: 2, low: 6, arms: null, limbs: null });
    expect(sanitizeDesign({ species: 'willow', lengths: 1 }, defaultDesign('oak', 6)).lengths).toBe(1);
  });
});

const dims = (file: string): number[] => { const b = readFileSync(`public/assets/trees/${file}`); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

describe('bare wood pictures', () => {
  const catalogue = (name: SpeciesName) => { const sp = SPECIES[name]; return [sp.roots, sp.collar, sp.fork, ...sp.middle, ...sp.primary, ...sp.secondary, ...sp.twig]; };
  it('exist for every part that has foliage painted in, at the same size', () => {
    let found = 0;
    for (const name of SPECIES_NAMES) for (const part of catalogue(name)) {
      const bare = bareFile(name, part.file);
      if (!bare) continue;
      found++;
      expect(dims(`${name}/${bare}`), `${name} ${bare}`).toEqual([part.w, part.h]);
    }
    expect(found).toBe(39);
  });
  it('replace them where the leaves are gone, and only then', () => {
    for (const name of ['birch', 'poplar', 'ash', 'beech', 'willow'] as const) {
      const swapped = /(leafy_sprig|twig_0\d_foliage|twig_shoot|branch_main_0[14]_foliage|_leafy_|foliage_(strand|sprig))\w*_bare\.png$/;   // (the poplar's, ash's and beech's boughs were bare to begin with)
      const files = (leaves: number) => generateTree(SPECIES[name], 1, { leaves, lengths: 0 }).parts.map(p => p.file);
      expect(files(0).filter(f => bareFile(name, f)), name).toEqual([]);
      expect(files(0).some(f => swapped.test(f)), name).toBe(true);
      expect(files(1).some(f => swapped.test(f)), name).toBe(false);
      const half = files(0.5).filter(f => swapped.test(f)).length;
      expect(half).toBeGreaterThan(0); expect(half).toBeLessThan(files(0).filter(f => swapped.test(f)).length);
    }
  });
  it('go bare as the leaves fall (a willow keeps its whips)', () => {
    const tree = generateTree(SPECIES.willow, 2, { lengths: 0 }), bareAt = (a: number) => treeAtAge(tree, a, []).tree.parts.filter(p => /_leafy_\w*_bare|foliage_\w*_bare/.test(p.file)).length;
    expect(bareAt(LIFE.fall)).toBe(0);
    expect(bareAt(LIFE.bare)).toBeGreaterThan(bareAt(LIFE.fall + 3));
    expect(treeAtAge(tree, LIFE.bare, []).tree.parts.filter(p => bareFile('willow', p.file)).length).toBe(0);
  });
});

describe('tiered crowns', () => {
  it('ignore the low, limb and arm counts (so Floralite does not offer them)', () => {
    for (const name of SPECIES_NAMES.filter(n => SPECIES[n].tiers)) {
      const a = JSON.stringify(generateTree(SPECIES[name], 4, { low: 0, limbs: 0, arms: 2 })), b = JSON.stringify(generateTree(SPECIES[name], 4, { low: 8, limbs: 2, arms: 6 }));
      expect(a, name).toBe(b);
    }
  });
});

describe('every picture a tree uses exists', () => {
  it('as a file, for all species (also the bare twins)', () => {
    for (const name of SPECIES_NAMES) {
      const sp = SPECIES[name], files = new Set<string>();
      for (const seed of [1, 2, 3]) for (const leaves of [0, 0.5, 1]) generateTree(sp, seed, { leaves }).parts.forEach(p => files.add(p.file));
      for (const f of files) expect(() => dims(`${name}/${f}`), `${name} ${f}`).not.toThrow();
    }
  });
});
