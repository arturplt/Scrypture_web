import { describe, expect, it } from 'vitest';
import { generate, TEMPLATES } from './generate';
import { hintFor } from './hints';
import { isRight } from './check';
import { MATH_UNITS, PASS_PCT, UNITS, unitById, unitOpen, unitPassed } from './lore/curriculum';
import { checkTapAnswer } from './testutil';
import { unitsPassed, mathUnitsPassed } from '../domain/quizsave';

const plain = (s: string) => /^[\x20-\x7e -ÿ]*$/.test(s);

describe('hints', () => {
  it('every math template gets a hint; any hint is plain text and not the explanation', () => {
    for (const t of TEMPLATES) {
      let seen = 0;
      for (let i = 0; i < 40; i++) {
        let q;
        try { q = generate(`h${t.id}${i}`, i % 10, { templates: [t] }); } catch { continue; }   // (some templates cannot ask at the easiest levels)
        if (q.templateId !== t.id) continue;
        seen++;
        const h = hintFor(q);
        if (t.domain === 'math') expect(h, t.id).toBeTruthy();
        if (h) { expect(plain(h), t.id).toBe(true); expect(h).not.toBe(q.explanation); }   // (a question with no hint simply has no [i] button)
      }
      expect(seen, t.id).toBeGreaterThan(0);
    }
  });
  it('math hints are written for each math template', () => {
    for (const t of TEMPLATES.filter(t => t.domain === 'math')) {
      const q = generate('m1', 4, { templates: [t] });
      expect(hintFor(q)!.length, t.id).toBeGreaterThan(30);
    }
  });
});

describe('math course', () => {
  it('has well-formed units with unique ids that the quiz can find', () => {
    const ids = new Set(MATH_UNITS.map(u => u.id));
    expect(ids.size).toBe(MATH_UNITS.length);
    for (const u of MATH_UNITS) {
      expect(u.id.startsWith('ma-')).toBe(true);
      expect(unitById(u.id)).toBe(u);
      expect(UNITS.some(x => x.id === u.id)).toBe(false);
      expect(u.cards.length).toBeGreaterThanOrEqual(4);
      expect(u.intro.length).toBeGreaterThan(80);
      expect(u.templates.length).toBeGreaterThanOrEqual(1);
      for (const l of u.lessons) { expect(l.length).toBeGreaterThanOrEqual(3); expect(l.length).toBeLessThanOrEqual(7); }
      expect(u.lessons.flat()).toHaveLength(u.cards.length);
      for (const c of u.cards) {
        expect(c.def.length, c.name).toBeLessThanOrEqual(100);
        expect(c.ex!.length, c.name).toBeLessThanOrEqual(190);
        expect(c.tip!.length, c.name).toBeLessThanOrEqual(100);
        for (const x of [c.name, c.def, c.ex!, c.tip!]) expect(plain(x), `${c.name}: ${x}`).toBe(true);
      }
    }
  });
  it('opens one unit ahead within its own course', () => {
    expect(unitOpen({}, 0, MATH_UNITS)).toBe(true);
    expect(unitOpen({}, 1, MATH_UNITS)).toBe(true);
    expect(unitOpen({}, 2, MATH_UNITS)).toBe(false);
    expect(unitOpen({ [MATH_UNITS[0].id]: [1, PASS_PCT] }, 2, MATH_UNITS)).toBe(true);
    expect(unitPassed({ [MATH_UNITS[0].id]: [1, PASS_PCT] }, MATH_UNITS[0].id)).toBe(true);
  });
  it('is counted apart from the thinking course', () => {
    const q = { course: { 'ma-add': [1, 100], 'fal-basics': [1, 100] } as Record<string, [number, number]> };
    expect(unitsPassed(q)).toBe(1);
    expect(mathUnitsPassed(q)).toBe(1);
  });
  it('unit quizzes ask answerable, fair questions', () => {
    for (const u of MATH_UNITS) for (const t of u.templates) {
      let made = 0;
      for (let i = 0; i < 200; i++) {
        let s = i * 104729 + 7;
        const m = t.make(() => { s = (s * 16807) % 2147483647; return s / 2147483647; }, i % 10);
        if (!m) continue;
        made++; const a = m.answer;
        if (a.kind === 'number') expect(isRight(a, String(a.value)), t.id).toBe(true);
        else if (a.kind === 'set') { for (const v of a.valid) expect(isRight(a, v), `${t.id} ${v}`).toBe(true); expect(isRight(a, 'zzz')).toBe(false); }
        else if (a.kind === 'choice') { expect(new Set(a.options).size).toBe(a.options.length); expect(isRight(a, String(a.correct))).toBe(true); }
        else checkTapAnswer(a);
      }
      expect(made, t.id).toBeGreaterThan(60);
    }
  });
});
