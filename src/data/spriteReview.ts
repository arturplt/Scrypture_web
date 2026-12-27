import { statuses, type Review, type Reviews } from '../domain/spriteReview';

/** Independent from the player's save. Only the active review's order is stored
 * in bulk. Moving or editing a note never rewrites the whole collection. */
export type RecordValue = { id: string; mark: Review } | { id: '@queue'; ids: string[] } | { id: '@cursor'; cursor: string };
const STORE = 'reviews';
export function openReviews(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('scrypture-sprite-reviews', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

export function readReviews(db: IDBDatabase): Promise<{ marks: Reviews; ids: string[]; cursor: string }> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).getAll();
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const marks: Reviews = new Map();
      let ids: string[] = [], cursor = '';
      for (const r of req.result as RecordValue[]) {
        if ('mark' in r && statuses.includes(r.mark.status)) marks.set(r.id, r.mark);
        else if ('ids' in r) ids = r.ids;
        else if ('cursor' in r) cursor = r.cursor;
      }
      resolve({ marks, ids, cursor });
    };
  });
}

export function saveReview(db: IDBDatabase | undefined, error: () => void, ...records: RecordValue[]) {
  if (!db) return;
  try {
    const tx = db.transaction(STORE, 'readwrite');
    tx.onabort = error;
    const store = tx.objectStore(STORE);
    for (const r of records) store.put(r);
  } catch { error(); }
}
