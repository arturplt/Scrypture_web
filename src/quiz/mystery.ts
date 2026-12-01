import { canon } from './check';
import { CONTINENT_NAMES, type Country } from './geo';
import { int, rngFrom } from './rng';
import { cluesOf, pickPlaces, type Place } from './where';

/** Mystery Answer: clues about a country (or, shared with "Where in the World?", a city or capital: its places and its clues), from vague to specific. The earlier you guess it, the more it is worth. */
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

export interface Mystery { country: Country; /** set when the hidden thing is a city or capital (then `country` is where it lies) */ place?: Place; shown: number; wrong: string[]; status: 'play' | 'won' | 'lost'; points: number }
export const newMystery = (country: Country, place?: Place): Mystery => ({ country, place, shown: 1, wrong: [], status: 'play', points: 0 });

/** A guess: right ends the puzzle for the points of the clues shown; wrong reveals the next clue, and a wrong guess at the last clue ends it. */
export function guess(m: Mystery, input: string, index: Map<string, Country>, placeIndex?: Map<string, Place[]>): { m: Mystery; result: 'right' | 'wrong' | 'unknown' } {
  if (m.status !== 'play') return { m, result: 'unknown' };
  let name: string, ok: boolean;
  if (m.place) {   // a place: typed by its own name (a name two countries share counts once it is the right one)
    const ps = placeIndex?.get(canon(input));
    if (!ps?.length) return { m, result: 'unknown' };
    name = ps[0].name; ok = ps.some(x => x.name === m.place!.name && x.country.id === m.place!.country.id);
  } else {
    const c = index.get(canon(input));
    if (!c) return { m, result: 'unknown' };
    name = c.name; ok = c.id === m.country.id;
  }
  const c = { name };
  if (ok) return { m: { ...m, status: 'won', points: CLUE_POINTS[m.shown - 1] }, result: 'right' };
  return { m: m.shown >= CLUE_POINTS.length ? { ...m, status: 'lost', wrong: [...m.wrong, c.name] } : { ...m, shown: m.shown + 1, wrong: [...m.wrong, c.name] }, result: 'wrong' };
}
/** Ask for the next clue without guessing. */
export const reveal = (m: Mystery): Mystery => (m.status !== 'play' ? m : m.shown >= CLUE_POINTS.length ? { ...m, status: 'lost' } : { ...m, shown: m.shown + 1 });

/** Five different mysteries for a game, well-known countries first, seeded. */
/** The clues of a puzzle: a country's own, or a place's (the clues of "Where in the World?"). */
export const puzzleClues = (m: Mystery, byId: Map<string, Country>): Clue[] => (m.place ? cluesOf(m.place, byId) : clues(m.country, byId));
/** What the answer is called. */
export const answerName = (m: Mystery) => (m.place ? (m.place.kind === 'capital' ? `${m.place.name}, ${m.country.name}` : `${m.place.name} (${m.country.name})`) : m.country.name);
/** Every place by its name (several can share one), for typing a guess. */
export function placeIndexOf(places: readonly Place[]): Map<string, Place[]> {
  const out = new Map<string, Place[]>();
  for (const p of places) { const k = canon(p.name); out.set(k, [...(out.get(k) ?? []), p]); }
  return out;
}
/** A game's puzzles: mostly countries, with `places` of them (when there are any) swapped for a city or capital from the "Where in the World?" list; never the same country twice. */
export function pickPuzzles(countries: readonly Country[], places: readonly Place[], seed: string, n = 5, nPlaces = 2): { country: Country; place?: Place }[] {
  const list: { country: Country; place?: Place }[] = pickMysteries(countries, seed, n).map(country => ({ country }));
  const r = rngFrom(`${seed}|where`), ps = pickPlaces(places, `${seed}|where`, nPlaces), slots = list.map((_, i) => i);
  for (const p of ps) {
    if (!slots.length || list.some(x => x.country.id === p.country.id)) continue;
    const at = slots.splice(int(r, 0, slots.length - 1), 1)[0];
    list[at] = { country: p.country, place: p };
  }
  return list;
}
export function pickMysteries(countries: readonly Country[], seed: string, n = 5): Country[] {
  const r = rngFrom(seed), pool = [...countries].sort((a, b) => b.pop - a.pop).slice(0, 120), out: Country[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(int(r, 0, pool.length - 1), 1)[0]);
  return out;
}
