import { describe, expect, it } from 'vitest';
import { generateTree } from './generate';
import { LIFE, LIFE_SECONDS, SCALES, treeAtAge } from './life';
import { OAK } from './oakParts';
import { SAPLING_STAGES, saplings } from './sapling';

describe('treeAtAge', () => {
  const tree = generateTree(OAK, 5), young = saplings(OAK, 5), at = (a: number) => treeAtAge(tree, a, young);
  const leaves = (a: number) => at(a).tree.parts.filter(p => p.kind === 'leaves').length;
  it('starts as a shoot, thickens into a trunk, in leaf all the way, then sheds, goes, and repeats every minute', () => {
    expect(LIFE_SECONDS).toBe(60);
    expect(at(0)).toEqual({ tree: young[0], scale: 1 });
    expect(young[0].parts.map(p => p.kind)).toEqual(['trunk', 'leaves']);
    const trunks = young.map(t => t.parts.find(p => p.kind === 'trunk')!);
    for (let i = 1; i < young.length; i++) expect(trunks[i].h).toBeGreaterThan(trunks[i - 1].h);
    for (let i = 3; i < young.length; i++) expect(trunks[i].w).toBeGreaterThan(trunks[i - 1].w);
    for (const t of young) expect(t.parts.some(p => p.kind === 'leaves')).toBe(true);
    const stages = Array.from({ length: LIFE.grown * 4 }, (_, i) => at(i / 4));
    expect(new Set(stages.map(s => `${s.tree.parts.length} ${s.tree.parts[0].h} ${s.scale}`)).size).toBe(SAPLING_STAGES + SCALES.length);
    expect(at(LIFE.grown)).toEqual({ tree, scale: 1 });
    expect(leaves(LIFE.bare)).toBe(0);
    expect(at(LIFE.gone).scale).toBe(0);
    expect(at(LIFE_SECONDS + 40)).toEqual(at(40));
  });
  it('keeps parents before their children while the leaves fall', () => {
    for (let a = LIFE.fall; a < LIFE.gone; a += 0.25) at(a).tree.parts.forEach((p, i) => { expect(p.parent).toBeLessThan(i); if (p.kind !== 'roots') expect(p.parent).toBeGreaterThanOrEqual(0); });
  });
});
