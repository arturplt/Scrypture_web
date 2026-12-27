import { describe, expect, it, vi } from 'vitest';
import { readReviews, saveReview, type RecordValue } from '../data/spriteReview';
import type { Indexed } from './spriteLibrary';
import { firstPending, restoreQueue, reviewCounts, reviewCsv, type Reviews } from './spriteReview';

const rows = ['oak', 'frog', 'cloud'].map((id): Indexed => ({
  name: id, section: 'plants', kind: 'Trees', source: 'vale',
  tags: [], area: 512, size: '17–32', flags: ['ctTall'], text: id,
  e: { id, name: id, shelf: 'vale', category: 'trees', mat: 'wood', page: 0,
    rect: [0, 0, 16, 32], pivot: [8, 31], cost: {} },
}));

describe('sprite review', () => {
  it('resumes in the original order independently of the current sort and filters', () => {
    const ids = ['cloud', 'frog', 'oak'];
    const { queue, start } = restoreQueue(rows, ids, 'frog');
    expect(queue.map(r => r.e.id)).toEqual(ids);
    expect(start).toBe(1);
    expect(restoreQueue(rows, ['frog', 'gone', 'oak'], 'gone').start).toBe(1);
    expect(restoreQueue(rows, ['gone'], 'gone').queue).toEqual([]);
  });

  it('counts each verdict once, keeps skipped and note-only items pending and revisits them', () => {
    const marks: Reviews = new Map([['frog', { status: 'pending', note: 'check feet' }], ['oak', { status: 'keep', note: '' }]]);
    expect(firstPending(rows, marks)).toBe(1);
    marks.set('cloud', { status: 'remove', note: 'duplicate' });
    marks.set('frog', { status: 'fix', note: 'check feet' });
    expect(reviewCounts(rows, marks)).toEqual({ pending: 0, keep: 1, fix: 1, remove: 1 });
    expect(firstPending(rows, marks)).toBe(-1);
    expect(reviewCounts(rows.slice(0, 1), marks).remove).toBe(0);
  });

  it('exports only selected rows with stable IDs, dimensions, quoted notes and safe cells', () => {
    const marks: Reviews = new Map([['frog', { status: 'fix', note: '=1,"a"\nb' }]]);
    const csv = reviewCsv(rows.slice(1), marks);
    expect(csv).toContain('"frog","frog","plants","Trees","vale","16","32","fix"');
    expect(csv).toContain(`"'=1,""a""\nb"`);
    expect(csv).toContain('"cloud"');
    expect(csv).toContain('"pending"');
    expect(csv).not.toContain('oak');
  });

  it('updates only changed records and recovers the bookmark and notes after reopening', async () => {
    const records = new Map<string, RecordValue>();
    const store = {
      put: (r: RecordValue) => records.set(r.id, r),
      getAll: () => {
        const request = { result: [...records.values()], onsuccess: () => {} };
        queueMicrotask(() => request.onsuccess());
        return request;
      },
    };
    const db = { transaction: () => ({ objectStore: () => store }) } as unknown as IDBDatabase;
    const fail = vi.fn();
    saveReview(db, fail, { id: '@queue', ids: ['frog', 'cloud'] }, { id: '@cursor', cursor: 'frog' });
    const mark = { status: 'fix', note: 'Foot pivot' } as const;
    saveReview(db, fail, { id: 'frog', mark });
    saveReview(db, fail, { id: '@cursor', cursor: 'cloud' });
    expect(fail).not.toHaveBeenCalled();
    expect(records.size).toBe(3);
    expect(await readReviews(db)).toEqual({ marks: new Map([['frog', mark]]), ids: ['frog','cloud'], cursor: 'cloud' });
    saveReview({} as IDBDatabase, fail, { id: '@cursor', cursor: 'cloud' });
    expect(fail).toHaveBeenCalledOnce();
  });
});
