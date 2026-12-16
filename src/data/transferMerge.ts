/** Combining a received save with this device's: pure, and the same whichever way the save arrived. */
import { mergeValley, TOMBSTONE_KIND as VALLEY_TOMB } from '../domain/valley';
import { MAX_WORLDS, SESSIONS_KEPT, mergeStory, type CustomCategory, type Note, type RockSave, type SavedWorld } from '../domain';
import { hashOf } from './items';
import { AREAS, mergeProfile, mergeTombstones, pruneShortlist } from './merge';
import type { AppState } from './state';
import { normalize } from './storage';

export interface Tally { added: number; updated: number; removed: number; conflicts: number; leftOut: number }
export interface MergePlan {
  state: AppState;
  /** per list (the AREAS keys), only those with something to report */
  tally: Record<string, Tally>;
  /** every world of both sides; when there are more than fit, or the save is too big, the player picks */
  worlds: SavedWorld[];
  fresh: boolean;
}

export const isFresh = (s: AppState) => !s.user.onboarded && !s.stats.totalExperiencePoints && AREAS.every(a => !a.get(s).length);

type Any = { id: string; updatedAt?: number; playedAt?: number; endTime?: number; createdAt?: number; startTime?: number };
const stamp = (x: Any) => x.updatedAt ?? x.playedAt ?? x.endTime ?? x.createdAt ?? x.startTime ?? 0;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A world's content, without what says which version it is or when it was open. */
const body = ({ id: _i, name: _n, rev: _r, revs: _v, sealed: _s, playedAt: _p, ...w }: SavedWorld) => JSON.stringify(Object.entries(w).sort(([a], [b]) => (a < b ? -1 : 1)));
const revOf = (w: SavedWorld) => w.rev ?? `h${hashOf(body(w))}`;

function mergeWorlds(mine: SavedWorld[], theirs: SavedWorld[], dead: (w: SavedWorld) => boolean, tally: Tally): SavedWorld[] {
  const out = mine.filter(w => { const d = dead(w); if (d) tally.removed++; return !d; });
  for (const w of theirs) {
    if (dead(w)) continue;
    const i = out.findIndex(x => x.id === w.id);
    if (i < 0) {
      if (!out.some(x => x.rev && x.rev === w.rev)) { out.push(w); tally.added++; }
      continue;
    }
    const m = out[i];
    if (body(m) === body(w)) continue;
    if (out.some(x => revOf(x) === revOf(w)) || (m.revs ?? []).includes(revOf(w))) continue;   // already here, or ours came after it
    if ((w.revs ?? []).includes(revOf(m))) { out[i] = w; tally.updated++; continue; }   // theirs came after ours
    // both changed since they parted: keep both. The id comes from the version, so receiving it again adds nothing.
    const id = `${w.id.slice(0, 24)}~${hashOf(revOf(w)).slice(0, 10)}`;
    if (out.some(x => x.id === id) || dead({ ...w, id })) continue;
    out.push({ ...w, id, name: `${w.name.slice(0, 36)} (2)` });
    tally.conflicts++;
  }
  return out;
}

function mergeRock(a: RockSave, b: RockSave): RockSave {
  const stats = { ...a.stats } as unknown as Record<string, number | boolean>;
  for (const [k, v] of Object.entries(b.stats)) stats[k] = typeof v === 'boolean' ? v || !!stats[k] : Math.max(v, stats[k] as number);
  const sessions = new Map([...b.sessions, ...a.sessions].map(s => [s.id, s]));
  return { stats: stats as unknown as RockSave['stats'], sessions: [...sessions.values()].sort((x, y) => y.score - x.score || y.at - x.at).slice(0, SESSIONS_KEPT) };
}

