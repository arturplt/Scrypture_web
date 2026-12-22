/**
 * Plant growth, apart from how a plant is drawn (docs/archive/PEN_ENVIRONMENT_ROADMAP.md, phase 3). Three things are kept apart and never derived from one
 * another's numbers: the plant's AGE (days since it was planted), the SEASON (a look the calendar gives it) and its HARVEST (when it was last picked).
 * The Growth-stage art of the Mega Pack (GROW-001..016, four poses each) is mapped by an explicit table per species, not by frame number: the
 * generator's `stage` (0 early, 1 prime, 2 late: flora/generate.ts) is a look, not an age, and stays what it was in every saved design.
 * Day lengths are design values to tune, not measurements. Pure: a save holds only `GrowState`.
 */
import type { PlantName, Stage } from './generate';

export interface GrowSpec {
  /** the pack's id and the labels of its four poses, in order */
  id: string; name: string; poses: readonly [string, string, string, string];
  /** days of age at which pose 1, 2 and 3 begin (pose 0 is the planting) */
  days: readonly [number, number, number];
  /** the Floralite species it matches, if any, and which generator stage each pose looks like (null: the generator has no such look) */
  species?: PlantName; stages?: readonly [Stage | null, Stage | null, Stage | null, Stage | null];
  /** the pose that can be picked (fruit, seeds, flowers) and the days before it is ready again; absent: not a harvest plant */
  harvest?: { pose: 0 | 1 | 2 | 3; regrow: number };
  /** the seasons the plant keeps growing in (0 spring .. 3 winter); out of them its age stands still */
  grows: readonly Season[];
}
export type Season = 0 | 1 | 2 | 3;
export const SEASON_NAMES = ['spring', 'summer', 'autumn', 'winter'] as const;
const ALL: readonly Season[] = [0, 1, 2, 3], WARM: readonly Season[] = [0, 1, 2];

const g = (id: string, name: string, poses: GrowSpec['poses'], days: GrowSpec['days'], rest: Partial<GrowSpec> = {}): GrowSpec => ({ id, name, poses, days, grows: WARM, ...rest });

export const GROWTH: readonly GrowSpec[] = [
  g('GROW-001', 'English oak', ['sprouting acorn', 'seedling', 'sapling', 'young tree'], [20, 120, 360]),
  g('GROW-002', 'Silver birch', ['emerging seed', 'seedling', 'sapling', 'young white bark tree'], [14, 90, 270]),
  g('GROW-003', 'Weeping willow', ['rooting cutting', 'leafy cutting', 'sapling', 'young drooping tree'], [10, 60, 200]),
  g('GROW-004', 'Scots pine', ['germinating pine seed', 'needle seedling', 'sapling', 'young tree'], [20, 140, 400], { grows: ALL }),
  g('GROW-005', 'Hazel', ['sprouting hazelnut', 'seedling', 'leafy shrub', 'nut bearing shrub'], [20, 100, 240], { harvest: { pose: 3, regrow: 60 } }),
  g('GROW-006', 'Blackberry', ['new cane', 'leafy cane', 'white flowers', 'ripe black berries'], [10, 30, 60], { harvest: { pose: 3, regrow: 30 } }),
  g('GROW-007', 'Hawthorn', ['seedling', 'sapling', 'white blossoms', 'red haws'], [40, 120, 220], { harvest: { pose: 3, regrow: 90 } }),
  g('GROW-008', 'Elder', ['sapling', 'leafy bush', 'cream flowers', 'black berries'], [30, 70, 110], { harvest: { pose: 3, regrow: 60 } }),
  g('GROW-009', 'Greater reedmace', ['sprout', 'blade cluster', 'green spike', 'brown reed head'], [7, 25, 55], { species: 'reedmace', stages: [null, null, 0, 2] }),
  g('GROW-010', 'Yellow flag iris', ['shoot', 'sword leaves', 'yellow bud', 'yellow bloom'], [8, 25, 45], { species: 'yellow_flag_iris', stages: [null, null, 0, 1] }),
  g('GROW-011', 'White water lily', ['rolled pad', 'open pad', 'bud with pad', 'white bloom'], [6, 20, 40], { species: 'white_water_lily', stages: [null, null, 0, 1] }),
  g('GROW-012', 'Marsh marigold', ['sprout', 'round leaves', 'buds', 'gold flowers'], [8, 20, 35]),
  g('GROW-013', 'Bluebell', ['green spike', 'leaves', 'buds', 'blue bells'], [7, 18, 30], { species: 'bluebell', stages: [null, null, 0, 1] }),
  g('GROW-014', 'Foxglove', ['sprout', 'leaf rosette', 'flower stalk', 'pink bell flowers'], [8, 40, 80], { harvest: { pose: 3, regrow: 50 } }),
  g('GROW-015', 'Dandelion', ['rosette', 'yellow flower', 'white seed head', 'bare stem'], [6, 14, 22], { harvest: { pose: 2, regrow: 20 } }),
  g('GROW-016', 'Bracken', ['fiddlehead', 'unfurling frond', 'green frond', 'brown frond'], [7, 20, 90], { species: 'bracken', stages: [null, null, 1, 2] }),
];
const BY = new Map(GROWTH.map(s => [s.id, s]));
export const growSpec = (id: string) => BY.get(id);

