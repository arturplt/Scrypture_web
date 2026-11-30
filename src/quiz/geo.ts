import { canon } from './check';
import { CITIES, CURRENCY_STALE, LANDMARKS, SHARED_CURRENCIES } from './places';
import { int, pick, shuffle } from './rng';
import type { Answer, Rng, Template } from './types';

/** One row of public/quiz/geo/countries.json (built by scripts/quiz-data/build-geo.mjs). */
export interface Country {
  id: string; name: string; capital: string;
  /** GeoNames continent: AF AS EU NA SA OC */
  cont: string; area: number; pop: number;
  /** land neighbours (ids), both sides agree */
  /** currency code and name, as listed by GeoNames */
  cur?: string; curName?: string;
  nb: string[]; landlocked: 0 | 1; alt?: string[]; capAmb?: 1; contAmb?: 1;
}
export interface GeoData { countries: Country[]; flags: Record<string, string> }

let loaded: Promise<GeoData> | null = null, flagCache: Record<string, string> = {}, namesCache = new Map<string, string>();
/** A country's name by id, once the pack is loaded. */
export const nameOf = (id: string): string | undefined => namesCache.get(id);
/** Fetch the geography pack once (the service worker keeps it for offline play). */
export function loadGeo(base = '/quiz/geo/'): Promise<GeoData> {
  loaded ??= (async () => {
    const get = async (f: string) => { const r = await fetch(base + f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); };
    const [countries, flags] = await Promise.all([get('countries.json'), get('flags.json')]);
    flagCache = flags; namesCache = new Map((countries as Country[]).map(c => [c.id, c.name]));
    return { countries, flags } as GeoData;
  })().catch(e => { loaded = null; throw e; });
  return loaded;
}
/** A flag as an SVG string or a `data:` image, once the pack is loaded. */
export const flagOf = (id: string): string | undefined => flagCache[id.toLowerCase()];

const CONT: Record<string, string> = { AF: 'Africa', AS: 'Asia', EU: 'Europe', NA: 'North America', SA: 'South America', OC: 'Oceania' };
const CONT_IDS = Object.keys(CONT);

/** The ways a country can be typed, as an answer: its name, and the other names people use. */
export function nameAnswer(byId: Map<string, Country>, ids: string[]): Extract<Answer, { kind: 'set' }> {
  const valid = ids.map(i => canon(byId.get(i)!.name)), alias: Record<string, string> = {}, show: Record<string, string> = {};
  for (const i of ids) { const x = byId.get(i)!, p = canon(x.name); show[p] = x.name; for (const a of x.alt ?? []) { const k = canon(a); if (k !== p) alias[k] = p; } }
  return { kind: 'set', valid, alias, show, closed: true };
}

