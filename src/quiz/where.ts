import { CURRENCY_STALE } from './places';
import { PLACE_FACTS } from './placefacts';
import { CONTINENT_NAMES, type Country } from './geo';
import { distKm } from './geomath';
import type { MapData } from './maps';
import { int, rngFrom } from './rng';

/** "Where in the World?": a hidden city or capital, shown by clues: first what kind of place it is, then the flag of its country, found with a pin on the world map. The fewer clues, the more it is worth. */
export const ROUNDS = 5, MAX_POINTS = [5000, 5000, 4000, 3000, 2000, 1000], SCALE_KM = 1500, CLOSE_KM = 1000;

export interface Place { name: string; country: Country; lat: number; lon: number; kind: 'capital' | 'city' }
export type Clue = { kind: 'text'; text: string } | { kind: 'flag'; id: string };

/** Every place that can be hidden: capitals with coordinates (that are not shared or disputed) and the hand-written cities with coordinates. */
export function placesOf(countries: readonly Country[], map: MapData): Place[] {
  const byId = new Map(countries.map(c => [c.id, c])), out: Place[] = [];
  for (const c of countries) { const p = map.caps[c.id]; if (p && !c.capAmb && c.capital) out.push({ name: c.capital, country: c, lat: p[0], lon: p[1], kind: 'capital' }); }
  for (const [key, p] of Object.entries(map.cities ?? {})) { const [name, id] = key.split('|'), c = byId.get(id); if (c) out.push({ name, country: c, lat: p[0], lon: p[1], kind: 'city' }); }
  return out;
}

/** Five different places from five different countries, seeded; the better-known countries more often. */
export function pickPlaces(places: readonly Place[], seed: string, n = ROUNDS): Place[] {
  const r = rngFrom(seed), pool = [...places].sort((a, b) => b.country.pop - a.country.pop || a.name.localeCompare(b.name)).slice(0, 150), out: Place[] = [];
  while (out.length < n && pool.length) {
    const p = pool.splice(int(r, 0, pool.length - 1), 1)[0];
    if (!out.some(o => o.country.id === p.country.id)) out.push(p);
  }
  return out;
}

/** The money, by its code and name; a name that carries the country's own name (the Belarusian ruble) is left out, so it does not give it away. */
const GENERIC = new Set(['republic', 'united', 'states', 'democratic', 'islands', 'kingdom', 'african', 'central', 'south', 'north', 'saint', 'arab', 'emirates', 'federated', 'and', 'the', 'of']);
export const givesAway = (curName: string, countryName: string) => {
  const cur = curName.toLowerCase(), name = countryName.toLowerCase();
  return name.includes(cur) || name.split(/[^a-z]+/).filter(w => w.length >= 4 && !GENERIC.has(w)).some(w => cur.includes(w.slice(0, 5)));   // (Sierra Leone: the leone; Belarus: the Belarusian ruble)
};
const money = (c: Country) => (!c.cur || CURRENCY_STALE.has(c.id) ? '' : c.curName && !givesAway(c.curName, c.name) ? ` Its money is the ${c.curName.toLowerCase()} (${c.cur}).` : ` Its money has the code ${c.cur}.`);
const million = (n: number) => (n >= 1e6 ? `${Math.round(n / 1e5) / 10} million` : `${Math.round(n / 1e3)} thousand`);
/** Clues from the broad to the plain: what the place is (a capital or a city, and how long its name is), the flag, where and the money, the neighbours, the size, and last the name itself. The first two are both worth the full points. */
export function cluesOf(p: Place, byId: Map<string, Country>): Clue[] {
  const c = p.country, t = (text: string): Clue => ({ kind: 'text', text });
  const nbs = c.nb.map(i => byId.get(i)?.name ?? '').filter(n => n && !n.toLowerCase().includes(c.name.toLowerCase()));
  const letters = [...p.name].filter(ch => /\p{L}/u.test(ch)).length;
  return [
    t(`${p.kind === 'capital' ? 'The place is a capital city.' : 'The place is a city, but not a capital.'} ${PLACE_FACTS[`${p.name}|${c.id}`] ?? ''} Its name has ${letters} letters.`.replace('  ', ' ')),
    { kind: 'flag', id: c.id },
    t(`The country is in ${CONTINENT_NAMES[c.cont]}.${money(c)}`),
    t(c.nb.length === 0 ? 'The country has no land neighbours: it is an island, or a group of them.' : nbs.length ? `Its neighbours include ${nbs.slice(0, 3).join(', ')}.${c.landlocked ? ' It has no sea coast.' : ''}` : `It shares a border with ${c.nb.length} ${c.nb.length === 1 ? 'country' : 'countries'}.`),
    t(`About ${million(c.pop)} people live in the country, in about ${Math.round(c.area).toLocaleString('en')} km2.`),
    t(`The place is ${p.name}${p.kind === 'capital' ? `, the capital of ${c.name}` : ''}.`),
  ];
}

/** Points for a pin `km` from the place, with `clues` shown: the best possible falls with every clue, and the distance wears it down smoothly. */
export const scoreFor = (km: number, clues: number) => Math.round(MAX_POINTS[Math.max(0, Math.min(MAX_POINTS.length, clues) - 1)] * Math.exp(-km / SCALE_KM));
export const kmBetween = (p: Place, lat: number, lon: number) => distKm(p.lat, p.lon, lat, lon);
