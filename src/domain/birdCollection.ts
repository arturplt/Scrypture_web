/**
 * The birds a player has caught (tapped in Bóbr's pen or on the intro screen): how many times each of the 120 species. Pure, so saves can be checked and merged.
 * A caught species turns up less often, so the missing ones come to meet you.
 */
import { BIRDS, GROUPS, type BirdSpecies, type GroupName } from './birds';

/** species id -> times caught (only species that were caught are listed) */
export type BirdBook = Record<string, number>;

const KNOWN = new Set(BIRDS.map(b => b.id));
const CAP = 9999;

/** How common a group is before anything is caught: the garden and the fields are everywhere, the hunters and the open sea are seen less. */
export const GROUP_COMMONNESS: Record<GroupName, number> = {
  garden: 1.3, thrushes: 1.1, finches: 1.1, woods: 0.9, crows: 1, pigeons: 1.1, meadows: 1, aerial: 0.9, water: 1, marsh: 0.8, waders: 0.8, raptors: 0.6, owls: 0.55, moor: 0.7, gulls: 0.9, seabirds: 0.6,
};

export const caughtCount = (book: BirdBook) => BIRDS.filter(b => (book[b.id] ?? 0) > 0).length;
export const isCaught = (book: BirdBook, id: string) => (book[id] ?? 0) > 0;
export const missing = (book: BirdBook) => BIRDS.filter(b => !isCaught(book, b.id));

/** The book with one more catch of this species (unknown ids change nothing). */
export function catchBird(book: BirdBook, id: string): BirdBook {
  if (!KNOWN.has(id)) return book;
  return { ...book, [id]: Math.min(CAP, (book[id] ?? 0) + 1) };
}

/** How likely a species is to show up: never zero, and a quarter as likely after the first catch, then less with each. */
export const spawnWeight = (book: BirdBook, id: string) => {
  const b = BIRDS.find(x => x.id === id);
  return (b ? GROUP_COMMONNESS[b.group] : 1) / (1 + 3 * (book[id] ?? 0));
};

/** A species chosen by weight (`rnd`: 0..1). `not`: species to leave out when it can (those already in the pen). `from`: only these species (the default is all). */
export function pickSpecies(book: BirdBook, rnd: () => number = Math.random, not: readonly string[] = [], from: readonly BirdSpecies[] = BIRDS): BirdSpecies {
  const pool = from.filter(b => !not.includes(b.id));
  const list = pool.length ? pool : from;
  const w = list.map(b => spawnWeight(book, b.id));
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) { r -= w[i]; if (r < 0) return list[i]; }
  return list[list.length - 1];
}

/** Caught and total of each group. */
export const byGroup = (book: BirdBook) => GROUPS.map(g => {
  const all = BIRDS.filter(b => b.group === g);
  return { group: g, caught: all.filter(b => isCaught(book, b.id)).length, total: all.length };
});

/** A saved book made safe: only known species, whole counts of 1..CAP. */
export const sanitizeBirds = (raw: unknown): BirdBook => {
  const out: BirdBook = {};
  if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
    for (const id of KNOWN) { const v = (raw as Record<string, unknown>)[id]; if (typeof v === 'number' && Number.isFinite(v) && v >= 1) out[id] = Math.min(CAP, Math.floor(v)); }
  }
  return out;
};

/** Two devices' books: the higher count of each (they only go up). */
export const mergeBirds = (a: BirdBook | undefined, b: BirdBook | undefined): BirdBook => {
  const out: BirdBook = {};
  for (const id of KNOWN) { const v = Math.max(a?.[id] ?? 0, b?.[id] ?? 0); if (v > 0) out[id] = v; }
  return out;
};
