import { describe, expect, it } from 'vitest';
import { canon, isRight } from '../check';
import { FALLACIES } from '../fallacies';
import { COURSE_PASS_PCT, COURSE_UNITS, emptyQuizSave, mergeQuizSave, readLesson, sanitizeQuizSave, unitResult, unitsPassed } from '../../domain/quizsave';
import { checkTapAnswer } from '../testutil';
import { BIASES } from './biases';
import { GLOSSARY, PASS_PCT, UNITS, lessonsDone, quizOpen, unitOpen, unitPassed } from './curriculum';
import { DISSONANCE } from './dissonance';
import { DISTORTIONS } from './distortions';
import { LORE_TEMPLATES } from './index';
import { MATH_FALLACIES } from './mathfallacies';
import { MYTHS } from './myths';
import { PARADOXES } from './paradoxes';
import { PERSUASION } from './persuasion';

const LISTS = { fallacies: FALLACIES, biases: BIASES, distortions: DISTORTIONS, dissonance: DISSONANCE, paradoxes: PARADOXES, 'fake proofs': MATH_FALLACIES, persuasion: PERSUASION };
// the font draws Basic Latin and Latin-1 only
const plain = (s: string) => /^[\x20-\x7E -ÿ]*$/.test(s);

describe('lore content', () => {
  for (const [label, list] of Object.entries(LISTS)) {
    it(`${label}: well formed`, () => {
      const names = new Set<string>(), keys = new Set<string>(), defs = new Set<string>();
      for (const e of list) {
        const mine = new Set<string>();
        expect(names.has(e.name), e.name).toBe(false); names.add(e.name);
        expect(defs.has(e.def), `${e.name}: same definition twice`).toBe(false); defs.add(e.def);
        for (const t of [e.name, e.def, e.ex, e.tip ?? '', ...(e.alt ?? [])]) expect(plain(t), `${e.name}: odd character in "${t}"`).toBe(true);
        expect(e.def.length, e.name).toBeGreaterThan(15); expect(e.def.length, `${e.name}: definition too long`).toBeLessThanOrEqual(100);
        expect(e.ex.length, e.name).toBeGreaterThan(20); expect(e.ex.length, `${e.name}: example too long`).toBeLessThanOrEqual(190);
        if (e.tip) { expect(e.tip.length, e.name).toBeGreaterThan(5); expect(e.tip.length, e.name).toBeLessThanOrEqual(100); }
        expect(e.lvl).toBeGreaterThanOrEqual(0); expect(e.lvl).toBeLessThanOrEqual(9);
        expect(e.unit, e.name).toBeTruthy();
        for (const n of [e.name, ...(e.alt ?? [])]) {
          const k = canon(n); if (mine.has(k)) continue; mine.add(k);   // (an alias that only differs by punctuation is harmless)
          expect(keys.has(k), `${n} is used twice`).toBe(false); keys.add(k);
          if (n.length > 6) expect(canon(e.ex).includes(k), `${e.name}: the example contains "${n}"`).toBe(false);
        }
      }
    });
  }
  it('myths: well formed', () => {
    const names = new Set<string>();
    expect(MYTHS.length).toBeGreaterThanOrEqual(40);
    for (const m of MYTHS) {
      expect(names.has(m.name), m.name).toBe(false); names.add(m.name);
      for (const t of [m.name, m.myth, m.fact]) expect(plain(t), `${m.name}: odd character`).toBe(true);
      expect(m.myth.length).toBeGreaterThan(10); expect(m.myth.length).toBeLessThanOrEqual(110); expect(m.fact.length).toBeGreaterThan(15); expect(m.fact.length).toBeLessThanOrEqual(110);
      expect(m.myth).not.toBe(m.fact);
    }
  });
  it('is big enough to be worth the course', () => {
    expect(FALLACIES.length).toBeGreaterThanOrEqual(60); expect(BIASES.length).toBeGreaterThanOrEqual(40); expect(PARADOXES.length).toBeGreaterThanOrEqual(35);
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(250);
  });
});