/** The geography questions for a loaded pack. Familiarity is the stand-in for difficulty: easy questions use the most populous states. */
export function geoTemplates({ countries }: GeoData): Template[] {
  const byId = new Map(countries.map(c => [c.id, c])), ranked = [...countries].sort((a, b) => b.pop - a.pop || a.id.localeCompare(b.id));
  const pool = (d: number) => ranked.slice(0, Math.min(ranked.length, 40 + d * 17));
  const capCount = new Map<string, number>();
  for (const c of countries) capCount.set(canon(c.capital), (capCount.get(canon(c.capital)) ?? 0) + 1);
  /** `k` others, the same continent first, none of `not` */
  const others = (r: Rng, c: Country, k: number, not: (x: Country) => boolean = () => false) => {
    const ok = (x: Country) => x.id !== c.id && !not(x);
    const same = shuffle(r, countries.filter(x => ok(x) && x.cont === c.cont)), rest = shuffle(r, countries.filter(x => ok(x) && x.cont !== c.cont));
    return [...same, ...rest].slice(0, k);
  };
  const choice = (r: Rng, right: string, wrong: string[]): Answer | null => {
    const w = [...new Set(wrong.filter(x => x !== right))];
    if (w.length < 3) return null;
    const opts = shuffle(r, [right, ...w.slice(0, 3)]);
    return { kind: 'choice', options: opts, correct: opts.indexOf(right) };
  };
  const capitalOk = (c: Country) => !c.capAmb && !!c.capital;
  const T = (id: string, make: Template['make']): Template => ({ id: id.startsWith('geo.') ? id : `geo.${id}`, domain: 'geo', make });
  const askable = (d: number, f: (c: Country) => boolean) => pool(d).filter(f);

  return [
    T('geo.capital.choice', (r, d) => {
      if (d > 5) return null;
      const c = pick(r, askable(d, capitalOk)), wrong = others(r, c, 8, x => !capitalOk(x) || canon(x.capital) === canon(c.capital)).map(x => x.capital);
      const a = choice(r, c.capital, wrong);
      return a && { prompt: `What is the capital of ${c.name}?`, answer: a, explanation: `The capital of ${c.name} is ${c.capital}.` };
    }),
    T('geo.capital.recall', (r, d) => {
      if (d < 2) return null;
      const c = pick(r, askable(d, capitalOk)), v = canon(c.capital);
      return { prompt: `What is the capital of ${c.name}?`, answer: { kind: 'set', valid: [v], show: { [v]: c.capital } }, explanation: `The capital of ${c.name} is ${c.capital}.` };
    }),
    T('geo.capital.country', (r, d) => {
      // "Luxembourg is the capital of..." would give the answer away, and two states with one capital name would be unfair
      const c = pick(r, askable(d, x => capitalOk(x) && canon(x.capital) !== canon(x.name) && capCount.get(canon(x.capital)) === 1));
      const wrong = others(r, c, 8, x => canon(x.name) === canon(c.name)).map(x => x.name);
      if (d >= 4) return { prompt: `${c.capital} is the capital of which country?`, answer: nameAnswer(byId, [c.id]), explanation: `${c.capital} is the capital of ${c.name}.` };
      const a = choice(r, c.name, wrong);
      return a && { prompt: `${c.capital} is the capital of which country?`, answer: a, explanation: `${c.capital} is the capital of ${c.name}.` };
    }),
    T('geo.flag.choice', (r, d) => {
      if (d > 6) return null;
      const c = pick(r, askable(d, () => true)), a = choice(r, c.name, others(r, c, 8).map(x => x.name));
      return a && { prompt: 'Which country does this flag belong to?', stimulus: { kind: 'flag', id: c.id }, answer: a, explanation: `This is the flag of ${c.name}.` };
    }),
    T('geo.flag.recall', (r, d) => {
      if (d < 3) return null;
      const c = pick(r, askable(d, () => true));
      return { prompt: 'Which country does this flag belong to?', stimulus: { kind: 'flag', id: c.id }, answer: nameAnswer(byId, [c.id]), explanation: `This is the flag of ${c.name}.` };
    }),
    T('geo.flag.pick', (r, d) => {
      if (d > 7) return null;
      const c = pick(r, askable(d, () => true)), wrong = others(r, c, 3);
      if (wrong.length < 3) return null;
      const all = shuffle(r, [c, ...wrong]);
      return { prompt: `Which of these is the flag of ${c.name}?`, answer: { kind: 'choice', options: all.map(x => x.name), correct: all.indexOf(c), flags: all.map(x => x.id) }, explanation: `The flag of ${c.name} is the one you picked.` };
    }),
    T('geo.neighbour.recall', (r, d) => {
      const c = pick(r, askable(d, x => x.nb.length > 0));
      return { prompt: `Name a country that borders ${c.name}.`, answer: nameAnswer(byId, c.nb), explanation: `${c.name} borders ${c.nb.map(i => byId.get(i)!.name).join(', ')}.` };
    }),
    T('geo.neighbour.choice', (r, d) => {
      if (d > 6) return null;
      const c = pick(r, askable(d, x => x.nb.length > 0)), n = byId.get(pick(r, c.nb))!;
      const wrong = others(r, c, 8, x => c.nb.includes(x.id)).map(x => x.name), a = choice(r, n.name, wrong);
      return a && { prompt: `Which of these countries borders ${c.name}?`, answer: a, explanation: `${c.name} borders ${c.nb.map(i => byId.get(i)!.name).join(', ')}.` };
    }),
    T('geo.border.count', (r, d) => {
      const c = pick(r, askable(d, () => true)), n = c.nb.length;
      const a = choice(r, String(n), [n + 1, n + 2, n - 1, n - 2, n + 3].filter(x => x >= 0).map(String));
      return a && { prompt: `How many countries share a land border with ${c.name}?`, answer: a, explanation: n === 0 ? `${c.name} has no land border.` : `${c.name} borders ${c.nb.map(i => byId.get(i)!.name).join(', ')}.` };
    }),
    T('geo.continent', (r, d) => {
      const c = pick(r, askable(d, x => !x.contAmb)), right = CONT[c.cont], wrong = CONT_IDS.map(k => CONT[k]).filter(x => x !== right);
      const a = choice(r, right, shuffle(r, wrong));
      return a && { prompt: `On which continent is ${c.name}?`, answer: a, explanation: `${c.name} is in ${right}.` };
    }),
    T('geo.landlocked', (r, d) => {
      const want = r() < 0.5, c = pick(r, askable(d, x => (x.landlocked === 1) === want));
      return { prompt: `Is ${c.name} landlocked (no sea coast)?`, answer: { kind: 'choice', options: ['Yes', 'No'], correct: c.landlocked ? 0 : 1 }, explanation: c.landlocked ? `${c.name} has no sea coast.` : `${c.name} has a sea coast or is an island.` };
    }),
    T('geo.landlocked.name', (r, d) => {
      const cont = pick(r, ['AF', 'AS']), list = countries.filter(x => x.landlocked && x.cont === cont);
      if (d < 2 || list.length < 3) return null;
      const ans = nameAnswer(byId, list.map(x => x.id));
      return { prompt: `Name a landlocked country in ${CONT[cont]}.`, answer: ans, explanation: `Landlocked in ${CONT[cont]}: ${list.map(x => x.name).join(', ')}.` };
    }),
    T('geo.compare.area', (r, d) => {
      const a = pick(r, askable(d, () => true)), b = pick(r, askable(d, x => x.id !== a.id));
      if (Math.max(a.area, b.area) < Math.min(a.area, b.area) * 1.5) return null;   // the figures are not exact: close ones are not fair
      const big = a.area > b.area ? a : b;
      return { prompt: 'Which country is larger by area?', answer: { kind: 'choice', options: [a.name, b.name], correct: big === a ? 0 : 1 }, explanation: `${big.name} is larger (${Math.round(big.area).toLocaleString('en')} km2 against ${Math.round((big === a ? b : a).area).toLocaleString('en')} km2).` };
    }),
    T('geo.compare.pop', (r, d) => {
      const a = pick(r, askable(d, () => true)), b = pick(r, askable(d, x => x.id !== a.id));
      if (Math.max(a.pop, b.pop) < Math.min(a.pop, b.pop) * 1.5) return null;
      const big = a.pop > b.pop ? a : b;
      return { prompt: 'Which country has more people?', answer: { kind: 'choice', options: [a.name, b.name], correct: big === a ? 0 : 1 }, explanation: `${big.name} has more people (about ${Math.round(big.pop / 1e5) / 10} million against ${Math.round((big === a ? b : a).pop / 1e5) / 10} million).` };
    }),
    T('geo.letter', (r, d) => {
      const letter = String.fromCharCode(97 + int(r, 0, 25)), ids: string[] = [];
      for (const c of countries) {
        const p = canon(c.name);
        if (p.startsWith(letter)) ids.push(c.id);
        else if ((c.alt ?? []).some(x => canon(x).startsWith(letter))) return null;   // "Holland" for H, "Burma" for B: an answer people may give that this list would call wrong
      }
      if (ids.length < 3 || ids.length > 8 + d * 3) return null;
      const base = nameAnswer(byId, ids);
      return { prompt: `Name a country that starts with the letter ${letter.toUpperCase()}.`, answer: base, explanation: `Countries starting with ${letter.toUpperCase()}: ${ids.map(i => byId.get(i)!.name).join(', ')}.` };
    }),
    T('city.country', (r, d) => place(r, d, CITIES, 'city')),
    T('landmark.country', (r, d) => place(r, d, LANDMARKS, 'landmark')),
    T('currency', (r, d) => {
      if (d > 7) return null;
      const c = pick(r, askable(d, x => !!x.cur && !CURRENCY_STALE.has(x.id))), label = (x: Country) => `${x.cur} (${x.curName})`;
      const wrong = shuffle(r, countries.filter(x => x.cur && x.cur !== c.cur && !CURRENCY_STALE.has(x.id)).map(label));
      const a = choice(r, label(c), [...new Set(wrong)]);
      return a && { prompt: `Which currency does ${c.name} use?`, answer: a, explanation: `${c.name} uses the ${c.curName?.toLowerCase()} (${c.cur}), as listed in the data (currencies change, so this is as of the data date).` };
    }),
    T('currency.members', (r) => {
      const [code, label] = pick(r, SHARED_CURRENCIES), list = countries.filter(x => x.cur === code);
      if (list.length < 4) return null;
      return { prompt: `Name a country that uses the ${label}.`, answer: nameAnswer(byId, list.map(x => x.id)), explanation: `The ${label} is used by ${list.map(x => x.name).join(', ')}.` };
    }),
    T('continent.members', (r) => {
      const cont = pick(r, ['AF', 'SA', 'OC']), list = countries.filter(x => x.cont === cont);
      return { prompt: `Name a country in ${CONT[cont]}.`, answer: nameAnswer(byId, list.map(x => x.id)), explanation: `${CONT[cont]} has ${list.length} countries here, among them ${list.slice(0, 4).map(x => x.name).join(', ')}.` };
    }),
    T('multi.neighbours', (r, d) => {
      const c = pick(r, askable(d, x => x.nb.length >= 2 && x.nb.length <= 5)), nbs = shuffle(r, c.nb.map(i => byId.get(i)!)).slice(0, 4);
      const wrong = others(r, c, 12, x => c.nb.includes(x.id)).slice(0, nbs.length >= 3 ? 4 : 5), all = shuffle(r, [...nbs, ...wrong]);
      if (all.length < 6) return null;
      return { prompt: `Select all the countries that border ${c.name}.`, answer: { kind: 'multi', options: all.map(x => x.name), correct: all.map((x, i) => (c.nb.includes(x.id) ? i : -1)).filter(i => i >= 0) }, explanation: `${c.name} borders ${c.nb.map(i => byId.get(i)!.name).join(', ')}.` };
    }),
    T('multi.landlocked', (r, d) => {
      const ll = shuffle(r, askable(d, x => x.landlocked === 1)).slice(0, 2 + (r() < 0.5 ? 1 : 0)), sea = shuffle(r, askable(d, x => x.landlocked === 0)).slice(0, 4);
      if (ll.length < 2 || sea.length < 3) return null;
      const all = shuffle(r, [...ll, ...sea]);
      return { prompt: 'Select all the landlocked countries (no sea coast).', answer: { kind: 'multi', options: all.map(x => x.name), correct: all.map((x, i) => (x.landlocked ? i : -1)).filter(i => i >= 0) }, explanation: `Landlocked: ${ll.map(x => x.name).join(', ')}.` };
    }),
    T('order.area', (r, d) => orderBy(r, d, 'area', 'by area, largest first', x => `${Math.round(x.area).toLocaleString('en')} km2`)),
    T('order.pop', (r, d) => orderBy(r, d, 'pop', 'by number of people, most first', x => `${Math.round(x.pop / 1e5) / 10} million`)),
    T('match.capital', (r, d) => {
      const picks: Country[] = [];
      for (const c of shuffle(r, askable(d, x => capitalOk(x) && capCount.get(canon(x.capital)) === 1))) if (picks.length < 4) picks.push(c);
      if (picks.length < 4) return null;
      const right = shuffle(r, picks.map(x => x.capital));
      return { prompt: 'Match each country to its capital.', answer: { kind: 'match', left: picks.map(x => x.name), right, pairs: picks.map(x => right.indexOf(x.capital)) }, explanation: picks.map(x => `${x.name}: ${x.capital}`).join(', ') + '.' };
    }),
    T('match.flags', (r, d) => {
      if (d > 7) return null;
      const picks = shuffle(r, askable(d, () => true)).slice(0, 4), flagsOrder = shuffle(r, picks);
      return { prompt: 'Match each country to its flag.', answer: { kind: 'match', left: picks.map(x => x.name), right: flagsOrder.map(x => x.name), pairs: picks.map(x => flagsOrder.indexOf(x)), rightFlags: flagsOrder.map(x => x.id) }, explanation: picks.map(x => x.name).join(', ') + ' in the order given.' };
    }),
  ];
  /** "In which country is ...?" for a place from the hand-written lists: choice for the easy ones, typed for the harder ones. */
  function place(r: Rng, d: number, list: [string, string][], kind: 'city' | 'landmark') {
    const known = new Set(pool(d + 2).map(c => c.id)), cands = list.filter(([, id]) => byId.has(id) && known.has(id));
    if (!cands.length) return null;
    const [name, id] = pick(r, cands), c = byId.get(id)!, prompt = kind === 'city' ? `In which country is the city of ${name}?` : `In which country is ${name}?`;
    const why = `${name.replace(/^the /, kind === 'landmark' ? 'The ' : 'the ')} is in ${c.name}.`;
    if (d >= 4) return { prompt, answer: nameAnswer(byId, [id]), explanation: why };
    const a = choice(r, c.name, others(r, c, 8).map(x => x.name));
    return a && { prompt, answer: a, explanation: why };
  }
  /** Four countries to put in order by a figure; neighbours in the order must differ by at least half again, as the figures are not exact. */
  function orderBy(r: Rng, d: number, field: 'area' | 'pop', label: string, fmt: (x: Country) => string) {
    for (let tries = 0; tries < 30; tries++) {
      const picks = shuffle(r, pool(d)).slice(0, 4).sort((a, b) => b[field] - a[field]);
      if (picks.some((x, i) => i > 0 && picks[i - 1][field] < x[field] * 1.5)) continue;
      const items = shuffle(r, picks);
      return { prompt: `Tap these countries in order ${label}.`, answer: { kind: 'order', items: items.map(x => x.name), correct: picks.map(x => items.indexOf(x)) } as Answer, explanation: picks.map(x => `${x.name} (${fmt(x)})`).join(', ') + '.' };
    }
    return null;
  }
}

/** Every name a country goes by (its name and the other names people use), as typed answers are compared. */
export function countryIndex(countries: readonly Country[]): Map<string, Country> {
  const m = new Map<string, Country>();
  for (const c of countries) for (const n of [c.name, ...(c.alt ?? [])]) m.set(canon(n), c);
  return m;
}
export const CONTINENT_NAMES = CONT;
