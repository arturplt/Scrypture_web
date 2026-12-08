import { describe, expect, it } from 'vitest';
import { generateTree } from './generate';
import { OAK } from './oakParts';
import { MAX_SWAY, treePose } from './pose';

describe('treePose', () => {
  const tree = generateTree(OAK, 3);
  it('is at rest with no wind', () => { expect(treePose(tree, 0, 0, 1.3).every(x => x === 0)).toBe(true); });
  it('moves by whole pixels, holds the trunk, and keeps each part within a pixel of its parent', () => {
    for (let wave = 0; wave < 6.3; wave += 0.4) {
      const pose = treePose(tree, 1, 1, wave);
      tree.parts.forEach((p, i) => {
        expect(Number.isInteger(pose[i])).toBe(true);
        expect(Math.abs(pose[i])).toBeLessThanOrEqual(MAX_SWAY);
        if (p.kind === 'roots' || p.kind === 'trunk' || p.kind === 'fork') expect(pose[i]).toBe(0);
        if (p.parent >= 0) expect(Math.abs(pose[i] - pose[p.parent])).toBeLessThanOrEqual(1);
      });
    }
  });
});
