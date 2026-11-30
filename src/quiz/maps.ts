import { CONTINENT_NAMES, nameAnswer, type Country, type GeoData } from './geo';
import { pick, shuffle } from './rng';
import type { Answer, Rng, Template } from './types';

/** public/quiz/geo/map.json (built by scripts/quiz-data/build-map.mjs): outlines on a plate carree in tenths of a degree, their boxes, capital coordinates. */
export interface MapData { v: number; s: number; paths: Record<string, string>; bbox: Record<string, [number, number, number, number]>; caps: Record<string, [number, number]>; /** hand-written cities with coordinates, by "name|country" */ cities?: Record<string, [number, number]> }

let loaded: Promise<MapData> | null = null, cache: MapData | null = null;
export function loadMap(url = '/quiz/geo/map.json'): Promise<MapData> {
  loaded ??= fetch(url).then(r => { if (!r.ok) throw new Error(`map: ${r.status}`); return r.json() as Promise<MapData>; }).then(m => (cache = m)).catch(e => { loaded = null; throw e; });
  return loaded;
}
export const mapData = (): MapData | null => cache;
export function setMapData(m: MapData | null) { cache = m; }

/** Where the map starts for each continent: [west, south, east, north] in degrees. */
export const REGIONS: Record<string, [number, number, number, number]> = {
  EU: [-25, 34, 45, 72], AS: [25, -12, 150, 62], AF: [-20, -37, 55, 38], NA: [-170, 5, -50, 75], SA: [-85, -57, -30, 15], OC: [110, -50, 180, 0],
};
export const WORLD: [number, number, number, number] = [-180, -60, 180, 85];

/** Map questions: tap a country, recognise a shape, put a pin on a capital. Only countries that are drawn (the 1:110m outlines leave out the tiny ones) are asked. */
export function mapTemplates({ countries }: GeoData, map: MapData): Template[] {
  const drawn = countries.filter(c => map.paths[c.id] && map.bbox[c.id]), byId = new Map(countries.map(c => [c.id, c]));
  const ranked = [...drawn].sort((a, b) => b.pop - a.pop || a.id.localeCompare(b.id));
  const pool = (d: number, f: (c: Country) => boolean = () => true) => ranked.filter(f).slice(0, Math.min(ranked.length, 40 + d * 14));
  // a shape needs to be big enough to be a shape (in tenths of a degree: about 2 x 2 degrees)
  const bigEnough = (c: Country) => { const [x0, y0, x1, y1] = map.bbox[c.id]; return x1 - x0 >= 25 && y1 - y0 >= 25; };
  const others = (r: Rng, c: Country, k: number, f: (x: Country) => boolean = () => true) => {
    const ok = (x: Country) => x.id !== c.id && f(x);
    return [...shuffle(r, drawn.filter(x => ok(x) && x.cont === c.cont)), ...shuffle(r, drawn.filter(x => ok(x) && x.cont !== c.cont))].slice(0, k);
  };
  const T = (id: string, make: Template['make']): Template => ({ id: `geo.map.${id}`, domain: 'geo', make });
  return [
    T('select', (r, d) => {
      const c = pick(r, pool(d, x => d >= 5 || bigEnough(x)));
      return { prompt: `Tap ${c.name} on the map.`, answer: { kind: 'country', target: c.id, name: c.name, region: c.cont }, explanation: `${c.name} is in ${CONTINENT_NAMES[c.cont]}.` };
    }),
    T('shape', (r, d) => {
      const c = pick(r, pool(d, bigEnough)), prompt = 'Which country has this shape?';
      if (d >= 4) return { prompt, stimulus: { kind: 'shape', id: c.id }, answer: nameAnswer(byId, [c.id]), explanation: `That is the outline of ${c.name}.` };
      const wrong = others(r, c, 3, bigEnough).map(x => x.name);
      if (wrong.length < 3) return null;
      const options = shuffle(r, [c.name, ...wrong]);
      return { prompt, stimulus: { kind: 'shape', id: c.id }, answer: { kind: 'choice', options, correct: options.indexOf(c.name) } as Answer, explanation: `That is the outline of ${c.name}.` };
    }),
    T('pin', (r, d) => {
      const c = pick(r, pool(d, x => !x.capAmb && !!x.capital && !!map.caps[x.id]));
      if (!c || !map.caps[c.id]) return null;
      const [lat, lon] = map.caps[c.id], tolKm = d < 3 ? 900 : d < 6 ? 550 : 300;
      return { prompt: `Put a pin on ${c.capital}, the capital of ${c.name}.`, answer: { kind: 'pin', lat, lon, tolKm, label: `${c.capital} (${lat.toFixed(1)}, ${lon.toFixed(1)})`, region: c.cont }, explanation: `${c.capital} is at about ${lat.toFixed(1)} degrees ${lat >= 0 ? 'north' : 'south'}, ${Math.abs(lon).toFixed(1)} degrees ${lon >= 0 ? 'east' : 'west'}. A pin within ${tolKm} km counts.` };
    }),
  ];
}
