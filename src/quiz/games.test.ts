import { describe, expect, it } from 'vitest';
import countriesRaw from '../../public/quiz/geo/countries.json?raw';
import wordsRaw from '../../public/quiz/words/words.txt?raw';
import { borderMoves, borderStep, letterStep, startCountry, startWord } from './chain';
import { countryIndex, geoTemplates, type Country } from './geo';
import { generate, TEMPLATES } from './generate';
import { CLUE_POINTS, clues, guess, newMystery, pickMysteries, reveal } from './mystery';
import { name, nameable, targetFor } from './nameall';
import { parseWords, wordTemplates } from './words';

const countries: Country[] = JSON.parse(countriesRaw), byId = new Map(countries.map(c => [c.id, c])), index = countryIndex(countries);
const words = parseWords(wordsRaw);
const get = (n: string) => index.get(n.toLowerCase().replace(/[^a-z]/g, ''))!;

describe('Category Chain', () => {
  it('border chains: the next country must border the last and be unused', () => {
    const fr = get('france'), used = new Set([fr.id]);
    expect(borderStep(index, byId, fr, 'Spain', used).ok?.id).toBe('ES'); expect(borderStep(index, byId, fr, 'germany', used).ok?.id).toBe('DE');
    expect(borderStep(index, byId, fr, 'Poland', used).error).toBe('unrelated'); expect(borderStep(index, byId, fr, 'Atlantis', used).error).toBe('unknown');
    expect(borderStep(index, byId, fr, 'france', used).error).toBe('used'); expect(borderStep(index, byId, fr, 'UK', used).error).toBe('unrelated');
    expect(borderStep(index, byId, get('burma'), 'thailand', new Set()).ok?.id).toBe('TH');   // other names work
    expect(borderMoves(byId, fr, new Set(['ES', 'DE'])).map(c => c.id)).not.toContain('ES');
    expect(borderMoves(byId, get('portugal'), new Set(['ES']))).toEqual([]);   // a dead end is noticed
  });
  it('last-letter chains: a listed word that starts with the last letter, used once', () => {
    const all = words.all;
    expect(letterStep(all, 'planet', 'tiger', new Set()).ok).toBe('tiger'); expect(letterStep(all, 'planet', 'Apple', new Set()).error).toBe('unrelated');
    expect(letterStep(all, 'planet', 'tzzzq', new Set()).error).toBe('unknown'); expect(letterStep(all, 'planet', 'tiger', new Set(['tiger'])).error).toBe('used'); expect(letterStep(all, 'planet', 'to', new Set()).error).toBe('unknown');
  });
  it('starts are seeded and sensible', () => {
    for (let i = 0; i < 50; i++) { const c = startCountry(countries, `s${i}`); expect(c.nb.length).toBeGreaterThanOrEqual(3); expect(startCountry(countries, `s${i}`)).toBe(c); const w = startWord(words.common, `w${i}`); expect(w).toHaveLength(5); expect(words.all.has(w)).toBe(true); }
  });
});

describe('Mystery Answer', () => {
  it('has six clues, the last one the flag, none that name the country', () => {
    for (const c of countries) {
      const cl = clues(c, byId); expect(cl).toHaveLength(CLUE_POINTS.length); expect(cl[5]).toEqual({ kind: 'flag', id: c.id });
      for (const x of cl) if (x.kind === 'text') { expect(x.text.toLowerCase(), c.id).not.toContain(c.name.toLowerCase()); expect(x.text.length).toBeGreaterThan(10); }
    }
  });
  it('pays less for every clue used, and a miss on the last clue ends it', () => {
    let m = newMystery(get('france')), r = guess(m, 'germany', index); expect(r.result).toBe('wrong'); m = r.m; expect(m.shown).toBe(2);
    expect(guess(m, 'zzz', index).result).toBe('unknown'); expect(guess(m, 'zzz', index).m).toBe(m);   // not a country: nothing happens
    r = guess(m, 'FRANCE', index); expect(r.result).toBe('right'); expect(r.m).toMatchObject({ status: 'won', points: 80 });
    let l = newMystery(get('france')); for (let i = 0; i < 5; i++) l = reveal(l); expect(l.shown).toBe(6); expect(guess(l, 'spain', index).m.status).toBe('lost'); expect(guess(newMystery(get('france')), 'france', index).m.points).toBe(100);
  });
  it('picks five different well-known countries, seeded', () => {
    const a = pickMysteries(countries, 'g1'); expect(new Set(a.map(c => c.id)).size).toBe(5); expect(pickMysteries(countries, 'g1')).toEqual(a);
  });
});

describe('Name Them All', () => {
  const geo = geoTemplates({ countries, flags: {} }), wd = wordTemplates(words);
  it('takes only complete lists, and counts every answer once', () => {
    let found = 0;
    for (let i = 0; i < 400; i++) {
      const q = generate(`n${i}`, i % 10, { templates: [...TEMPLATES, ...geo, ...wd], need: nameable });
      expect(nameable(q)).toBe(true);
      const a = q.answer, got = new Set<string>(); const t = targetFor(a, i % 10);
      expect(t).toBeGreaterThanOrEqual(4);
      if (a.kind === 'set') { expect(t).toBeLessThanOrEqual(a.valid.length); for (const v of a.valid.slice(0, t)) { const r = name(a, a.show?.[v] ?? v, got); expect(r.result).toBe('new'); got.add(r.key!); expect(name(a, a.show?.[v] ?? v, got).result).toBe('again'); } expect(name(a, 'zzzzq', got).result).toBe('wrong'); found++; }
      else if (a.kind === 'word') { const w = a.sample[0]; expect(name(a, w, got).result).toBe('new'); expect(name(a, w.toUpperCase(), new Set([w])).result).toBe('again'); found++; }
    }
    expect(found).toBe(400);
  });
  it('short lists ask for all of them, long ones for a share', () => {
    expect(targetFor({ kind: 'set', valid: ['a', 'b', 'c', 'd', 'e'] }, 0)).toBe(5); expect(targetFor({ kind: 'set', valid: Array.from({ length: 50 }, (_, i) => `x${i}`) }, 0)).toBe(5); expect(targetFor({ kind: 'set', valid: Array.from({ length: 50 }, (_, i) => `x${i}`) }, 9)).toBe(9);
  });
});
