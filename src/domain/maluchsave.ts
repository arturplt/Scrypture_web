import { cleanDraft, type Draft } from '../maluch/editor';
import { CARS, CAR_IDS, carDef } from '../maluch/cars';
import { cleanCount } from './progress';

/** Maluchrite save: the best time of every level finished, in milliseconds. A level opens when the one before it has a time. */
export const MALUCH_LEVELS = 10;
/** Raise when the levels are redrawn: older times and recordings are for other roads. The levels they had opened stay open. */
export const MALUCH_REV = 2;
export const MALUCH_MAX_CUSTOM = 20, MALUCH_NAME = 24;
/** A level drawn in the editor. `at` is when its map or name last changed; `ms` and `run` are the best on this map. */
export interface MaluchCustom { id: string; name: string; map: Draft; at: number; ms?: number; run?: string; build?: string }
export interface MaluchGhost { ms: number; run: string; /** the upgrades it was driven with */ build?: string }
/** `ghost`: the fastest run of a level that was recorded (see maluch/replay). */
export interface MaluchSave { /** the highest reached in the half pipe, metres to a tenth */ pipe: number; rev: number; /** levels finished on earlier road layouts */ opened: number; best: Record<number, number>; ghost: Record<number, MaluchGhost>; /** the furthest in hill mode, metres */ far: number;
  /** coins ever earned (what is left to spend is this less the price of what is owned), upgrade levels, and wheels */
  earned: number; build: Record<MaluchPart, number>; wheels: string[]; wheel: string; /** cars owned (the Maluch always) and the one driven */ cars: string[]; car: string; custom: MaluchCustom[]; /** ids of deleted levels, so they stay deleted */ removed: string[] }
export const emptyMaluchSave = (): MaluchSave => ({ pipe: 0, rev: MALUCH_REV, opened: 0, best: {}, ghost: {}, far: 0, earned: 0, build: { engine: 0, tyres: 0, suspension: 0, tank: 0, boost: 0, cage: 0 }, wheels: ['silver_steel'], wheel: 'silver_steel', cars: ['maluch'], car: 'maluch', custom: [], removed: [] });

export type MaluchPart = 'engine' | 'tyres' | 'suspension' | 'tank' | 'boost' | 'cage';
export const MALUCH_PRICES: Record<MaluchPart, readonly number[]> = { engine: [60, 150, 300], tyres: [60, 150, 300], suspension: [60, 150, 300], tank: [50, 120, 250], boost: [120, 200, 350], cage: [250, 400, 600] };
export const MALUCH_WHEELS = [{ id: 'silver_steel', price: 0 }, { id: 'silver_multispoke', price: 80 }, { id: 'silver_three_spoke', price: 120 }, { id: 'gold_multispoke', price: 400 }] as const;
/** Coins for finishing a level for the first time, for beating its time, and for each so many metres of a hill run. */
export const COINS_FIRST = 50, COINS_FASTER = 10, METRES_PER_COIN = 5;

const spent = (s: MaluchSave) => (Object.keys(MALUCH_PRICES) as MaluchPart[]).reduce((n, p) => n + MALUCH_PRICES[p].slice(0, s.build[p]).reduce((a, b) => a + b, 0), 0)
  + MALUCH_WHEELS.filter(w => s.wheels.includes(w.id)).reduce((n, w) => n + w.price, 0)
  + CARS.filter(c => s.cars.includes(c.id)).reduce((n, c) => n + c.price, 0);
export const maluchCoins = (s: MaluchSave) => Math.max(0, s.earned - spent(s));

export function earnMaluch(s: MaluchSave, coins: number): MaluchSave {
  const n = cleanCount(coins);
  return n > 0 ? { ...s, earned: Math.min(1e9, s.earned + n) } : s;
}
/** The next level of a part, if there is one and it can be paid for. */
export function buyMaluchPart(s: MaluchSave, part: MaluchPart): MaluchSave {
  const price = MALUCH_PRICES[part]?.[s.build[part]];
  return price !== undefined && maluchCoins(s) >= price ? { ...s, build: { ...s.build, [part]: s.build[part] + 1 } } : s;
}
/** Fit a wheel, buying it first if need be. */
export function pickMaluchWheel(s: MaluchSave, id: string): MaluchSave {
  const wheel = MALUCH_WHEELS.find(w => w.id === id);
  if (!wheel || s.wheel === id) return s;
  if (s.wheels.includes(id)) return { ...s, wheel: id };
  return maluchCoins(s) >= wheel.price ? { ...s, wheels: [...s.wheels, id], wheel: id } : s;
}
/** Drive another car, buying it first if need be. */
export function pickMaluchCar(s: MaluchSave, id: string): MaluchSave {
  if (!CAR_IDS.includes(id) || s.car === id) return s;
  if (s.cars.includes(id)) return { ...s, car: id };
  return maluchCoins(s) >= carDef(id).price ? { ...s, cars: [...s.cars, id], car: id } : s;
}
const MAX_RUN = 8000, RUN_RE = /^\+?[0-9a-v][0-9a-z]+(,\+?[0-9a-v][0-9a-z]+)*$/, BUILD_RE = /^[0-3]{5,6}[a-e]?$/;

