/** What a local change leaves behind for save transfers: edit times, deletion markers and world versions. */
import type { SavedWorld } from '../domain';
import { AREAS } from './merge';
import { MAX_TOMBSTONES, type AppState } from './state';

/** Lists whose items had no edit time of their own. */
const STAMPED = ['categories', 'events', 'workouts'];

export const sealed = (w: SavedWorld, genId: () => string): SavedWorld => {
  if (w.sealed) return w;
  const rev = w.rev ?? genId();
  return { ...w, rev, revs: w.revs?.length ? w.revs : [rev], sealed: true };
};

/** The first change after a world was sent or received starts a new version of it. */
const changed = (w: SavedWorld, genId: () => string): SavedWorld => {
  if (!w.sealed) return w;
  const rev = genId(), { sealed: _s, ...rest } = w;
  return { ...rest, rev, revs: [...(w.revs ?? []), rev].slice(-20) };
};

export function tracked(prev: AppState, next: AppState, now: number, genId: () => string): AppState {
  let out = next;
  const gone = new Map((next.deleted ?? []).map(d => [`${d.kind}/${d.id}`, d]));
  let marks = false;
  for (const a of AREAS) {
    const before = a.get(prev), after = a.get(next);
    if (before === after) continue;
    const was = new Map(before.map(x => [x.id, x])), is = new Set(after.map(x => x.id));
    for (const x of before) if (!is.has(x.id)) { gone.set(`${a.key}/${x.id}`, { kind: a.key, id: x.id, at: now }); marks = true; }
    for (const x of after) if (!was.has(x.id) && gone.delete(`${a.key}/${x.id}`)) marks = true;   // brought back
    const edited = after.map(x => {
      const old = was.get(x.id);
      if (old === x) return x;
      if (STAMPED.includes(a.key)) return old ? { ...x, updatedAt: now } : x;
      if (a.key === 'worlds' && old) return changed(x as SavedWorld, genId);
      return x;
    });
    if (edited.some((x, i) => x !== after[i])) out = a.set(out, edited);
  }
  return marks ? { ...out, deleted: [...gone.values()].sort((a, b) => a.at - b.at).slice(-MAX_TOMBSTONES) } : out;
}