/** Two categories of one name are one category: theirs takes our id, in the list and on its tasks and habits. */
function alignCategories(mine: AppState, theirs: AppState): AppState {
  const byName = new Map(mine.categories.map(c => [c.name.toLowerCase(), c.id]));
  const to = new Map(theirs.categories.flatMap((c: CustomCategory) => { const id = byName.get(c.name.toLowerCase()); return id && id !== c.id ? [[c.id, id] as const] : []; }));
  if (!to.size) return theirs;
  const regroup = <T extends { groups?: string[] }>(x: T): T => (x.groups?.some(g => to.has(g)) ? { ...x, groups: [...new Set(x.groups.map(g => to.get(g) ?? g))] } : x);
  return { ...theirs, categories: theirs.categories.map(c => ({ ...c, id: to.get(c.id) ?? c.id })), tasks: theirs.tasks.map(regroup), habits: theirs.habits.map(regroup) };
}

/** `pick`: the ids of the worlds to keep, when the player had to choose. */
export function planMerge(mine: AppState, incoming: AppState, pick?: string[]): MergePlan {
  const fresh = isFresh(mine);
  const theirs = alignCategories(mine, incoming);
  const deleted = mergeTombstones(mine.deleted, theirs.deleted);
  const gone = new Map(deleted.map(d => [`${d.kind}/${d.id}`, d.at]));
  const revived = new Set<string>();
  const tally: Record<string, Tally> = {};
  let out = mergeProfile(mine, theirs, null, fresh ? 0 : 1, fresh ? 1 : 0);
  let worlds: SavedWorld[] = [];

  for (const a of AREAS) {
    const t: Tally = { added: 0, updated: 0, removed: 0, conflicts: 0, leftOut: 0 };
    tally[a.key] = t;
    const dead = (x: Any) => {
      const key = `${a.key}/${x.id}`, at = gone.get(key);
      if (at === undefined) return false;
      if (at >= stamp(x)) return true;
      revived.add(key);   // changed after it was deleted: it stays
      return false;
    };
    const here = a.get(mine) as Any[], there = a.get(theirs) as Any[];
    if (a.key === 'worlds') { worlds = mergeWorlds(here as SavedWorld[], there as SavedWorld[], dead, t); continue; }
    const list = new Map<string, Any>();
    for (const x of here) { if (dead(x)) t.removed++; else list.set(x.id, x); }
    for (const x of there) {
      if (dead(x)) continue;
      const m = list.get(x.id);
      if (!m) { list.set(x.id, x); t.added++; continue; }
      if (same(m, x)) continue;
      if (stamp(x) > stamp(m) || (stamp(x) === stamp(m) && fresh)) { list.set(x.id, x); t.updated++; continue; }
      const mn = m as unknown as Note, xn = x as unknown as Note;
      if (a.key === 'notes' && stamp(x) === stamp(m) && (mn.body !== xn.body || mn.title !== xn.title)) {
        const id = `${x.id}~${hashOf(`${xn.title}\n${xn.body}`).slice(0, 10)}`;
        if (!list.has(id) && !gone.has(`notes/${id}`)) { list.set(id, { ...x, id }); t.conflicts++; }
      }
    }
    out = a.set(out, [...list.values()]);
  }

  const kept = pick ? worlds.filter(w => pick.includes(w.id)) : worlds.slice(0, MAX_WORLDS);
  tally.worlds.leftOut = worlds.length - kept.length;
  out = {
    ...out,
    deleted: deleted.filter(d => !revived.has(`${d.kind}/${d.id}`)),
    worlds: { ...out.worlds, list: kept },
    rockGame: mergeRock(mine.rockGame, theirs.rockGame),
    story: mergeStory(mine.story, theirs.story),
    valley: mergeValley(mine.valley, theirs.valley, new Set(deleted.filter(d => d.kind === VALLEY_TOMB).map(d => d.id))),
    // how this device is set up stays, unless there was nothing here
    rhythm: fresh ? out.rhythm : { ...out.rhythm, offsetMs: mine.rhythm.offsetMs, cue: mine.rhythm.cue },
  };
  const state = normalize(JSON.parse(JSON.stringify(pruneShortlist(out))));
  // what the app's own limits cut off is said, not lost quietly
  for (const a of AREAS) if (a.key !== 'worlds') tally[a.key].leftOut = Math.max(0, a.get(out).length - a.get(state).length);
  for (const k of Object.keys(tally)) if (Object.values(tally[k]).every(n => !n)) delete tally[k];
  return { state, tally, worlds, fresh };
}