const ID_RE = /^[a-z0-9-]{1,40}$/;
export function cleanMaluchCustom(raw: unknown): MaluchCustom | null {
  const r = raw as Partial<MaluchCustom> | null | undefined, map = cleanDraft(r?.map);
  if (!r || !map || typeof r.id !== 'string' || !ID_RE.test(r.id)) return null;
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, MALUCH_NAME) : '';
  if (!name) return null;
  const level: MaluchCustom = { id: r.id, name, map, at: cleanCount(r.at ?? 0) };
  return timed(level, r.ms, r.run, r.build);
}
/** The level with this time taken into account: it is kept if it is the best yet, along with its recording. */
function timed(level: MaluchCustom, ms: unknown, run?: string, build?: string): MaluchCustom {
  const time = cleanCount(ms as number);
  if (time <= 0 || time >= (level.ms ?? Infinity)) return level;
  const { run: _run, build: _build, ...rest } = level;
  const record = typeof run === 'string' && run.length <= MAX_RUN && RUN_RE.test(run);
  return { ...rest, ms: time, ...(record ? { run, ...(build && BUILD_RE.test(build) ? { build } : {}) } : {}) };
}
const sameMap = (a: MaluchCustom, b: MaluchCustom) => JSON.stringify(a.map) === JSON.stringify(b.map);

/** Save a new level or a changed one. The time stays only while the map is the same. */
export function saveMaluchCustom(s: MaluchSave, id: string, name: string, map: Draft, at: number): MaluchSave {
  const old = s.custom.find(c => c.id === id), next = cleanMaluchCustom({ id, name, map, at });
  if (!next || s.removed.includes(id) || (!old && s.custom.length >= MALUCH_MAX_CUSTOM)) return s;
  const kept = old && sameMap(old, next) ? timed(next, old.ms, old.run, old.build) : next;
  return { ...s, custom: old ? s.custom.map(c => (c.id === id ? kept : c)) : [...s.custom, kept] };
}
export function deleteMaluchCustom(s: MaluchSave, id: string): MaluchSave {
  return s.custom.some(c => c.id === id) ? { ...s, custom: s.custom.filter(c => c.id !== id), removed: [...s.removed, id].slice(-100) } : s;
}
export function applyMaluchCustom(s: MaluchSave, id: string, ms: number, run?: string, build?: string): MaluchSave {
  const old = s.custom.find(c => c.id === id), next = old && timed(old, ms, run, build);
  return old && next !== old ? { ...s, custom: s.custom.map(c => (c.id === id ? next! : c)) } : s;
}
/** Newest edit of each level wins, removals stick, and two times on the same map give the faster. */
function mergeCustom(a: MaluchSave, b: MaluchSave): Pick<MaluchSave, 'custom' | 'removed'> {
  const removed = [...new Set([...a.removed, ...b.removed])].slice(-100), byId = new Map<string, MaluchCustom>();
  for (const c of [...a.custom, ...b.custom]) {
    const had = byId.get(c.id);
    if (removed.includes(c.id)) continue;
    if (!had) { byId.set(c.id, c); continue; }
    const [newer, older] = c.at > had.at ? [c, had] : [had, c];
    byId.set(c.id, sameMap(newer, older) ? timed(newer, older.ms, older.run, older.build) : newer);
  }
  return { custom: [...byId.values()].slice(0, MALUCH_MAX_CUSTOM), removed };
}

/** The highest level that can be started. */
export function maluchOpen(s: MaluchSave): number {
  let n = Math.min(MALUCH_LEVELS, s.opened + 1);
  while (n < MALUCH_LEVELS && s.best[n] !== undefined) n++;
  return n;
}

export function applyMaluchPipe(s: MaluchSave, metres: number): MaluchSave {
  const pipe = typeof metres === 'number' && metres > 0 ? Math.min(1000, Math.round(metres * 10) / 10) : 0;
  return pipe > s.pipe ? { ...s, pipe } : s;
}