/** What a save keeps of one plant: planting day, the age it had banked when growth last paused, and the day it was last picked. */
export interface GrowState { /** the calendar day it was planted */ planted: number; /** days of growing already counted (growth stops out of season: see `ageAt`) */ age: number; /** the day the counted age is up to */ settled: number; /** the day of the last harvest, if any */ picked?: number }
export const plant = (day: number): GrowState => ({ planted: day, age: 0, settled: day });

/** the season of a calendar day: 91-day quarters from spring (a year is 364 days) */
export const seasonOf = (day: number): Season => ((Math.floor((((day % 364) + 364) % 364) / 91)) % 4) as Season;

/** The plant's age at `day`: whole days since `settled`, counted only in the seasons it grows in. Bounded work: at most one year at a time, then the rest by whole years. */
export function ageAt(spec: GrowSpec, s: GrowState, day: number): number {
  if (day <= s.settled) return s.age;
  let n = 0, d = s.settled;
  const span = day - s.settled, years = Math.floor(span / 364);
  n += years * 364 * (spec.grows.length / 4);   // (every whole year grows the same number of days)
  d += years * 364;
  for (; d < day; d++) if (spec.grows.includes(seasonOf(d))) n++;
  return s.age + n;
}
/** the pose (0..3) of the plant at `day`: the table's day thresholds, nothing else */
export const poseAt = (spec: GrowSpec, s: GrowState, day: number): 0 | 1 | 2 | 3 => { const a = ageAt(spec, s, day); return (a >= spec.days[2] ? 3 : a >= spec.days[1] ? 2 : a >= spec.days[0] ? 1 : 0); };
/** the generator's look for the pose, when the table has one */
export const stageOf = (spec: GrowSpec, pose: 0 | 1 | 2 | 3): Stage | null => spec.stages?.[pose] ?? null;
/** whether it can be picked now: the harvest pose, and not picked within `regrow` days */
export const harvestReady = (spec: GrowSpec, s: GrowState, day: number): boolean => !!spec.harvest && poseAt(spec, s, day) === spec.harvest.pose && (s.picked === undefined || day - s.picked >= spec.harvest.regrow);
/** Picks the plant. Returns the new state and whether anything was picked: asking again on the same state (a reload, a double tap) picks nothing and rewards nothing. */
export function harvest(spec: GrowSpec, s: GrowState, day: number): { state: GrowState; got: boolean } {
  if (!harvestReady(spec, s, day)) return { state: s, got: false };
  return { state: { ...s, age: ageAt(spec, s, day), settled: day, picked: day }, got: true };
}

const int = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : null);
const DAY_MAX = 1e7;

/** Valid growth records from anything saved: only known species, whole numbers in range, `settled` never before `planted`; anything else is dropped. */
export function sanitizeGrowth(raw: unknown): Record<string, GrowState> {
  const out: Record<string, GrowState> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const o = v as Record<string, unknown> | null;
    if (!BY.has(id) || !o || typeof o !== 'object') continue;
    const planted = int(o.planted, 0, DAY_MAX), age = int(o.age, 0, DAY_MAX), settled = int(o.settled, 0, DAY_MAX), picked = int(o.picked, 0, DAY_MAX);
    if (planted === null || age === null || settled === null || settled < planted) continue;
    out[id] = { planted, age, settled, ...(picked !== null ? { picked } : {}) };
  }
  return out;
}

/** Settles every plant up to `day` (on opening the app): the age counted so far moves on. A plant already settled to that day keeps its record, and when nothing changes the same object comes back. */
export function settleGrowth(g: Record<string, GrowState>, day: number): Record<string, GrowState> {
  let changed = false;
  const out: Record<string, GrowState> = {};
  for (const [id, s] of Object.entries(g)) {
    const spec = BY.get(id);
    if (!spec || day <= s.settled) { out[id] = s; continue; }
    out[id] = { ...s, age: ageAt(spec, s, day), settled: day }; changed = true;
  }
  return changed ? out : g;
}

/** The calendar day a moment falls on (whole days since 1970 in the player's own timezone, so a day turns at their midnight). */
export const calendarDay = (now: number, tzOffsetMinutes = new Date(now).getTimezoneOffset()) => Math.floor((now - tzOffsetMinutes * 60000) / 86400000);

/** Two devices' records of the same plants: for each, the one settled more recently (it counted more days), with the later harvest of the two, so a pick is never undone and never counted twice. */
export function mergeGrowth(a: Record<string, GrowState>, b: Record<string, GrowState>): Record<string, GrowState> {
  const out: Record<string, GrowState> = { ...a };
  for (const [id, y] of Object.entries(b)) {
    const x = out[id];
    if (!x) { out[id] = y; continue; }
    const base = y.settled > x.settled ? y : x, picked = Math.max(x.picked ?? -1, y.picked ?? -1);
    out[id] = { planted: base.planted, age: base.age, settled: base.settled, ...(picked >= 0 ? { picked } : {}) };
  }
  return out;
}
