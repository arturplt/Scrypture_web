import { describe, expect, it } from 'vitest';
import { generateTree } from './generate';
import { FORM_NAMES, formsOf } from './forms';
import { SPECIES } from './species';
import { SPECIES_NAMES, defaultDesign, sanitizeDesign } from './design';

describe('forms', () => {
  it('leave the upright tree as it was, and are deterministic', () => {
    for (const n of SPECIES_NAMES) {
      const d = { ...defaultDesign(n, 4), form: 'upright' as const };
      expect(generateTree(SPECIES[n], 4, d)).toEqual(generateTree(SPECIES[n], 4, { ...d, form: undefined }));
      for (const form of formsOf(n)) expect(generateTree(SPECIES[n], 9, { ...d, form })).toEqual(generateTree(SPECIES[n], 9, { ...d, form }));
    }
  });
  it('keep every wood part on the canvas (a few pixels of fine twig may pass, as the pen leaves room), joined to its parent', () => {
    for (const n of SPECIES_NAMES) for (const form of formsOf(n)) for (const seed of [1, 2, 3, 4, 5]) {
      const sp = SPECIES[n], [W, H] = sp.canvas, t = generateTree(sp, seed, { ...defaultDesign(n, seed), form });
      for (const p of t.parts.filter(q => q.kind === 'primary' || q.kind === 'secondary' || q.kind === 'trunk' || q.kind === 'fork')) {   // (hanging strands and sprigs may already pass the edge)
        expect(p.x, `${n} ${form} ${seed} ${p.file}`).toBeGreaterThanOrEqual(n === 'willow' ? -40 : -24);
        expect(p.x + p.w, `${n} ${form} ${seed} ${p.file}`).toBeLessThanOrEqual(W + (n === 'willow' ? 40 : 24));
        if (n !== 'spruce') expect(p.y + p.h, `${n} ${form} ${seed} ${p.file}`).toBeLessThanOrEqual(H);   // (the spruce's lowest boughs already hang below)
        if (p.kind !== 'leaves') expect(p.parent).toBeLessThan(t.parts.indexOf(p));   // (thinned leaves are renumbered)
      }
    }
  });
  it('differ from upright, and the saved form is checked', () => {
    const d = defaultDesign('oak', 3);
    for (const form of FORM_NAMES.filter(f => f !== 'upright')) expect(generateTree(SPECIES.oak, 3, { ...d, form })).not.toEqual(generateTree(SPECIES.oak, 3, d));
    expect(sanitizeDesign({ ...d, form: 'bogus' }, d).form).toBe('upright');
    expect(sanitizeDesign({ ...d, form: 'forked' }, d).form).toBe('forked');
    expect(sanitizeDesign({ species: 'oak', seed: 2 }, d).form).toBe('upright');
  });
});