describe('lore questions', () => {
  for (const t of [...LORE_TEMPLATES, ...UNITS.flatMap(u => u.templates)]) {
    it(`${t.id}: fair questions`, () => {
      let made = 0;
      for (let i = 0; i < 300; i++) {
        const m = t.make((() => { let s = i * 104729 + 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(), i % 10);
        if (!m) continue;
        made++; const a = m.answer;
        expect(m.prompt.length).toBeGreaterThan(5); expect(m.explanation.length).toBeGreaterThan(3);
        if (a.kind === 'choice') { expect(new Set(a.options).size).toBe(a.options.length); expect(isRight(a, String(a.correct))).toBe(true); expect(isRight(a, String((a.correct + 1) % a.options.length))).toBe(false); }
        else if (a.kind === 'set') { expect(a.valid).toHaveLength(1); expect(isRight(a, a.show![a.valid[0]])).toBe(true); for (const k of Object.keys(a.alias ?? {})) expect(isRight(a, k)).toBe(true); expect(isRight(a, 'zzz')).toBe(false); }
        else checkTapAnswer(a);
      }
      expect(made, t.id).toBeGreaterThan(60);
    });
  }
});

describe('curriculum', () => {
  it('has distinct units that each teach something, in short lessons', () => {
    expect(new Set(UNITS.map(u => u.id)).size).toBe(UNITS.length);
    for (const u of UNITS) {
      expect(u.cards.length, u.id).toBeGreaterThanOrEqual(4); expect(u.lessons.length, u.id).toBeGreaterThanOrEqual(1);
      expect(u.intro.length, u.id).toBeGreaterThan(80); expect(plain(u.title + u.intro), u.id).toBe(true);
      for (const l of u.lessons) { expect(l.length, u.id).toBeGreaterThanOrEqual(3); expect(l.length, u.id).toBeLessThanOrEqual(7); }
      expect(u.lessons.flat()).toEqual(u.cards);   // every card is in exactly one lesson, in order
      expect(u.templates.length, u.id).toBeGreaterThanOrEqual(3);
    }
  });
  it('teaches every entry once: nothing is left out of the course', () => {
    const total = Object.values(LISTS).reduce((n, l) => n + l.length, 0) + MYTHS.length;
    expect(GLOSSARY).toHaveLength(total);
    for (const [label, list] of Object.entries(LISTS)) for (const e of list) expect(UNITS.some(u => u.id === e.unit), `${label}: ${e.name} has no unit "${e.unit}"`).toBe(true);
  });
  it('agrees with the numbers the save and achievements use', () => { expect(UNITS.length).toBe(COURSE_UNITS); expect(PASS_PCT).toBe(COURSE_PASS_PCT); });
  it('lets you take any unit, and opens its quiz when the lessons are read', () => {
    const [u0] = UNITS;
    // any unit can be taken at any time; a unit taught in parts starts from part 1 and opens each part when the one before it is passed
    const part2 = UNITS.findIndex(u => u.part === 2), first = UNITS.findIndex(u => !u.part), prev = UNITS[part2 - 1];
    expect(UNITS.slice(0, 5).every((u, i) => u.part || unitOpen({}, i))).toBe(true); expect(unitOpen({}, first)).toBe(true);
    expect(part2).toBeGreaterThan(0); expect(unitOpen({}, part2)).toBe(false); expect(unitOpen({ [prev.id]: [3, PASS_PCT - 1] }, part2)).toBe(false);
    expect(unitOpen({ [prev.id]: [3, PASS_PCT] }, part2)).toBe(true); expect(unitPassed({ [prev.id]: [3, 100] }, prev.id)).toBe(true);
    expect(quizOpen({}, u0)).toBe(false); expect(quizOpen({ [u0.id]: [u0.lessons.length, 0] }, u0)).toBe(true); expect(lessonsDone({}, 'x')).toBe(0);
  });
});

describe('course progress in the save', () => {
  it('only moves forward, keeps the best result, and merges across devices', () => {
    let a = readLesson(emptyQuizSave(), 'fal-basics', 1, 3);
    expect(a.course['fal-basics']).toEqual([2, 0]);
    a = readLesson(a, 'fal-basics', 0, 3); expect(a.course['fal-basics'][0]).toBe(2);   // reading an earlier lesson again does not undo it
    a = readLesson(a, 'fal-basics', 9, 3); expect(a.course['fal-basics'][0]).toBe(3);   // (never more than the unit has)
    a = unitResult(a, 'fal-basics', 10, 8); expect(a.course['fal-basics']).toEqual([3, 80]);
    a = unitResult(a, 'fal-basics', 10, 5); expect(a.course['fal-basics'][1]).toBe(80);
    expect(unitResult(a, 'fal-basics', 0, 0)).toBe(a);
    const b = unitResult(readLesson(emptyQuizSave(), 'formal', 0, 4), 'formal', 10, 7);
    const m = mergeQuizSave(a, b);
    expect(m.course).toEqual({ 'fal-basics': [3, 80], formal: [1, 70] }); expect(unitsPassed(m)).toBe(2);
  });
  it('is cleaned when loaded', () => {
    const s = sanitizeQuizSave({ course: { ok: [3, 90], 'BAD KEY': [1, 1], big: [99, 999], bad: 'x', neg: [-5, 'a'] } });
    expect(s.course).toEqual({ ok: [3, 90], big: [30, 100], neg: [0, 0] });
    expect(sanitizeQuizSave({}).course).toEqual({});
  });
});
