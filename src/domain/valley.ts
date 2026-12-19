/**
 * Bóbr's valley: the pen is the whole Long Vale (domain/vale.ts), a loop of its 16 regions that he walks through. Positions along it are in
 * pen widths (the walker's own unit, domain/wander.ts): each region is REGION_PW long and the loop VALLEY_PW. Its far ranges and landscape
 * (public/assets/vale) slide at the Vale's own plane speeds; its ground takes each region's colour; its wild flora is the Vale's natural layout
 * (public/assets/vale/valley.json, made by scripts/build-catalog.mjs); and what is built there (/build) is kept in the save.
 */
import { type Field, mergeField, sanitizeField } from './fieldNotes';
import { ITEM_IDS, type ItemId } from './bobr';
import { VALE_REGION_COUNT } from './vale';

/** pen widths along one region, and along the whole loop */
export const REGION_PW = 8;
export const VALLEY_PW = REGION_PW * VALE_REGION_COUNT;
/** the Vale's own pixels along the ground in one pen width (a region is 2048 of them) */
export const VALE_PX_PER_PW = 2048 / REGION_PW;
/** how many of its own pixels the landscape and the far ranges slide by in one pen width (the Vale's planes move at a half and a quarter of the ground's speed) */
export const LAND_PX_PER_PW = VALE_PX_PER_PW / 2, RANGES_PX_PER_PW = VALE_PX_PER_PW / 4;
/** how wide each region's pictures are, in their pixels (vale.json): the landscape and the ranges */
export const LAND_TILE = 1024, RANGES_TILE = 512;

/** a position on the loop, 0..VALLEY_PW */
export const wrapValley = (x: number) => ((x % VALLEY_PW) + VALLEY_PW) % VALLEY_PW;
/** how far `x` is from `from`, the short way round the loop (signed, -VALLEY_PW/2..VALLEY_PW/2) */
export const valleyDelta = (x: number, from: number) => wrapValley(x - from + VALLEY_PW / 2) - VALLEY_PW / 2;
/** which region a position is in (0..15) and how far across it (0..1) */
export function regionAt(x: number): { region: number; across: number } {
  const w = wrapValley(x) / REGION_PW, region = Math.min(VALE_REGION_COUNT - 1, Math.floor(w));
  return { region, across: w - region };
}
/** where a region starts, and its middle */
export const regionStart = (r: number) => r * REGION_PW;
export const regionMiddle = (r: number) => r * REGION_PW + REGION_PW / 2;

/** The regions where the pen's own oaks and Floralite plants grow: Meadow, Forest, Lakes, Wetlands and Autumn Woods. */
export const GREEN_REGIONS: readonly number[] = [5, 6, 7, 8, 9];
/** how far before and after a border things fade in or out (pen widths) */
const FADE = 0.5;
/** how much a region-wide quality shows at `x`, from each region's value, eased across the borders (FADE either side) */
function across(x: number, value: (r: number) => number): number {
  const { region, across: a } = regionAt(x), at = a * REGION_PW, here = value(region);
  if (at < FADE) { const prev = value((region + VALE_REGION_COUNT - 1) % VALE_REGION_COUNT); return prev + (here - prev) * (0.5 + at / (2 * FADE)); }
  if (at > REGION_PW - FADE) { const next = value((region + 1) % VALE_REGION_COUNT); return here + (next - here) * (0.5 - (REGION_PW - at) / (2 * FADE)); }
  return here;
}
/** 1 where the pen's oaks and plants grow, 0 where they do not, in between near a border */
export const greenAt = (x: number) => across(x, r => (GREEN_REGIONS.includes(r) ? 1 : 0));

/**
 * Each region's ground: the meadow's grass is coloured towards this (rgb, a multiplier of its brightness) by `strength` (0: the meadow as it is).
 * Sand, dunes, red rock, dry grass, heath, snow and ice; the green regions keep their grass.
 */
