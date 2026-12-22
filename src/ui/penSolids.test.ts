import { describe, expect, it } from 'vitest';
import { blocksOf, footOf, kindOf } from './penSolids';

/** a picture from rows of text: # is solid */
const pic = (...rows: string[]) => {
  const w = rows[0].length, a = new Uint8ClampedArray(w * rows.length * 4);
  rows.forEach((r, y) => [...r].forEach((c, x) => { a[(y * w + x) * 4 + 3] = c === '#' ? 255 : 0; }));
  return [a, w, rows.length] as const;
};
const tall = (row: string, foot: string) => pic(...Array<string>(20).fill(row), ...Array<string>(6).fill(foot), '.'.repeat(row.length));

describe('what is solid in the Pen', () => {
  it('measures what of a picture touches the ground, not its crown', () => {
    expect(footOf(...tall('####################', '........####........'))).toEqual({ runs: [[8, 11]], base: 25, tall: 26 });
    expect(footOf(...pic('...', '...'))).toBeNull();
  });
  it('leaves the way through an arch open', () => {
    const f = footOf(...tall('#'.repeat(60), '#'.repeat(10) + '.'.repeat(40) + '#'.repeat(10)))!;
    expect(blocksOf(f, 'foot', 100, 50, 60, 30).map((b) => [b.x0, b.x1])).toEqual([[100, 109], [150, 159]]);
  });
  it('takes a tree by its trunk, mirrored with its picture', () => {
    const f = footOf(...tall('#'.repeat(80), '#'.repeat(80)))!, [b] = blocksOf(f, 'trunk', 0, 0, 80, 20), [m] = blocksOf(f, 'trunk', 0, 0, 80, 20, true);
    expect([b.x0, b.x1, b.y1]).toEqual([8, 32, 25]);
    expect([m.x0, m.x1]).toEqual([47, 71]);
  });
  it('steps over what is low', () => { expect(blocksOf(footOf(...pic('####', '####'))!, 'foot', 0, 0, 4, 2)).toEqual([]); });
  it('knows what to walk through', () => {
    const e = { shelf: 'vale', mat: 'stone', name: 'Rock', category: 'rocks', type: 'rock' } as const;
    expect(kindOf(e)).toBe('foot');
    expect(kindOf({ ...e, type: 'snowdrift' })).toBeNull();
    expect(kindOf({ ...e, category: 'plants', type: 'fern' })).toBeNull();
    expect(kindOf({ ...e, category: 'plants', type: 'cactus' })).toBe('trunk');
    expect(kindOf({ ...e, category: 'trees', type: 'oak' })).toBe('trunk');
    expect(kindOf({ ...e, shelf: 'world', category: 'plants', name: 'Potted fern' }, true)).toBe('foot');
  });
});
