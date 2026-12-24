import { mergeValley, TOMBSTONE_KIND as VALLEY_TOMB } from '../domain/valley';
import { calculateLevel, cleanCount, mergeBreakriteSave, mergeMaluchSave, mergeCounts, mergeQuizSave, mergeRhythmSave, mergeStory } from '../domain';
import type { UserStats } from '../domain';
import { mergeBirds } from '../domain/birdCollection';
import { mergeFish } from '../domain/fishing';
import { mergeGrowth, sanitizeGrowth } from '../domain/flora/growth';
import { sanitizePen } from '../domain/penSettings';
import { MAX_TOMBSTONES, type AppState, type Tombstone } from './state';

/** Small record of the save at the last sync: which items existed (to tell "deleted" from "never had") and the stats (to add up both sides' progress). */
export interface Snap { ids: Record<string, string[]>; stats: UserStats }

export type Item = { id: string; updatedAt?: number; playedAt?: number; endTime?: number };
export interface Area { key: string; get: (s: AppState) => Item[]; set: (s: AppState, l: any[]) => AppState }
export const AREAS: Area[] = [
  { key: 'tasks', get: s => s.tasks, set: (s, l) => ({ ...s, tasks: l }) },
  { key: 'habits', get: s => s.habits, set: (s, l) => ({ ...s, habits: l }) },
  { key: 'categories', get: s => s.categories, set: (s, l) => ({ ...s, categories: l }) },
  { key: 'notes', get: s => s.notes.list, set: (s, l) => ({ ...s, notes: { ...s.notes, list: l } }) },
  { key: 'mindMaps', get: s => s.mindMaps.list, set: (s, l) => ({ ...s, mindMaps: { ...s.mindMaps, list: l } }) },
  { key: 'workouts', get: s => s.exercise.workouts, set: (s, l) => ({ ...s, exercise: { ...s.exercise, workouts: l } }) },
  { key: 'events', get: s => s.planner.events, set: (s, l) => ({ ...s, planner: { ...s.planner, events: l } }) },
  { key: 'worlds', get: s => s.worlds.list, set: (s, l) => ({ ...s, worlds: { ...s.worlds, list: l } }) },
  { key: 'levels', get: s => s.sanctuary.levels, set: (s, l) => ({ ...s, sanctuary: { ...s.sanctuary, levels: l } }) },
];
const NUMBERS = ['totalExperiencePoints', 'body', 'mind', 'soul', 'totalTasksCompleted'] as const;
export const stampOf = (x: Item) => x.updatedAt ?? x.playedAt ?? x.endTime ?? 0;

/** Both sides' deletion markers, the later one for each item. */
export function mergeTombstones(a: Tombstone[] = [], b: Tombstone[] = []): Tombstone[] {
  const out = new Map<string, Tombstone>();
  for (const d of [...a, ...b]) { const k = `${d.kind}/${d.id}`; if (d.at >= (out.get(k)?.at ?? -Infinity)) out.set(k, d); }
  return [...out.values()].sort((x, y) => x.at - y.at).slice(-MAX_TOMBSTONES);
}

export const snapshotOf = (s: AppState): Snap => ({ ids: Object.fromEntries(AREAS.map(a => [a.key, a.get(s).map(x => x.id)])), stats: { ...s.stats } });

/** Union of two lists by id. Same id on both sides: the later edit wins (a tie goes to `prefer`). Missing on one side: kept, unless the last sync had it (then that side deleted it). */
function mergeList(dev: Item[], cl: Item[], was: string[] | undefined, prefer: 'device' | 'cloud'): Item[] {
  const a = new Map(dev.map(x => [x.id, x])), b = new Map(cl.map(x => [x.id, x]));
  const synced = new Set(was ?? []);
  const lead = prefer === 'device' ? dev : cl, rest = prefer === 'device' ? cl : dev;
  const out: Item[] = [];
  for (const x of [...lead, ...rest]) {
    if (out.some(y => y.id === x.id)) continue;
    const mine = a.get(x.id), theirs = b.get(x.id);
    if (mine && theirs) { const sa = stampOf(mine), sb = stampOf(theirs); out.push(sa > sb ? mine : sb > sa ? theirs : prefer === 'device' ? mine : theirs); }
    else if (!synced.has(x.id)) out.push(x);   // new on one side; if the last sync had it, the other side deleted it
  }
  return out;
}

/**
 * The inventory is a set of counters too: what each side picked up or spent since the last sync (`base`) is added up.
 * With no record of the last sync (`base` null) nothing can be told to be "spent", so the larger amount of each item is kept: an inventory is never lowered by guesswork.
 */
export function mergeInventory(device: Record<string, number>, cloud: Record<string, number>, base: Record<string, number> | null): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of new Set([...Object.keys(device), ...Object.keys(cloud)])) {
    const d = device[id] ?? 0, c = cloud[id] ?? 0, b = base?.[id] ?? 0;
    out[id] = cleanCount(base === null ? Math.max(d, c) : b + (d - b) + (c - b));
  }
  return out;
}

/**
 * This device has not changed its profile since the last sync, so the cloud's profile is taken whole, except for the inventory when there is no
 * record of the last sync (an older copy of the app, or a first sync): the cloud may have been overwritten by a device that knew less, so the larger
 * amounts are kept. `raised`: some item is now above the cloud's, so this device's profile still has to be uploaded.
 */