export const GROUND: readonly (readonly [r: number, g: number, b: number, strength: number])[] = [
  [1.3, 1.08, 0.82, 0.6],    // West Ocean: the pier's planks
  [1.75, 1.5, 1.05, 0.75],   // Palm Beach: sand
  [1.85, 1.38, 0.8, 0.8],    // Desert: dunes
  [1.85, 1.02, 0.72, 0.75],  // Red Canyon
  [1.65, 1.38, 0.7, 0.65],   // Savanna: dry grass
  [1, 1, 1, 0],              // Meadow
  [0.82, 1.06, 0.82, 0.25],  // Forest: darker, mossy
  [1, 1, 1, 0],              // Lakes
  [0.92, 1.12, 1.0, 0.3],    // Wetlands: fen
  [1.65, 1.08, 0.58, 0.5],   // Autumn Woods: fallen leaves
  [0.78, 1.02, 0.96, 0.35],  // Taiga: needles
  [1.28, 0.96, 1.22, 0.4],   // Highlands: heather
  [1.38, 1.18, 1.02, 0.5],   // Tundra: bare earth
  [1.95, 2.05, 2.25, 0.85],  // Ice Fields
  [1.75, 1.85, 2.05, 0.7],   // Fjords: snow
  [1.3, 1.08, 0.82, 0.6],    // East Ocean: the pier again
];
/** the ground's colour at `x` (eased across borders): [r, g, b, strength] */
export function groundAt(x: number): [number, number, number, number] {
  return [0, 1, 2, 3].map(k => across(x, r => GROUND[r][k])) as [number, number, number, number];
}
/** The same for the page's own pictures (no WebGL): a CSS filter that comes near it. */
export function groundFilter(x: number): string {
  const [r, g, b, s] = groundAt(x);
  if (s < 0.02) return 'none';
  const warm = Math.max(0, r - b) * s, cold = Math.max(0, b - r) * s, light = ((r + g + b) / 3 - 1) * s;
  return `sepia(${(warm * 0.9).toFixed(2)}) saturate(${(1 + warm * 0.4 - cold * 2).toFixed(2)}) hue-rotate(${(-warm * 12 + cold * 60).toFixed(0)}deg) brightness(${(1 + light * 0.55).toFixed(2)})`;
}

/** One thing in the valley's wild flora: where (pen widths along the loop), how far forward (depth 0 far .. 1 near), which catalog entry, mirrored. */
export type Flora = readonly [x: number, depth: number, entry: string, flip: number];
/** One of the Vale's named stops (a site and its name, as the generator names them). */
export interface ValleyStop { x: number; type: string; name: string; region: number }
export interface ValleyLayout { seed: string; flora: Flora[]; stops: ValleyStop[] }

// ---- what is built there, in the save
/** Something built in the valley: which catalog entry, where (pen widths, 0..VALLEY_PW) and how far forward (0..1), and what was paid (all of it comes back when it is taken away). */
export interface Built { id: string; entry: string; x: number; depth: number; flip?: boolean; paid: Partial<Record<ItemId, number>>; at: number }
export interface ColonySave {
  at: number;
  visit: number;
  food: number[];
  hunger: number[];
  dig: number;
  /** passages the burrowers have dug, 0..3 (see warrenWorks) */
  warren?: number;
  family?: { parent: string; age: number };
  /** how many times the burrow was left and taken over by another family */
  moved?: number;
  /** food the parents have stored in the dug larder, 0..4 */
  larder?: number;
  /** the species that left when the burrow was taken over */
  left?: string;
}
export type Colonies = Record<number, ColonySave>;
/** Something placed inside an entrance's room: its catalog entry, and where its foot stands (pixels from the room's middle; from the floor line, down is positive). */
export interface Furnishing { id: string; entry: string; x: number; y: number; flip?: true; at: number }
/** the rooms' furnishings, by the chunk the entrance stands in */
export type Rooms = Record<number, Furnishing[]>
export const MAX_FURNISHINGS = 60;
/** a house has a main room, an attic or loft, and a cellar: the room key is the chunk plus a block of chunks per level */
export const ROOM_LEVELS = 3;
export const roomKey = (chunk: number, level: number) => chunk + level * VALLEY_PW;
export const roomChunk = (key: number) => key % VALLEY_PW;
export const roomLevel = (key: number) => Math.floor(key / VALLEY_PW);
export interface DigEdit { x: number; y: number; tool: number }
export type Excavations = Record<number, { at: number; edits: DigEdit[] }>;
export const MAX_DIG_EDITS = 128;
export function validDig(e: unknown): e is DigEdit {
  if (!isObj(e)) return false;
  const {x,y,tool} = e;
  return typeof x === 'number' && typeof y === 'number' && typeof tool === 'number' &&
    [x,y,tool].every(Number.isInteger) && x >= 0 && x < VALE_PX_PER_PW && y >= 0 && y < 768 &&
    ((tool >= 1 && tool <= 18) || (tool >= 29 && tool <= 65));
}

/** `pos`: where Bóbr is; `trip`: goes up each time he is sent somewhere (the map), so an open pen moves him there */
export interface ValleySave {
  excavations?: Excavations;
  pos: number;
  trip: number;
  placed: Built[];
  colonies?: Colonies;
  rooms?: Rooms;
  /** the field notebook (domain/fieldNotes.ts) */
  field?: Field;
}

