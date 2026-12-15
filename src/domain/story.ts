import type { BobrStage } from './types';

/**
 * "Between the Knocks" (docs/Between_the_Knocks.md): the Starwatcher hands you an egg that fell from the moon; each task or habit
 * finished is a knock on its shell, and five knocks hatch Bóbr. Then a short scene plays the first time he reaches each stage, and at
 * the last level he becomes the next Starwatcher. Pure: the save keeps `StorySave`, the screens ask what is due.
 */
export const KNOCKS_TO_HATCH = 5;
/** The last level: the night he hears a sneeze and hands an egg on. */
export const STARWATCHER_LEVEL = 15;
/** The child he hands the egg to (a stand-in name: the next keeper). */
export const NEXT_KEEPER = 'Rowan';

export type SceneId = 'firstWords' | 'echo' | 'oldPath' | 'heartbeat' | 'newStarwatcher';
export const SCENE_IDS: readonly SceneId[] = ['firstWords', 'echo', 'oldPath', 'heartbeat', 'newStarwatcher'];

export interface StorySave {
  /** tasks and habits finished while the egg was whole: 0..5 (5 = hatched) */
  knocks: number;
  /** scenes already played */
  seen: SceneId[];
  /** the last day (local midnight, ms) the app was opened: how long you were away */
  lastSeenDay: number | null;
}

export const emptyStory = (): StorySave => ({ knocks: 0, seen: [], lastSeenDay: null });
/** A save from before the story: Bóbr is already out, and the scenes of the stages he has passed are not played late. */
export const storyForOldSave = (level: number): StorySave => ({ knocks: KNOCKS_TO_HATCH, seen: SCENE_IDS.filter(id => sceneLevel(id) <= level), lastSeenDay: null });

/** The level a scene belongs to (firstWords: hatching, before level 1 means anything). */
const sceneLevel = (id: SceneId): number => ({ firstWords: 1, echo: 4, oldPath: 7, heartbeat: 11, newStarwatcher: STARWATCHER_LEVEL })[id];
/** The stage each scene opens (for the speaker of its bubbles). */
export const SCENE_STAGE: Record<SceneId, BobrStage> = { firstWords: 'HATCHLING', echo: 'YOUNG', oldPath: 'MATURE', heartbeat: 'ANCIENT', newStarwatcher: 'ANCIENT' };

export const hatched = (s: StorySave) => s.knocks >= KNOCKS_TO_HATCH;
/** One more knock (only while the egg is whole). */
export const knock = (s: StorySave): StorySave => (hatched(s) ? s : { ...s, knocks: s.knocks + 1 });

/** The scene to play now, if any: the earliest one reached and not seen yet. */
export function sceneDue(s: StorySave, level: number): SceneId | null {
  if (!hatched(s)) return null;
  return SCENE_IDS.find(id => !s.seen.includes(id) && sceneLevel(id) <= level) ?? null;
}
export const markSeen = (s: StorySave, id: SceneId): StorySave => (s.seen.includes(id) ? s : { ...s, seen: [...s.seen, id] });

/**
 * The first syllable a hatchling can say: a leading vowel and the consonant after it ("Artur" -> "Ar", "Ola" -> "Ol"), otherwise the
 * consonants and the first vowel ("Rowan" -> "Ro", "Krzysztof" -> "Krzy"). Whatever it cannot read gives the name's first two letters.
 */
export function syllable(name: string): string {
  const w = name.trim().split(/\s+/)[0] ?? '';
  if (!w) return '';
  const vowel = (c: string) => /[aeiouyąęóàáâäèéêëìíîïòôöùúûü]/i.test(c);
  if (vowel(w[0])) return w.length > 1 && !vowel(w[1]) ? w.slice(0, 2) : w.slice(0, 1);
  const i = [...w].findIndex(vowel);
  return i < 0 ? w.slice(0, 2) : w.slice(0, i + 1);
}

/** Whole days between two times (local midnights), for coming back. */
const DAY = 86_400_000;
export const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
/** Coming back after a gap: a missed day or two (2..6 days since the last visit), or a long time away (7+). */
export function returnCue(lastSeenDay: number | null, now: number): 'return' | 'longReturn' | null {
  if (lastSeenDay === null) return null;
  const days = Math.round((dayStart(now) - lastSeenDay) / DAY);
  return days >= 7 ? 'longReturn' : days >= 2 ? 'return' : null;
}

/** Cleans a saved story (anything odd falls back to the empty one; a missing one is decided by the caller). */
export function sanitizeStory(raw: unknown): StorySave {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const knocks = Number.isInteger(o.knocks) ? Math.max(0, Math.min(KNOCKS_TO_HATCH, o.knocks as number)) : 0;
  const seen = Array.isArray(o.seen) ? SCENE_IDS.filter(id => (o.seen as unknown[]).includes(id)) : [];
  const lastSeenDay = Number.isFinite(o.lastSeenDay) ? (o.lastSeenDay as number) : null;
  return { knocks, seen, lastSeenDay };
}
/** Two devices' stories: the further one (more knocks, every scene seen on either side, the later visit). */
export const mergeStory = (a: StorySave, b: StorySave): StorySave => ({
  knocks: Math.max(a.knocks, b.knocks),
  seen: SCENE_IDS.filter(id => a.seen.includes(id) || b.seen.includes(id)),
  lastSeenDay: a.lastSeenDay === null ? b.lastSeenDay : b.lastSeenDay === null ? a.lastSeenDay : Math.max(a.lastSeenDay, b.lastSeenDay),
});
