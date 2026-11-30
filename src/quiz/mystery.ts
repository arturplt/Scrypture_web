import { canon } from './check';
import { CONTINENT_NAMES, type Country } from './geo';
import { int, rngFrom } from './rng';

/** Mystery Answer: clues about a country, from vague to specific. The earlier you guess it, the more it is worth. */
export const CLUE_POINTS = [100, 80, 60, 40, 25, 10];
export type Clue = { kind: 'text'; text: string } | { kind: 'flag'; id: string };

const round2 = (n: number) => (n >= 1e6 ? `${Math.round(n / 1e5) / 10} million` : n >= 1e3 ? `${Math.round(n / 100) / 10} thousand` : String(n));

export function clues(c: Country, byId: Map<string, Country>): Clue[] {
  const t = (text: string): Clue => ({ kind: 'text', text });
  const cap = c.capAmb || !c.capital ? null : c.capital;
  // neighbours whose names contain this country's own name (Niger and Nigeria, the two Congos, the Guineas) would give it away
  const nbs = c.nb.map(i => byId.get(i)!.name).filter(n => !n.toLowerCase().includes(c.name.toLowerCase()));
  return [
    c.contAmb ? t(`Its name has ${c.name.replace(/[^A-Za-z]/g, '').length} letters.`) : t(`It is in ${CONTINENT_NAMES[c.cont]}.`),
    t(c.nb.length === 0 ? 'It has no land neighbours: it is an island nation.' : `It shares a land border with ${c.nb.length} ${c.nb.length === 1 ? 'country' : 'countries'}${c.landlocked ? ' and has no sea coast' : ''}.`),
    t(`About ${round2(c.pop)} people live in an area of about ${Math.round(c.area).toLocaleString('en')} km2.`),
    cap ? t(`Its capital starts with ${cap[0]} and has ${cap.replace(/[^A-Za-z]/g, '').length} letters.`) : t(`Its name starts with ${c.name[0]}.`),
    nbs.length ? t(`Neighbours include ${nbs.slice(0, 2).join(' and ')}.`) : t(`Its name starts with ${c.name[0]} and has ${c.name.replace(/[^A-Za-z]/g, '').length} letters.`),
    { kind: 'flag', id: c.id },
  ];
}

export interface Mystery { country: Country; shown: number; wrong: string[]; status: 'play' | 'won' | 'lost'; points: number }
export const newMystery = (country: Country): Mystery => ({ country, shown: 1, wrong: [], status: 'play', points: 0 });

/** A guess: right ends the puzzle for the points of the clues shown; wrong reveals the next clue, and a wrong guess at the last clue ends it. */
export function guess(m: Mystery, input: string, index: Map<string, Country>): { m: Mystery; result: 'right' | 'wrong' | 'unknown' } {
  const c = index.get(canon(input));
  if (m.status !== 'play' || !c) return { m, result: 'unknown' };
  if (c.id === m.country.id) return { m: { ...m, status: 'won', points: CLUE_POINTS[m.shown - 1] }, result: 'right' };
  return { m: m.shown >= CLUE_POINTS.length ? { ...m, status: 'lost', wrong: [...m.wrong, c.name] } : { ...m, shown: m.shown + 1, wrong: [...m.wrong, c.name] }, result: 'wrong' };
}
/** Ask for the next clue without guessing. */
export const reveal = (m: Mystery): Mystery => (m.status !== 'play' ? m : m.shown >= CLUE_POINTS.length ? { ...m, status: 'lost' } : { ...m, shown: m.shown + 1 });

/** Five different mysteries for a game, well-known countries first, seeded. */
export function pickMysteries(countries: readonly Country[], seed: string, n = 5): Country[] {
  const r = rngFrom(seed), pool = [...countries].sort((a, b) => b.pop - a.pop).slice(0, 120), out: Country[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(int(r, 0, pool.length - 1), 1)[0]);
  return out;
}