export function applyMaluchFar(s: MaluchSave, metres: number): MaluchSave {
  const far = Math.min(1e6, cleanCount(metres));
  return far > s.far ? { ...s, far } : s;
}

/** A level was finished in `ms`; `run` is its recording. */
export function applyMaluch(s: MaluchSave, level: number, ms: number, run?: string, build?: string): MaluchSave {
  const time = cleanCount(ms);
  if (!Number.isInteger(level) || level < 1 || level > MALUCH_LEVELS || time <= 0) return s;
  const faster = time < (s.best[level] ?? Infinity);
  const record = typeof run === 'string' && run.length <= MAX_RUN && RUN_RE.test(run) && time < (s.ghost[level]?.ms ?? Infinity);
  if (!faster && !record) return s;
  return { ...s, best: faster ? { ...s.best, [level]: time } : s.best, ghost: record ? { ...s.ghost, [level]: { ms: time, run, ...(build && BUILD_RE.test(build) ? { build } : {}) } } : s.ghost };
}

const entries = (v: unknown) => (typeof v === 'object' && v !== null ? Object.entries(v) : []);
export function sanitizeMaluchSave(raw: unknown): MaluchSave {
  const r = raw as Partial<MaluchSave> | null | undefined;
  let s = applyMaluchPipe(applyMaluchFar(emptyMaluchSave(), r?.far as number), r?.pipe as number);
  for (const [k, v] of entries(r?.best)) s = applyMaluch(s, Number(k), v as number);
  const old = r !== null && typeof r === 'object' && r.rev !== MALUCH_REV, finished = Object.keys(s.best).length;
  if (old) s = { ...s, best: {} };
  s.opened = Math.min(MALUCH_LEVELS, Math.max(old ? finished : 0, cleanCount(r?.opened ?? 0)));
  for (const [k, v] of old ? [] : entries(r?.ghost)) { const g = v as MaluchGhost | null; if (g) s = applyMaluch(s, Number(k), g.ms, g.run, g.build); }
  for (const p of Object.keys(s.build) as MaluchPart[]) s.build[p] = Math.min(MALUCH_PRICES[p].length, cleanCount(r?.build?.[p] ?? 0));
  const owned = Array.isArray(r?.wheels) ? r.wheels : [];
  s.wheels = MALUCH_WHEELS.map(w => w.id as string).filter(id => id === 'silver_steel' || owned.includes(id));
  s.wheel = typeof r?.wheel === 'string' && s.wheels.includes(r.wheel) ? r.wheel : 'silver_steel';
  const cars = Array.isArray(r?.cars) ? r.cars : [];
  s.cars = CAR_IDS.filter(id => id === 'maluch' || cars.includes(id));
  s.car = typeof r?.car === 'string' && s.cars.includes(r.car) ? r.car : 'maluch';
  s.removed = (Array.isArray(r?.removed) ? r.removed : []).filter((x): x is string => typeof x === 'string' && ID_RE.test(x)).slice(-100);
  s.custom = (Array.isArray(r?.custom) ? r.custom : []).map(cleanMaluchCustom).filter((c): c is MaluchCustom => !!c && !s.removed.includes(c.id)).slice(0, MALUCH_MAX_CUSTOM);
  // times set before there were coins still pay for their levels
  s.earned = Math.max(Math.min(1e9, cleanCount(r?.earned ?? 0)), COINS_FIRST * finished);
  return s;
}

/** Two devices: the faster time and the faster recording of each level. */
export function mergeMaluchSave(a: MaluchSave, b: MaluchSave): MaluchSave {
  let s = applyMaluchPipe(applyMaluchFar(a, b.far), b.pipe);
  for (const [k, v] of Object.entries(b.best)) s = applyMaluch(s, Number(k), v);
  for (const [k, g] of Object.entries(b.ghost)) s = applyMaluch(s, Number(k), g.ms, g.run, g.build);
  const build = { ...a.build };
  for (const p of Object.keys(build) as MaluchPart[]) build[p] = Math.max(a.build[p], b.build[p]);
  const wheels = [...new Set([...a.wheels, ...b.wheels])], cars = CAR_IDS.filter(id => a.cars.includes(id) || b.cars.includes(id));
  return { ...s, cars, opened: Math.max(a.opened, b.opened), earned: Math.max(a.earned, b.earned), build, wheels, ...mergeCustom(a, b) };
}
