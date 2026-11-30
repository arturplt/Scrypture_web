import { describe, expect, it } from 'vitest';
import countriesRaw from '../../public/quiz/geo/countries.json?raw';
import mapRaw from '../../public/quiz/geo/map.json?raw';
import { isRight } from './check';
import { generate, TEMPLATES } from './generate';
import { distKm, pinScore, wrapLon } from './geomath';
import type { Country } from './geo';
import { mapTemplates, REGIONS, type MapData } from './maps';
import { answerText, mineText } from './session';

const countries: Country[] = JSON.parse(countriesRaw), map: MapData = JSON.parse(mapRaw), byId = new Map(countries.map(c => [c.id, c]));
const tpl = mapTemplates({ countries, flags: {} }, map);

describe('distance and pins', () => {
  it('great-circle distances, also across the date line and over a pole', () => {
    expect(distKm(52.23, 21.01, 52.52, 13.4)).toBeGreaterThan(510); expect(distKm(52.23, 21.01, 52.52, 13.4)).toBeLessThan(525);   // Warsaw - Berlin
    expect(distKm(0, 179, 0, -179)).toBeCloseTo(222.4, 0); expect(distKm(0, 0, 0, 180)).toBeCloseTo(20015, -1); expect(distKm(89, 0, 89, 180)).toBeCloseTo(222.4, 0); expect(distKm(10, 20, 10, 20)).toBe(0);
    expect(wrapLon(190)).toBe(-170); expect(wrapLon(-190)).toBe(170); expect(wrapLon(540)).toBe(-180); expect(wrapLon(45)).toBe(45);
  });
  it('scores smoothly and accepts a pin within the tolerance only', () => {
    expect(pinScore(0, 500)).toBe(1000); expect(pinScore(500, 500)).toBe(368); expect(pinScore(5000, 500)).toBeLessThan(1); expect(pinScore(100, 500)).toBeGreaterThan(pinScore(200, 500));
    const a = { kind: 'pin', lat: 52.23, lon: 21.01, tolKm: 300, label: 'Warsaw', region: 'EU' } as const;
    expect(isRight(a, '52.23,21.01')).toBe(true); expect(isRight(a, '51.0,21.0')).toBe(true); expect(isRight(a, '49.0,21.0')).toBe(false);   // 124 km away is inside 300 km, 360 km is not
    expect(isRight(a, '48.85,2.35')).toBe(false); expect(isRight(a, 'x,y')).toBe(false); expect(isRight(a, '52.23')).toBe(false); expect(isRight(a, '95,21')).toBe(false);
    expect(mineText(a, '52.52,13.4')).toMatch(/^5\d\d km away$/); expect(answerText({ answer: a } as never)).toBe('Warsaw');
  });
});

describe('the map data', () => {
  it('has an outline and a box for each drawn country, valid paths, and capitals on the globe', () => {
    expect(Object.keys(map.paths).length).toBeGreaterThan(150);
    for (const [id, d] of Object.entries(map.paths)) {
      expect(byId.has(id), id).toBe(true); expect(map.bbox[id], id).toBeTruthy();
      expect(d).toMatch(/^M-?\d+ -?\d+l[-\d\sMlz]+z$/);
      const [x0, y0, x1, y1] = map.bbox[id]; expect(x1).toBeGreaterThan(x0); expect(y1).toBeGreaterThanOrEqual(y0); expect(y0).toBeGreaterThanOrEqual(0); expect(y1).toBeLessThanOrEqual(1800);
    }
    for (const [id, [lat, lon]] of Object.entries(map.caps)) { expect(byId.has(id), id).toBe(true); expect(Math.abs(lat)).toBeLessThanOrEqual(90); expect(Math.abs(lon)).toBeLessThanOrEqual(180); }
    // known places: a country's capital lies inside (or within a little of) the country's own box
    const inBox = (id: string) => { const [la, lo] = map.caps[id], [x0, y0, x1, y1] = map.bbox[id], x = (lo + 180) * 10, y = (90 - la) * 10; return (x >= x0 - 30 && x <= x1 + 30) || (x + 3600 >= x0 - 30 && x + 3600 <= x1 + 30) || (x - 3600 >= x0 - 30 && x - 3600 <= x1 + 30) ? y >= y0 - 30 && y <= y1 + 30 : false; };
    let bad = 0; for (const id of Object.keys(map.caps)) if (map.paths[id] && !inBox(id)) bad++;
    expect(bad).toBe(0);
    for (const r of Object.values(REGIONS)) { expect(r[2]).toBeGreaterThan(r[0]); expect(r[3]).toBeGreaterThan(r[1]); }
    expect(map.caps.PL[0]).toBeCloseTo(52.23, 1); expect(map.caps.AU[0]).toBeCloseTo(-35.28, 1); expect(map.paths.FR).toBeTruthy(); expect(map.paths.VA).toBeUndefined();
  });
});

describe('map questions', () => {
  for (const t of tpl) {
    it(`${t.id}: fair over 600 seeds`, () => {
      let made = 0;
      for (let i = 0; i < 600; i++) {
        const m = t.make((() => { let s = i * 7919 + 13; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(), i % 10);
        if (!m) continue;
        made++;
        const a = m.answer;
        if (a.kind === 'country') { expect(map.paths[a.target]).toBeTruthy(); expect(a.name).toBe(byId.get(a.target)!.name); expect(isRight(a, a.target)).toBe(true); expect(isRight(a, 'ZZ')).toBe(false); expect(isRight(a, '')).toBe(false); expect(REGIONS[a.region]).toBeTruthy(); expect(m.prompt).toContain(a.name); }
        else if (a.kind === 'pin') { expect(isRight(a, `${a.lat},${a.lon}`)).toBe(true); expect(isRight(a, `${a.lat + 40},${a.lon}`)).toBe(false); expect(REGIONS[a.region]).toBeTruthy(); expect(a.tolKm).toBeGreaterThanOrEqual(300); }
        else if (a.kind === 'choice') { expect(new Set(a.options).size).toBe(4); expect(m.stimulus?.kind).toBe('shape'); expect(map.paths[(m.stimulus as { id: string }).id]).toBeTruthy(); expect(a.options[a.correct]).toBe(byId.get((m.stimulus as { id: string }).id)!.name); }
        else if (a.kind === 'set') { expect(m.stimulus?.kind).toBe('shape'); expect(isRight(a, byId.get((m.stimulus as { id: string }).id)!.name)).toBe(true); }
      }
      expect(made).toBeGreaterThan(500);
    });
  }
  it('shapes never name the country in the prompt, and the pin question gives the capital', () => {
    for (let i = 0; i < 200; i++) {
      const q = generate(`s${i}`, i % 10, { templates: tpl.filter(t => t.id === 'geo.map.shape') }); expect(q.prompt).toBe('Which country has this shape?');
      const p = generate(`p${i}`, i % 10, { templates: tpl.filter(t => t.id === 'geo.map.pin') }); expect(p.prompt).toMatch(/^Put a pin on .+, the capital of .+\.$/);
    }
  });
  it('are kept apart from the offline questions', () => { expect(TEMPLATES.some(t => t.id.startsWith('geo.map'))).toBe(false); });
});
