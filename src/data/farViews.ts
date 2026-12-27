/**
 * The far views made on this device (screens/FarViews.tsx), in IndexedDB beside the save: a picture is too big for it, so views do not
 * travel with a save. Each is kept as it was made (`art`) and as the pen shows it (`pen`, domain/farView.ts bakeView).
 */
import type { FarKind } from '../domain/farView';

export interface FarView { art: HTMLCanvasElement; pen: HTMLCanvasElement; /** shown in the pen */ on: boolean }
interface Row { id: string; art: Blob; pen: Blob; on: boolean }
const views = new Map<string, FarView>(), listeners = new Set<() => void>();
const idOf = (r: number, kind: FarKind) => `${kind}:${r}`;
const tell = () => listeners.forEach(f => f());
const STORE = 'views';
let db: Promise<IDBDatabase> | undefined, loading: Promise<void> | undefined;

const open = () => db ??= new Promise<IDBDatabase>((resolve, reject) => {
  const q = indexedDB.open('scrypture-far-views', 1);
  q.onupgradeneeded = () => q.result.createObjectStore(STORE, { keyPath: 'id' });
  q.onerror = () => reject(q.error);
  q.onsuccess = () => resolve(q.result);
});
const write = async (run: (s: IDBObjectStore) => void) => {
  const d = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction(STORE, 'readwrite');
    tx.oncomplete = () => resolve(); tx.onabort = tx.onerror = () => reject(tx.error);
    run(tx.objectStore(STORE));
  });
};
const toCanvas = async (b: Blob) => {
  const bitmap = await createImageBitmap(b), c = document.createElement('canvas');
  c.width = bitmap.width; c.height = bitmap.height; c.getContext('2d')!.drawImage(bitmap, 0, 0); bitmap.close();
  return c;
};
const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => c.toBlob(b => (b ? resolve(b) : reject(new Error('png'))), 'image/png'));

/** Read them in, once. (Not in a worker or a test: there is nothing to show them on.) */
export function loadFarViews(): Promise<void> {
  if (typeof indexedDB === 'undefined' || typeof document === 'undefined') return Promise.resolve();
  return loading ??= (async () => {
    const d = await open();
    const rows = await new Promise<Row[]>((resolve, reject) => { const q = d.transaction(STORE).objectStore(STORE).getAll(); q.onerror = () => reject(q.error); q.onsuccess = () => resolve(q.result as Row[]); });
    await Promise.all(rows.map(async row => {
      try { const v = { art: await toCanvas(row.art), pen: await toCanvas(row.pen), on: row.on }; if (!views.has(row.id)) views.set(row.id, v); } catch { /* a picture that cannot be read: the Vale's own stays */ }
    }));
    if (rows.length) tell();
  })().catch(() => { /* no storage here: views last until the app is closed */ });
}
/** `f` is called whenever a view comes, goes or changes. Returns how to stop that. */
export function onFarViews(f: () => void): () => void { listeners.add(f); void loadFarViews(); return () => { listeners.delete(f); }; }
export const farView = (r: number, kind: FarKind): FarView | null => views.get(idOf(r, kind)) ?? null;
/** the picture the pen shows for this region instead of the Vale's own, if there is one */
export const shownFarView = (r: number, kind: FarKind): HTMLCanvasElement | null => { const v = views.get(idOf(r, kind)); return v?.on ? v.pen : null; };

/** Shown at once; rejects when it could not be stored. */
export async function saveFarView(r: number, kind: FarKind, v: FarView): Promise<void> {
  const id = idOf(r, kind);
  views.set(id, v); tell();
  const row: Row = { id, art: await toBlob(v.art), pen: await toBlob(v.pen), on: v.on };
  if (views.get(id) === v) await write(s => { s.put(row); });   // (changed or deleted meanwhile: that one is stored instead)
}
export async function deleteFarView(r: number, kind: FarKind): Promise<void> {
  views.delete(idOf(r, kind)); tell();
  await write(s => { s.delete(idOf(r, kind)); });
}
