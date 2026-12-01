import { describe, expect, it } from 'vitest';
import countriesRaw from '../../public/quiz/geo/countries.json?raw';
import mapRaw from '../../public/quiz/geo/map.json?raw';
import type { Country } from './geo';
import type { MapData } from './maps';
import { PLACE_FACTS } from './placefacts';
import { CLOSE_KM, cluesOf, givesAway, kmBetween, MAX_POINTS, pickPlaces, placesOf, ROUNDS, scoreFor } from './where';

const countries: Country[] = JSON.parse(countriesRaw), map: MapData = JSON.parse(mapRaw), byId = new Map(countries.map(c => [c.id, c]));
const places = placesOf(countries, map);

describe('Where in the World', () => {
  it('has capitals and cities, each on the globe and in a real country', () => {
    expect(places.length).toBeGreaterThan(250); expect(places.filter(p => p.kind === 'city').length).toBeGreaterThan(90);
    for (const p of places) { expect(Math.abs(p.lat)).toBeLessThanOrEqual(90); expect(Math.abs(p.lon)).toBeLessThanOrEqual(180); expect(byId.has(p.country.id)).toBe(true); expect(p.name.length).toBeGreaterThan(1); }
    // a city is inside (or near) its own country's box: a wrong match in another country would show here
    const near = (p: typeof places[number]) => { const b = map.bbox[p.country.id]; if (!b) return true; const x = (p.lon + 180) * 10, y = (90 - p.lat) * 10; return [x, x + 3600, x - 3600].some(xx => xx >= b[0] - 60 && xx <= b[2] + 60) && y >= b[1] - 60 && y <= b[3] + 60; };
    expect(places.filter(p => !near(p)).map(p => `${p.name}/${p.country.id}`)).toEqual([]);
    const sydney = places.find(p => p.name === 'Sydney')!; expect(sydney.lat).toBeCloseTo(-33.87, 1); expect(sydney.country.id).toBe('AU');
  });
  it('picks five places from five countries, seeded', () => {
    for (let i = 0; i < 100; i++) { const a = pickPlaces(places, `w${i}`); expect(a).toHaveLength(ROUNDS); expect(new Set(a.map(p => p.country.id)).size).toBe(ROUNDS); expect(pickPlaces(places, `w${i}`)).toEqual(a); }
    expect(pickPlaces(places, 'a')).not.toEqual(pickPlaces(places, 'b'));
  });
  it('gives six clues, the kind of place first, then the flag, the name last, and never names the country before the end', () => {
    for (const p of places) {
      const cl = cluesOf(p, byId); expect(cl).toHaveLength(6); expect(cl[1]).toEqual({ kind: 'flag', id: p.country.id }); expect(cl[0].kind === 'text' && cl[0].text).toMatch(/capital|city/);
      for (const c of [cl[0], ...cl.slice(2, 5)]) if (c.kind === 'text') { expect(c.text.toLowerCase(), `${p.name}: ${c.text}`).not.toContain(p.country.name.toLowerCase()); expect(c.text.toLowerCase()).not.toContain(p.name.toLowerCase()); }
      if (cl[2].kind === 'text' && p.country.curName) { const m = (cl[2].text.split('Its money')[1] ?? '').toLowerCase(); if (m.includes(p.country.curName.toLowerCase())) expect(givesAway(p.country.curName, p.country.name), `${p.country.name}: ${m}`).toBe(false); }   // the money clue must not carry the country's own name (a Belarusian ruble, the leone)
      expect((cl[5] as { text: string }).text).toContain(p.name);
    }
  });
  it('has a fact for every place, the first clue, that names neither the place nor its country', () => {
    for (const p of places) {
      const fact = PLACE_FACTS[`${p.name}|${p.country.id}`];
      expect(fact, `${p.name}: no fact`).toBeTruthy();
      const low = fact.toLowerCase();
      expect(low, `${p.name}: names itself`).not.toContain(p.name.toLowerCase());
      expect(low, `${p.name}: names its country`).not.toContain(p.country.name.toLowerCase());
      expect(fact.length).toBeGreaterThan(30); expect(fact.length).toBeLessThanOrEqual(150);
      expect(/^[\x20-\x7E]*$/.test(fact), `${p.name}: odd character`).toBe(true);
      const first = cluesOf(p, byId)[0]; expect(first.kind === 'text' && first.text).toContain(fact);
    }
  });
  it('knows when a currency gives its country away', () => { expect(givesAway('Leone', 'Sierra Leone')).toBe(true); expect(givesAway('Belarusian ruble', 'Belarus')).toBe(true); expect(givesAway('Yen', 'Japan')).toBe(false); expect(givesAway('Franc', 'Republic of the Congo')).toBe(false); expect(givesAway('Dollar', 'United States')).toBe(false); });
  it('scores 5000 on the spot with one clue, less with more clues and with distance', () => {
    expect(scoreFor(0, 1)).toBe(5000); expect(scoreFor(0, 2)).toBe(5000); expect(scoreFor(0, 6)).toBe(1000); expect(scoreFor(0, 3)).toBe(MAX_POINTS[2]);
    expect(scoreFor(1500, 1)).toBe(1839); expect(scoreFor(300, 1)).toBeGreaterThan(scoreFor(600, 1)); expect(scoreFor(20000, 1)).toBeLessThan(1); expect(scoreFor(0, 9)).toBe(1000); expect(scoreFor(0, 0)).toBe(5000);
    expect(CLOSE_KM).toBe(1000); expect(kmBetween(places.find(p => p.name === 'Warsaw')!, 52.52, 13.4)).toBeGreaterThan(500);
  });
});