export function takeCloudProfile(here: AppState, cloud: AppState, invBase: Record<string, number> | null): { state: AppState; raised: boolean } {
  // a trophy unlocked here is never lost to a cloud copy that was written by a device that had not seen it (its pop-up would come back at the next check)
  const mine = new Map(here.achievements.filter(a => a.unlocked).map(a => [a.id, a]));
  let kept = false;
  const achievements = cloud.achievements.map(a => { const m = mine.get(a.id); if (m && !a.unlocked) { kept = true; return m; } return a; });
  const base = kept ? { ...cloud, achievements } : cloud;
  if (invBase !== null) return { state: base, raised: kept };
  const inventory = mergeInventory(here.inventory, cloud.inventory, null);
  const raised = kept || Object.keys(inventory).some(id => inventory[id] !== (cloud.inventory[id] ?? 0));
  return { state: Object.keys(inventory).some(id => inventory[id] !== (cloud.inventory[id] ?? 0)) ? { ...base, inventory } : base, raised };
}

/**
 * The parts of a save that are not lists of items (settings, pet, counters, achievements ...). Progress counters add up what each
 * side earned since the last sync (`statsBase`, or the larger value when there is none), achievements unlock if either side has
 * them, and everything else comes from whichever side changed last.
 */
export function mergeProfile(device: AppState, cloud: AppState, statsBase: UserStats | null, deviceAt: number, cloudAt: number, invBase: Record<string, number> | null = null): AppState {
  const prefer = deviceAt > cloudAt ? 'device' : 'cloud';
  const lead = prefer === 'device' ? device : cloud;
  const de = device.statsReset ?? 0, ce = cloud.statsReset ?? 0;
  const stats = { ...(de > ce ? device : de < ce ? cloud : lead).stats };
  if (de === ce) {   // (when one side was reset on purpose, its stats stand whole: adding up would bring the old ones straight back)
    for (const k of NUMBERS) {
      const d = device.stats[k], c = cloud.stats[k], b = statsBase?.[k];
      stats[k] = cleanCount(b === undefined ? Math.max(d, c) : b + (d - b) + (c - b));
    }
    stats.level = calculateLevel(stats.totalExperiencePoints);
  }

  const inventory = mergeInventory(device.inventory, cloud.inventory, invBase);

  // unlocked on either side counts, with the earlier unlock time
  const other = new Map((lead === device ? cloud : device).achievements.map(x => [x.id, x]));
  const achievements = lead.achievements.map(x => {
    const y = other.get(x.id);
    if (!y || (!x.unlocked && !y.unlocked)) return x;
    if (!x.unlocked) return y;
    if (!y.unlocked) return x;
    return { ...x, unlockedAt: Math.min(x.unlockedAt ?? Infinity, y.unlockedAt ?? Infinity) };
  });
  const have = new Set(achievements.map(x => x.id));
  for (const x of [...device.achievements, ...cloud.achievements]) if (!have.has(x.id)) { have.add(x.id); achievements.push(x); }

  const deleted = mergeTombstones(device.deleted, cloud.deleted);
  const valley = mergeValley(lead.valley, (lead === device ? cloud : device).valley, new Set(deleted.filter(d => d.kind === VALLEY_TOMB).map(d => d.id)));
  return { ...lead, deleted, valley, stats, statsReset: Math.max(de, ce), inventory, achievements, lakesFlown: [...new Set([...device.lakesFlown, ...cloud.lakesFlown])], orbitsReached: Math.max(device.orbitsReached ?? 0, cloud.orbitsReached ?? 0), counts: mergeCounts(device.counts, cloud.counts), birds: mergeBirds(device.birds, cloud.birds), fish: mergeFish(device.fish, cloud.fish), quiz: mergeQuizSave(device.quiz, cloud.quiz), rhythm: mergeRhythmSave(device.rhythm, cloud.rhythm), breakrite: mergeBreakriteSave(device.breakrite, cloud.breakrite), maluch: mergeMaluchSave(device.maluch, cloud.maluch), story: mergeStory(device.story, cloud.story), settings: mergeGardenSettings(lead.settings, device, cloud) };
}

/** The planted gardens of both sides are kept (the more settled record of each plant, the later pick), whatever side the other settings came from. */
function mergeGardenSettings(settings: AppState['settings'], device: AppState, cloud: AppState): AppState['settings'] {
  const d = sanitizeGrowth(sanitizePen(device.settings.pen).growth), c = sanitizeGrowth(sanitizePen(cloud.settings.pen).growth);
  if (!Object.keys(d).length && !Object.keys(c).length) return settings;
  return { ...settings, pen: { ...sanitizePen(settings.pen), growth: mergeGrowth(d, c) } };
}

/** The shortlist only names open tasks that still exist. */
export const pruneShortlist = (s: AppState): AppState => {
  const ids = new Set(s.tasks.map(t => t.id));
  return s.planner.shortlist.every(id => ids.has(id)) ? s : { ...s, planner: { ...s.planner, shortlist: s.planner.shortlist.filter(id => ids.has(id)) } };
};

/**
 * Combine two whole saves without asking (used once, when an older all-in-one cloud save is moved to per-item rows). Lists merge
 * item by item (later edit wins, deletions stick), the rest as in `mergeProfile`.
 */
export function mergeSaves(device: AppState, cloud: AppState, snap: Snap | null, deviceAt: number, cloudAt: number): AppState {
  const prefer = deviceAt > cloudAt ? 'device' : 'cloud';
  let out = mergeProfile(device, cloud, snap?.stats ?? null, deviceAt, cloudAt);
  for (const a of AREAS) out = a.set(out, mergeList(a.get(device), a.get(cloud), snap?.ids[a.key], prefer));
  return pruneShortlist(out);
}