/** Keep the simulation out of saved state. A cohort seed, food, family and
 * excavation progress reconstruct each occupied section after eviction. */
export function sanitizeColonies(raw: unknown): Colonies {
  const out: Colonies = {};
  if (!isObj(raw)) return out;
  const valid = (v: unknown, max: number) => typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0;
  const levels = (v: unknown, n: number) => Array.isArray(v) ? v.slice(0, n).map((x) => valid(x, 1)) : [];
  for (let i = 0; i < VALLEY_PW; i++) {
    const item = raw[i];
    if (!isObj(item) || !Number.isSafeInteger(item.at)) continue;
    const f = item.family;
    const family = isObj(f) && typeof f.parent === 'string' && /^[a-z0-9-]{1,24}$/i.test(f.parent)
      ? { parent: f.parent, age: valid(f.age, 180) }
      : undefined;
    out[i] = {
      at: valid(item.at, Number.MAX_SAFE_INTEGER),
      visit: Math.floor(valid(item.visit, 100000)),
      food: levels(item.food, 3),
      hunger: levels(item.hunger, 16),
      dig: valid(item.dig, 1),
      ...(valid(item.warren, 3) ? { warren: valid(item.warren, 3) } : {}),
      ...(Math.floor(valid(item.moved, 99)) ? { moved: Math.floor(valid(item.moved, 99)) } : {}),
      ...(Math.floor(valid(item.larder, 4)) ? { larder: Math.floor(valid(item.larder, 4)) } : {}),
      ...(typeof item.left === 'string' && /^[a-z0-9-]{1,24}$/i.test(item.left) ? { left: item.left } : {}),
      ...(family ? { family } : {}),
    };
  }
  return out;
}
export const MAX_PLACED = 400;
/** the four rows things stand in, far to near: a placed thing's depth is one of these */
export const DEPTH_ROWS = [0.125, 0.375, 0.625, 0.875] as const;
/** Bóbr starts in the middle of the Meadow */
export const emptyValley = (): ValleySave => ({ pos: regionMiddle(5), trip: 0, placed: [] });
export const TOMBSTONE_KIND = 'valley';

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** a catalog entry's id: its shelf's prefix (v Vale, s studio, t Tales, lp1..lp5 Living Pen, sv2 Studio V2, w World, f Animals) and a name; anything else is not something that can be built */
const ENTRY_ID = /^(?:[vstwf]|lp\d|sv2)-[\w.-]{1,40}$/;
export function sanitizePaid(raw: unknown): Partial<Record<ItemId, number>> {
  if (!isObj(raw)) return {};
  const out: Partial<Record<ItemId, number>> = {};
  for (const id of ITEM_IDS) { const n = raw[id]; if (Number.isInteger(n) && (n as number) > 0) out[id] = Math.min(n as number, 999); }
  return out;
}
export function sanitizeRooms(raw: unknown): Rooms {
  const out: Rooms = {};
  if (!isObj(raw)) return out;
  const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;
  for (let i = 0; i < VALLEY_PW * ROOM_LEVELS; i++) {
    const list = raw[i], seen = new Set<string>();
    if (!Array.isArray(list)) continue;
    const items = list.flatMap((f): Furnishing[] => {
      if (!isObj(f) || typeof f.id !== 'string' || !f.id || f.id.length > 40 || seen.has(f.id)) return [];
      const x = num(f.x, -400, 400), y = num(f.y, -240, 160);
      if (typeof f.entry !== 'string' || !ENTRY_ID.test(f.entry) || x === null || y === null) return [];
      seen.add(f.id);
      return [{ id: f.id, entry: f.entry, x, y, ...(f.flip === true ? { flip: true as const } : {}), at: num(f.at, 0, Number.MAX_SAFE_INTEGER) ?? 0 }];
    }).slice(0, MAX_FURNISHINGS);
    if (items.length) out[i] = items;
  }
  return out;
}
export function sanitizeValley(raw: unknown): ValleySave {
  const d = emptyValley();
  if (!isObj(raw)) return d;
  const pos = typeof raw.pos === 'number' && Number.isFinite(raw.pos) ? wrapValley(raw.pos) : d.pos;
  const trip = Number.isInteger(raw.trip) && (raw.trip as number) >= 0 ? Math.min(raw.trip as number, 1e9) : 0;
  const seen = new Set<string>();
  const placed = (Array.isArray(raw.placed) ? raw.placed : []).flatMap((p): Built[] => {
    if (!isObj(p) || typeof p.id !== 'string' || !p.id || p.id.length > 40 || seen.has(p.id)) return [];
    if (typeof p.entry !== 'string' || !ENTRY_ID.test(p.entry)) return [];
    if (typeof p.x !== 'number' || !Number.isFinite(p.x) || typeof p.depth !== 'number' || !Number.isFinite(p.depth)) return [];
    seen.add(p.id);
    return [{ id: p.id, entry: p.entry, x: wrapValley(p.x), depth: Math.min(1, Math.max(0, p.depth)), ...(p.flip === true ? { flip: true } : {}), paid: sanitizePaid(p.paid), at: typeof p.at === 'number' && Number.isFinite(p.at) ? p.at : 0 }];
  }).slice(0, MAX_PLACED);
  const excavations: Excavations = {};
  if (isObj(raw.excavations)) for (let i = 0; i < VALLEY_PW; i++) {
    const v = raw.excavations[i];
    if (isObj(v) && typeof v.at === 'number' && Number.isSafeInteger(v.at) && Array.isArray(v.edits))
      excavations[i] = {at: v.at, edits: v.edits.slice(0, MAX_DIG_EDITS).filter(validDig).map(({x,y,tool}) => ({x,y,tool}))};
  }
  const colonies=sanitizeColonies(raw.colonies);
  const rooms = sanitizeRooms(raw.rooms), field = sanitizeField(raw.field);
  return { pos, trip, placed, ...(Object.keys(excavations).length ? { excavations } : {}), ...(Object.keys(field).length ? { field } : {}), ...(Object.keys(colonies).length?{colonies}:{}), ...(Object.keys(rooms).length ? { rooms } : {}) };
}
/** Two saves of the valley: where he is from `lead` (the side changed last); what is built on either side stays, unless it was taken away (`gone`: the ids with a tombstone). */
export function mergeValley(lead: ValleySave, other: ValleySave, gone: ReadonlySet<string>): ValleySave {
  const byId = new Map<string, Built>();
  for (const p of [...other.placed, ...lead.placed]) if (!gone.has(p.id)) { const m = byId.get(p.id); if (!m || p.at >= m.at) byId.set(p.id, p); }
  // Keep empty patches as tombstones when the final brush stroke is undone.
  const excavations = {...other.excavations};
  for (const [id, patch] of Object.entries(lead.excavations ?? {}))
    if (!excavations[+id] || patch.at >= excavations[+id].at) excavations[+id] = patch;
  const colonies={...other.colonies};
  for(const [key,entry] of Object.entries(lead.colonies??{})){
    if(!colonies[+key]||entry.at>=colonies[+key].at)colonies[+key]=entry;
  }
  const rooms: Rooms = {};
  for (const key of new Set([...Object.keys(other.rooms ?? {}), ...Object.keys(lead.rooms ?? {})])) {
    const byFurn = new Map<string, Furnishing>();
    for (const f of [...(other.rooms?.[+key] ?? []), ...(lead.rooms?.[+key] ?? [])]) { const m = byFurn.get(f.id); if (!m || f.at >= m.at) byFurn.set(f.id, f); }
    rooms[+key] = [...byFurn.values()].sort((a, b) => a.at - b.at).slice(-MAX_FURNISHINGS);
  }
  const field = mergeField(other.field, lead.field);
  return { ...lead, ...(Object.keys(excavations).length ? { excavations } : {}), ...(Object.keys(field).length ? { field } : {}),...(Object.keys(colonies).length?{colonies}:{}), ...(Object.keys(rooms).length ? { rooms } : {}), placed: [...byId.values()].sort((a, b) => a.at - b.at).slice(-MAX_PLACED) };
}
/** what a cost needs from the bag that is not there (an empty object: it can be paid) */
export function shortOf(cost: Partial<Record<ItemId, number>>, inventory: Record<string, number>): Partial<Record<ItemId, number>> {
  const out: Partial<Record<ItemId, number>> = {};
  for (const id of ITEM_IDS) { const n = cost[id] ?? 0, have = inventory[id] ?? 0; if (n > have) out[id] = n - have; }
  return out;
}

let layout: Promise<ValleyLayout> | null = null;
/** the valley's wild flora and stops, fetched once */
export function loadValleyLayout(): Promise<ValleyLayout> {
  layout ??= fetch('/assets/vale/valley.json').then(r => r.json() as Promise<ValleyLayout>).catch(e => { layout = null; throw e; });
  return layout;
}
