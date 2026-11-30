import { describe, expect, it } from 'vitest';
import { canon, isRight, rightAnswer } from './check';
import { checkTapAnswer } from './testutil';
import { geoTemplates, type Country, type GeoData } from './geo';
import { generate } from './generate';
import { rngFrom } from './rng';
import { next, startSession, submit } from './session';
import type { Answer } from './types';

import countriesRaw from '../../public/quiz/geo/countries.json?raw';
import flagsRaw from '../../public/quiz/geo/flags.json?raw';
const countries: Country[] = JSON.parse(countriesRaw);
const flags: Record<string, string> = JSON.parse(flagsRaw);
const data: GeoData = { countries, flags };
const TPL = geoTemplates(data), byId = new Map(countries.map(c => [c.id, c])), byName = new Map(countries.map(c => [c.name, c]));

describe('geography pack', () => {
  it('is the 195 states, each with a flag, and the borders agree both ways', () => {
    expect(countries).toHaveLength(195);
    expect(new Set(countries.map(c => c.id)).size).toBe(195);
    for (const c of countries) {
      expect(flags[c.id.toLowerCase()], c.id).toBeTruthy();
      expect(c.area).toBeGreaterThan(0); expect(c.pop).toBeGreaterThan(0); expect(c.name.length).toBeGreaterThan(1);
      for (const n of c.nb) { expect(byId.has(n), `${c.id}>${n}`).toBe(true); expect(byId.get(n)!.nb, `${n} lacks ${c.id}`).toContain(c.id); expect(n).not.toBe(c.id); }
    }
    expect(countries.filter(c => c.landlocked)).toHaveLength(44);
    for (const c of countries.filter(c => c.landlocked)) expect(c.nb.length, `${c.id} landlocked with no neighbour`).toBeGreaterThan(0);
  });
  it('flags are plain pictures: no script, no outside reference', () => {
    for (const [id, f] of Object.entries(flags)) {
      if (f.startsWith('data:image/webp;base64,')) { expect(f.length).toBeLessThan(20_000); continue; }
      expect(f.startsWith('<svg'), id).toBe(true);
      expect(f).not.toMatch(/<script|<image|<foreignObject|<style|javascript:|\son\w+=/i);
      for (const m of f.matchAll(/href="([^"]*)"/g)) expect(m[1].startsWith('#'), `${id} ${m[1]}`).toBe(true);
    }
  });
  it('known facts', () => {
    expect(byId.get('PL')).toMatchObject({ name: 'Poland', capital: 'Warsaw', cont: 'EU' });
    expect([...byId.get('PL')!.nb].sort()).toEqual(['BY', 'CZ', 'DE', 'LT', 'RU', 'SK', 'UA']);
    expect(byId.get('ES')!.nb).not.toContain('MA');
    expect(byId.get('CH')!.landlocked).toBe(1); expect(byId.get('PL')!.landlocked).toBe(0);
    expect(byId.get('AU')!.nb).toEqual([]);
  });
});

describe('typed answers', () => {
  it('ignore case, accents, punctuation and a leading "the"', () => {
    expect(canon("Côte d'Ivoire")).toBe('cotedivoire'); expect(canon('The Gambia')).toBe('gambia'); expect(canon(' São  Tomé ')).toBe('saotome'); expect(canon('-5')).toBe('-5'); expect(canon('1,500')).toBe('1500');
  });
  it('accept other names and resolve them to the answer', () => {
    const q = generate('alias', 5, { templates: TPL.filter(t => t.id === 'geo.flag.recall') });
    expect(q.answer.kind).toBe('set');
    const us: Answer = { kind: 'set', valid: ['unitedstates'], alias: { usa: 'unitedstates' } };
    expect(rightAnswer(us, 'USA')).toBe('unitedstates'); expect(rightAnswer(us, 'United States')).toBe('unitedstates'); expect(isRight(us, 'Canada')).toBe(false);
  });
});

