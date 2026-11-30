import { canon } from './check';
import type { Country } from './geo';
import { rngFrom, int } from './rng';

/** Category Chain: each answer must relate to the one before and may be used only once. */
export type ChainKind = 'borders' | 'letters';
export type ChainError = 'unknown' | 'unrelated' | 'used';

export type Step<T> = { ok: T; error?: undefined } | { ok?: undefined; error: ChainError };

/** Next country in a border chain: it must border the last one, and not have been named. */
export function borderStep(index: Map<string, Country>, byId: Map<string, Country>, prev: Country, input: string, used: ReadonlySet<string>): Step<Country> {
  const c = index.get(canon(input));
  if (!c) return { error: 'unknown' };
  if (used.has(c.id)) return { error: 'used' };
  return prev.nb.includes(c.id) && byId.has(c.id) ? { ok: c } : { error: 'unrelated' };
}
/** Countries that could still follow `prev`. */
export const borderMoves = (byId: Map<string, Country>, prev: Country, used: ReadonlySet<string>): Country[] => prev.nb.filter(i => !used.has(i)).map(i => byId.get(i)!).filter(Boolean);

/** Next word in a last-letter chain: a word from the list that starts with the last letter of the previous one. */
export function letterStep(all: ReadonlySet<string>, prev: string, input: string, used: ReadonlySet<string>): Step<string> {
  const w = canon(input);
  if (!/^[a-z]{3,}$/.test(w) || !all.has(w)) return { error: 'unknown' };
  if (used.has(w)) return { error: 'used' };
  return w[0] === prev[prev.length - 1] ? { ok: w } : { error: 'unrelated' };
}

/** A seeded starting point: a country with several neighbours (well known first), or a common five-letter word that does not end in an awkward letter. */
export function startCountry(countries: readonly Country[], seed: string): Country {
  const pool = [...countries].sort((a, b) => b.pop - a.pop).slice(0, 90).filter(c => c.nb.length >= 3);
  return pool[int(rngFrom(seed), 0, pool.length - 1)];
}
export function startWord(common: readonly string[], seed: string): string {
  const pool = common.filter(w => w.length === 5 && !/[qxzjv]$/.test(w));
  return pool[int(rngFrom(seed), 0, pool.length - 1)];
}