describe('geography templates', () => {
  for (const t of TPL) {
    it(`${t.id}: fair questions over 1000 seeds`, () => {
      let made = 0;
      for (let i = 0; i < 1000; i++) {
        const m = t.make(rngFrom(`${t.id}/${i}`), i % 10);
        if (!m) continue;
        made++;
        const a = m.answer;
        if (a.kind === 'choice') {
          expect(new Set(a.options).size).toBe(a.options.length);
          expect(a.correct).toBeGreaterThanOrEqual(0); expect(a.correct).toBeLessThan(a.options.length);
          if (a.flags) { expect(a.flags).toHaveLength(a.options.length); a.flags.forEach(f => expect(flags[f.toLowerCase()]).toBeTruthy()); }
        } else if (a.kind === 'multi' || a.kind === 'order' || a.kind === 'match') { checkTapAnswer(a);
          if (a.kind === 'match' && a.rightFlags) a.rightFlags.forEach(f => expect(flags[f.toLowerCase()]).toBeTruthy());
        } else if (a.kind === 'set') {
          expect(a.valid.length).toBeGreaterThanOrEqual(1); expect(new Set(a.valid).size).toBe(a.valid.length);
          for (const v of a.valid) { expect(isRight(a, v)).toBe(true); expect(a.show?.[v] ?? v).toBeTruthy(); }
          for (const [k, p] of Object.entries(a.alias ?? {})) expect(a.valid).toContain(p), expect(isRight(a, k)).toBe(true);
        }
        if (m.stimulus) expect(flags[m.stimulus.id.toLowerCase()]).toBeTruthy();
      }
      expect(made).toBeGreaterThan(150);
    });
  }

  it('the right option really is right, and no other option is (checked against the data)', () => {
    const only = (id: string) => TPL.filter(t => t.id === id);
    for (let i = 0; i < 400; i++) {
      const d = i % 6;
      let q = generate(`n${i}`, d, { templates: only('geo.neighbour.choice') });
      const mc = q.prompt.match(/borders (.+)\?$/)![1], c = byName.get(mc)!;
      if (q.answer.kind === 'choice') q.answer.options.forEach((o, k) => expect(c.nb.includes(byName.get(o)!.id)).toBe(k === (q.answer as { correct: number }).correct));
      q = generate(`c${i}`, d, { templates: only('geo.capital.choice') });
      const cc = byName.get(q.prompt.match(/capital of (.+)\?$/)![1])!;
      if (q.answer.kind === 'choice') { expect(q.answer.options[q.answer.correct]).toBe(cc.capital); expect(cc.capAmb).toBeUndefined(); expect(q.answer.options.filter(o => o === cc.capital)).toHaveLength(1); }
      q = generate(`b${i}`, d, { templates: only('geo.border.count') });
      const bc = byName.get(q.prompt.match(/with (.+)\?$/)![1])!;
      if (q.answer.kind === 'choice') expect(q.answer.options[q.answer.correct]).toBe(String(bc.nb.length));
      q = generate(`l${i}`, Math.max(2, d), { templates: only('geo.landlocked.name') });
      if (q.answer.kind === 'set') for (const v of q.answer.valid) expect(countries.find(x => canon(x.name) === v)!.landlocked).toBe(1);
      q = generate(`a${i}`, d, { templates: only('geo.compare.area') });
      if (q.answer.kind === 'choice') { const [x, y] = q.answer.options.map(o => byName.get(o)!); expect((q.answer.options[q.answer.correct] === x.name ? x : y).area).toBeGreaterThan(Math.min(x.area, y.area) * 1.49); }
    }
  });
  it('never asks a continent or capital that is not settled', () => {
    for (let i = 0; i < 500; i++) {
      const q = generate(`k${i}`, i % 10, { templates: TPL.filter(t => t.id === 'geo.continent') });
      expect(byName.get(q.prompt.match(/is (.+)\?$/)![1])!.contAmb).toBeUndefined();
    }
  });
  it("Don't Match Bóbr works on countries, with aliases", () => {
    for (let i = 0; i < 100; i++) {
      const s = startSession('dont', `g${i}`, 3, TPL), a = s.q!.answer;
      expect(a.kind).toBe('set'); if (a.kind !== 'set') continue;
      expect(a.valid.length).toBeGreaterThanOrEqual(2);
      expect(submit(s, a.show?.[s.bobrPick!] ?? s.bobrPick!).verdict).toBe('matched');
      const other = a.valid.find(v => v !== s.bobrPick)!;
      expect(submit(s, a.show?.[other] ?? other).verdict).toBe('right');
    }
  });
  it('a long mixed session keeps going without repeats of a kind', () => {
    let s = startSession('last', 'long', 4, TPL), last = s.q!.templateId;
    for (let i = 0; i < 200; i++) { s = next(s); expect(s.q!.templateId).not.toBe(last); last = s.q!.templateId; }
  });
});
