import { describe, expect, it } from 'vitest';
import { applyRound, dayBefore, emptyQuizSave, masteryWeights, mergeQuizSave, QUIZ_XP_DAY_CAP, roundXp, sanitizeQuizSave } from '../domain/quizsave';
import { isRight } from './check';
import { checkTapAnswer } from './testutil';
import { generate, TEMPLATES } from './generate';
import { isPrime, toRoman } from './math';
import { rngFrom } from './rng';
import { next, questionKey, startSession, submit, answerText } from './session';

const SEEDS = 1000;

describe('generator', () => {
  it('is the same for the same seed and different for another', () => {
    expect(generate('a1', 3)).toEqual(generate('a1', 3));
    expect(rngFrom('x')()).toBe(rngFrom('x')());
    const ids = new Set(Array.from({ length: 40 }, (_, i) => generate(`s${i}`, 3).prompt));
    expect(ids.size).toBeGreaterThan(20);
  });

  for (const t of TEMPLATES) {
    it(`${t.id}: ${SEEDS} seeds give fair questions`, () => {
      let made = 0;
      for (let i = 0; i < SEEDS; i++) {
        const d = i % 10, r = rngFrom(`${t.id}/${i}`), m = t.make(r, d);
        if (!m) continue;
        made++;
        expect(m.prompt.length).toBeGreaterThan(5);
        expect(m.explanation.length).toBeGreaterThan(3);
        const a = m.answer;
        if (a.kind === 'choice') {
          expect(new Set(a.options).size).toBe(a.options.length);   // no option twice
          expect(a.options.length).toBeGreaterThanOrEqual(2);
          expect(a.correct).toBeGreaterThanOrEqual(0); expect(a.correct).toBeLessThan(a.options.length);
          a.options.forEach((_, k) => expect(isRight(a, String(k))).toBe(k === a.correct));
        } else if (a.kind === 'number') {
          expect(Number.isFinite(a.value)).toBe(true);
          expect(isRight(a, String(a.value))).toBe(true); expect(isRight(a, String(a.value + 1))).toBe(false);
        } else if (a.kind === 'multi' || a.kind === 'order' || a.kind === 'match') { checkTapAnswer(a);
        } else if (a.kind === "set") {
          expect(a.valid.length).toBeGreaterThanOrEqual(1);
          expect(new Set(a.valid).size).toBe(a.valid.length);
          for (const v of a.valid) expect(isRight(a, v)).toBe(true);
          expect(isRight(a, '')).toBe(false); expect(isRight(a, 'zzz')).toBe(false);
        }
      }
      expect(made).toBeGreaterThan(SEEDS * 0.5);   // a template that rarely has a fair question is a bug
    });
  }

  it('checks answers against an independent calculation', () => {
    for (let i = 0; i < SEEDS; i++) {
      const q = generate(`ind${i}`, i % 10, { templates: TEMPLATES.filter(t => /prime$|add|mul|roman|binary|percent|square/.test(t.id)) }), a = q.answer;
      const nums = (q.prompt.match(/\d+/g) ?? []).map(Number);
      if (q.templateId === 'math.add') expect(a).toMatchObject({ value: nums[0] + nums[1] });
      if (q.templateId === 'math.mul') expect(a).toMatchObject({ value: nums[0] * nums[1] });
      if (q.templateId === 'math.percent') expect(a).toMatchObject({ value: (nums[0] * nums[1]) / 100 });
      if (q.templateId === 'math.binary') expect(a).toMatchObject({ value: parseInt(q.prompt.match(/Binary ([01]+)/)![1], 2) });
      if (q.templateId === 'math.roman') expect(toRoman((a as { value: number }).value)).toBe(q.prompt.match(/numeral ([IVXLCDM]+)/)![1]);
      if (q.templateId === 'math.prime' && a.kind === 'set') {
        const [lo, hi] = nums;
        const all = []; for (let n = lo; n <= hi; n++) if (isPrime(n)) all.push(String(n));
        expect(a.valid).toEqual(all);
      }
      if (q.templateId === 'math.square' && a.kind === 'set') { const [lo, hi] = nums; for (const v of a.valid) { const n = +v; expect(Math.sqrt(n) % 1).toBe(0); expect(n >= lo && n <= hi).toBe(true); } }
    }
  });

  it('accepts typed numbers the way people write them', () => {
    const a = { kind: 'number', value: 1500, tol: 0 } as const;
    expect(isRight(a, ' 1,500 ')).toBe(true); expect(isRight(a, '1500.0')).toBe(true); expect(isRight(a, '1e3')).toBe(false); expect(isRight(a, 'abc')).toBe(false);
    expect(isRight({ kind: 'set', valid: ['2/3'] }, ' 2 / 3 ')).toBe(true);
  });
});

describe('session', () => {
  const play = (mode: 'classic' | 'last' | 'dont', right: (s: ReturnType<typeof startSession>) => string, n = 30) => {
    let s = startSession(mode, 'seed', 2);
    for (let i = 0; i < n && !s.over; i++) {
      const r = submit(s, right(s)); s = r.s;
      if (!s.over) s = next(s);
    }
    return s;
  };
  const rightOf = (s: ReturnType<typeof startSession>) => { const a = s.q!.answer; return a.kind === 'choice' ? String(a.correct) : a.kind === 'number' ? String(a.value) : a.kind === 'set' ? a.valid[0] : a.kind === 'word' ? a.sample[0] : a.kind === 'multi' ? a.correct.join(',') : a.kind === 'order' ? a.correct.join(',') : a.kind === 'match' ? a.pairs.join(',') : ''; };
  const wrongOf = (s: ReturnType<typeof startSession>) => { const a = s.q!.answer; return a.kind === 'choice' ? String((a.correct + 1) % a.options.length) : 'nope'; };

  it('classic ends after 10 questions and counts them', () => {
    const s = play('classic', rightOf);
    expect(s.over).toBe(true); expect(s.answered).toBe(10); expect(s.correct).toBe(10); expect(s.bestStreak).toBe(10); expect(s.score).toBeGreaterThan(100);
    expect(Object.values(s.tally).reduce((n, [a]) => n + a, 0)).toBe(10);
  });
  it('last stand ends on the first mistake', () => {
    let s = startSession('last', 'x', 0);
    s = next(submit(s, rightOf(s)).s);
    const r = submit(s, wrongOf(s));
    expect(r.verdict).toBe('wrong'); expect(r.s.over).toBe(true); expect(r.s.streak).toBe(0);
  });
  it('does not repeat a kind twice in a row', () => {
    let s = startSession('classic', 'rep', 3); let last = s.q!.templateId;
    for (let i = 0; i < 60; i++) { s = next(s); expect(s.q!.templateId).not.toBe(last); last = s.q!.templateId; }
  });
  it("Don't Match Bóbr: his pick is fixed before you answer, and giving it loses", () => {
    for (let i = 0; i < 50; i++) {
      const s = startSession('dont', `d${i}`, 3), q = s.q!;
      expect(q.answer.kind).toBe('set');
      const a = q.answer as { valid: string[] };
      expect(a.valid.length).toBeGreaterThanOrEqual(2);
      expect(s.bobrPick).not.toBeNull(); expect(a.valid).toContain(s.bobrPick);
      expect(startSession('dont', `d${i}`, 3).bobrPick).toBe(s.bobrPick);   // committed: the same every time
      expect(submit(s, s.bobrPick!).verdict).toBe('matched');
      expect(submit(s, a.valid.find(v => v !== s.bobrPick)!).verdict).toBe('right');
      expect(submit(s, 'zzz').verdict).toBe('wrong');
    }
  });
  it('shows a right answer for every kind', () => { for (let i = 0; i < 30; i++) expect(answerText(generate(`t${i}`, 5)).length).toBeGreaterThan(0); });
});

describe('quiz save', () => {
  const round = (over = {}) => ({ mode: 'classic', score: 100, answered: 10, correct: 8, bestStreak: 5, tally: { 'math.add': [5, 4] as [number, number], 'math.mul': [5, 4] as [number, number] }, ...over });
  it('folds a round in and pays XP up to the daily cap', () => {
    expect(roundXp(round())).toBe(8); expect(roundXp(round({ correct: 10 }))).toBe(13); expect(roundXp(round({ answered: 0, correct: 0 }))).toBe(0);
    let save = emptyQuizSave(), total = 0;
    for (let i = 0; i < 6; i++) { const r = applyRound(save, round({ correct: 10 }), '2026-11-29'); save = r.save; total += r.xp; }
    expect(total).toBe(QUIZ_XP_DAY_CAP); expect(save.played).toBe(6); expect(save.mastery['math.add']).toEqual([30, 24]); expect(save.best.classic).toBe(100);
    const tomorrow = applyRound(save, round(), '2026-11-30');
    expect(tomorrow.xp).toBe(8); expect(tomorrow.save.xpToday).toBe(8);
  });
  it('remembers the longest Word Climb word and never lowers it', () => {
    let save = applyRound(emptyQuizSave(), { ...round(), mode: 'wordle', longest: 6 }, '2026-11-29').save;
    expect(save.climb).toBe(6);
    save = applyRound(save, { ...round(), mode: 'wordle', longest: 5 }, '2026-11-29').save; expect(save.climb).toBe(6);
    save = applyRound(save, { ...round(), mode: 'wordle', longest: 99 }, '2026-11-29').save; expect(save.climb).toBe(10);
    expect(sanitizeQuizSave({ climb: 50 }).climb).toBe(10); expect(sanitizeQuizSave({ climb: -3 }).climb).toBe(0);
    expect(mergeQuizSave({ ...emptyQuizSave(), climb: 4 }, { ...emptyQuizSave(), climb: 7 }).climb).toBe(7);
  });
  it('survives garbage', () => {
    for (const bad of [null, 5, 'x', [], { played: 'a', best: 3, mastery: { 'bad key!': [1, 1], ok: [5, 99], x: 'y' }, day: 'soon', xpToday: 9999 }]) {
      const s = sanitizeQuizSave(bad);
      expect(s.played).toBeGreaterThanOrEqual(0); expect(s.xpToday).toBeLessThanOrEqual(QUIZ_XP_DAY_CAP);
      for (const [a, c] of Object.values(s.mastery)) expect(c).toBeLessThanOrEqual(a);
    }
    expect(sanitizeQuizSave({ mastery: { ok: [5, 99] } }).mastery.ok).toEqual([5, 5]);
  });
  it('merges two devices without adding anything twice', () => {
    const a = { ...emptyQuizSave(), played: 3, correct: 20, answered: 30, best: { classic: 90 }, mastery: { k: [10, 5] as [number, number] }, day: '2026-11-29', xpToday: 10 };
    const b = { ...emptyQuizSave(), played: 5, correct: 15, answered: 40, best: { classic: 70, last: 40 }, mastery: { k: [12, 6] as [number, number], j: [1, 1] as [number, number] }, day: '2026-11-28', xpToday: 30 };
    const m = mergeQuizSave(a, b);
    expect(m).toMatchObject({ played: 5, correct: 20, answered: 40, best: { classic: 90, last: 40 }, day: '2026-11-29', xpToday: 10 });
    expect(m.mastery).toEqual({ k: [12, 6], j: [1, 1] });
    expect(mergeQuizSave(m, m)).toEqual(m);
  });
});

describe('no repeats', () => {
  it('never asks the same question twice while others are left, across topics', () => {
    let s = startSession('last', 'norepeat', 3, TEMPLATES);
    const keys = new Set<number>();
    for (let i = 0; i < 300; i++) {
      expect(keys.has(questionKey(s.q!)), `${i}: ${s.q!.prompt}`).toBe(false);
      keys.add(questionKey(s.q!));
      s = next(s);
    }
  });
  it('remembers earlier rounds, and starts the pool over when it runs dry', () => {
    const first = startSession('classic', 'r1', 1, TEMPLATES);
    const second = startSession('classic', 'r2', 1, TEMPLATES, [questionKey(first.q!)]);
    for (let i = 0; i < 40; i++) { const a = startSession('classic', `x${i}`, 1, TEMPLATES, [questionKey(first.q!)]); expect(questionKey(a.q!)).not.toBe(questionKey(first.q!)); }
    expect(second.q).toBeTruthy();
    // a tiny pool: a single template with 8 possible planets/units still keeps going
    const tiny = TEMPLATES.filter(t => t.id === 'sci.planet.order');
    let s = startSession('last', 'tiny', 0, tiny);
    for (let i = 0; i < 40; i++) s = next(s);
    expect(s.q).toBeTruthy();
  });
});

describe('Daily Challenge', () => {
  const day = (mode = 'daily', answered = 10, score = 100) => ({ mode, score, answered, correct: 8, bestStreak: 5, tally: {} as Record<string, [number, number]> });
  it('gives everyone the same ten questions on a day, and different ones on another', () => {
    const ask = (seed: string) => { let s = startSession('daily', seed, 3, TEMPLATES, []); const out: string[] = []; for (let i = 0; i < 10; i++) { out.push(s.q!.prompt); s = next(s); } return out; };
    expect(ask('daily-2026-11-30')).toEqual(ask('daily-2026-11-30'));
    expect(ask('daily-2026-11-30')).not.toEqual(ask('daily-2026-12-01'));
  });
  it('counts a full round once a day toward a streak, and a missed day starts over', () => {
    let save = emptyQuizSave();
    save = applyRound(save, day(), '2026-11-30', '2026-11-30').save; expect(save).toMatchObject({ dayDone: '2026-11-30', dayScore: 100, streak: 1 });
    save = applyRound(save, day('daily', 10, 140), '2026-11-30', '2026-11-30').save; expect(save).toMatchObject({ dayScore: 140, streak: 1 });   // again the same day: better score, same streak
    save = applyRound(save, day('daily', 10, 60), '2026-11-30', '2026-11-30').save; expect(save.dayScore).toBe(140);
    save = applyRound(save, day(), '2026-12-01', '2026-12-01').save; expect(save).toMatchObject({ dayDone: '2026-12-01', streak: 2 });
    save = applyRound(save, day(), '2026-12-02', '2026-12-02').save; expect(save.streak).toBe(3);
    save = applyRound(save, day(), '2026-12-05', '2026-12-05').save; expect(save.streak).toBe(1);   // days missed
  });
  it('is not finished by a partial round or another mode', () => {
    expect(applyRound(emptyQuizSave(), day('daily', 6), '2026-11-30').save.streak).toBe(0);
    expect(applyRound(emptyQuizSave(), day('classic', 10), '2026-11-30').save.streak).toBe(0);
  });
  it('merges streaks from the later day and survives garbage', () => {
    const a = { ...emptyQuizSave(), dayDone: '2026-12-01', dayScore: 90, streak: 4 }, b = { ...emptyQuizSave(), dayDone: '2026-11-30', dayScore: 120, streak: 9 };
    expect(mergeQuizSave(a, b)).toMatchObject({ dayDone: '2026-12-01', dayScore: 90, streak: 4 });
    expect(mergeQuizSave({ ...a, dayScore: 70, streak: 5 }, a)).toMatchObject({ dayScore: 90, streak: 5 });
    expect(sanitizeQuizSave({ dayDone: 'someday', streak: -4, dayScore: 'x' })).toMatchObject({ dayDone: '', streak: 0, dayScore: 0 });
  });
  it('knows the day before, across month and year ends', () => { expect([dayBefore('2026-03-01'), dayBefore('2027-01-01'), dayBefore('2024-03-01')]).toEqual(['2026-02-28', '2026-12-31', '2024-02-29']); });
});

describe('Practise mistakes', () => {
  it('weights the kinds you miss, and ignores ones with too few answers', () => {
    const w = masteryWeights({ 'math.add': [10, 10], 'math.mul': [10, 0], 'math.sub': [10, 5], 'geo.flag.pick': [1, 0] }, 4);
    expect(w).toEqual({ 'math.add': 1, 'math.mul': 5, 'math.sub': 3 });
    expect(masteryWeights({ x: [10, 0] }, 0)).toEqual({ x: 1 });
  });
  it('picks weak kinds much more often, and the same seed still gives the same question', () => {
    const weights = { 'math.add': 0.05 }, counts: Record<string, number> = {};
    for (let i = 0; i < 400; i++) { const q = generate(`w${i}`, 3, { templates: TEMPLATES.filter(t => t.domain === 'math'), weights }); counts[q.templateId] = (counts[q.templateId] ?? 0) + 1; }
    expect(counts['math.add'] ?? 0).toBeLessThan(400 / 13 / 3);
    expect(generate('same', 3, { weights })).toEqual(generate('same', 3, { weights }));
  });
});

import { addChallenge, challengeReport, clearChecked, MAX_CHALLENGES, setChallenge } from '../domain/quizsave';
import { forgive } from './session';

describe('challenges', () => {
  const ch = (k: number, v: 'also' | 'wrong' | 'unclear' = 'wrong') => ({ k, t: 'geo.capital.recall', p: 'What is the capital of X?', a: 'Y', m: 'Z', v, n: '' });
  it('keeps the newest first, one per question and verdict, and a capped list', () => {
    let s = emptyQuizSave();
    s = addChallenge(s, ch(1), '2026-11-30'); s = addChallenge(s, ch(2), '2026-11-30'); s = addChallenge(s, ch(1), '2026-12-01');
    expect(s.flags.map(c => c.k)).toEqual([1, 2]); expect(s.flags[0]).toMatchObject({ d: '2026-12-01', s: 'open' });
    s = addChallenge(s, ch(1, 'unclear'), '2026-12-01'); expect(s.flags).toHaveLength(3);
    for (let i = 10; i < 80; i++) s = addChallenge(s, ch(i), '2026-12-02'); expect(s.flags).toHaveLength(MAX_CHALLENGES);
  });
  it('counts an accepted answer from then on, a few per question', () => {
    let s = addChallenge(emptyQuizSave(), ch(7, 'also'), '2026-11-30', 'cotedivoire');
    expect(s.accept['7']).toEqual(['cotedivoire']);
    s = addChallenge(s, ch(7, 'also'), '2026-11-30', 'ivorycoast'); s = addChallenge(s, ch(7, 'also'), '2026-11-30', 'ivorycoast'); expect(s.accept['7']).toEqual(['cotedivoire', 'ivorycoast']);
  });
  it('checks, reopens, deletes and clears; the open ones make a report', () => {
    let s = addChallenge(addChallenge(emptyQuizSave(), { ...ch(1), n: 'check the year' }, '2026-11-30'), ch(2), '2026-11-30');
    s = setChallenge(s, 1, 'wrong', 'checked'); expect(s.flags.find(c => c.k === 1)!.s).toBe('checked');
    expect(challengeReport(s.flags)).toBe('[wrong] geo.capital.recall | What is the capital of X? | quiz: Y | me: Z'); expect(challengeReport(addChallenge(emptyQuizSave(), { ...ch(3), n: 'old' }, 'd').flags)).toContain('| old');
    expect(clearChecked(s).flags.map(c => c.k)).toEqual([2]); expect(setChallenge(s, 2, 'wrong', null).flags.map(c => c.k)).toEqual([1]); expect(setChallenge(s, 1, 'wrong', 'open').flags[1].s).toBe('open');
  });
  it('survive a round, a merge and garbage', () => {
    const s = addChallenge(emptyQuizSave(), ch(5, 'also'), '2026-11-30', 'x');
    const after = applyRound(s, { mode: 'classic', score: 10, answered: 2, correct: 1, bestStreak: 1, tally: {} }, '2026-11-30').save;
    expect(after.flags).toEqual(s.flags); expect(after.accept).toEqual(s.accept);
    const other = setChallenge(addChallenge(emptyQuizSave(), ch(5, 'also'), '2026-12-01'), 5, 'also', 'checked');
    const m = mergeQuizSave(s, other); expect(m.flags).toHaveLength(1); expect(m.flags[0].s).toBe('checked'); expect(m.accept['5']).toEqual(['x']);
    expect(sanitizeQuizSave({ flags: [{ k: 1, t: 'a.b', p: 'x'.repeat(500), v: 'wrong', s: 'checked' }, { k: 'no' }, { k: 2, t: 'BAD T', v: 'wrong' }, { k: 3, t: 'a', v: 'nonsense' }], accept: { 12: ['ok', 5, ''], 'x y': ['no'] } }))
      .toMatchObject({ flags: [{ k: 1, p: 'x'.repeat(140), s: 'checked' }], accept: { 12: ['ok'] } });
  });
  it('an accepted answer is counted, and taking a miss back restores life, streak and points once', () => {
    let s = startSession('last', 'ch1', 2, TEMPLATES.filter(t => t.id === 'math.add'));
    const q = s.q!, a = q.answer as { value: number };
    expect(submit(s, String(a.value + 1)).verdict).toBe('wrong');
    expect(submit(s, String(a.value + 1), [String(a.value + 1)]).verdict).toBe('right');   // accepted
    let r = submit(s, String(a.value + 1)); expect(r.s.over).toBe(true);
    const f = forgive(r.s); expect(f).toMatchObject({ over: false, lives: 1, correct: 1, streak: 1 }); expect(f.score).toBeGreaterThan(0); expect(f.tally['math.add']).toEqual([1, 1]);
    expect(forgive(f)).toBe(f);   // once per question
    r = submit(s, String(a.value)); expect(forgive(r.s)).toBe(r.s);   // nothing to forgive when it was right
    const c = startSession('classic', 'ch2', 2, TEMPLATES.filter(t => t.id === 'math.add')); const w = submit(c, 'x');
    expect(forgive(w.s)).toMatchObject({ correct: 1, answered: 1 });
  });
});

import { setFix } from '../domain/quizsave';
import { applyFix, promptKey } from './session';
import { lookupUrl } from '../screens/lookup';

describe('local fixes', () => {
  const choiceQ = () => generate('fx1', 2, { templates: TEMPLATES.filter(t => t.id === 'math.notprime') });
  it('a fix changes the right answer of the same wording, if the answer fits the question', () => {
    const q = choiceQ(), a = q.answer as { kind: 'choice'; options: string[]; correct: number }, other = (a.correct + 1) % 4;
    const fixed = applyFix(q, { [String(promptKey(q))]: a.options[other] });
    expect((fixed.answer as typeof a).correct).toBe(other); expect(fixed.explanation).toContain('Corrected on this device');
    expect(applyFix(q, { [String(promptKey(q))]: 'not an option' })).toBe(q);   // a choice can only take an answer that is among its options
    expect(applyFix(q, {})).toBe(q); expect(applyFix(q, undefined)).toBe(q);
    const n = generate('fx2', 2, { templates: TEMPLATES.filter(t => t.id === 'math.add') }), nf = applyFix(n, { [String(promptKey(n))]: ' 1,000 ' });
    expect(isRight(nf.answer, '1000')).toBe(true); expect(isRight(nf.answer, String((n.answer as { value: number }).value))).toBe(false);
    const w = generate('fx3', 4, { templates: TEMPLATES.filter(t => t.id === 'fact.general.recall') }), wf = applyFix(w, { [String(promptKey(w))]: 'Zorbo' });
    if (w.answer.kind === 'set') { expect(isRight(wf.answer, 'zorbo')).toBe(true); expect(wf.answer.kind === 'set' && wf.answer.show?.zorbo).toBe('Zorbo'); }
  });
  it('a list of answers gets one more, and a session uses the fix from its first question', () => {
    const q = generate('fx4', 2, { templates: TEMPLATES.filter(t => t.id === 'math.prime') }), f = applyFix(q, { [String(promptKey(q))]: '9999' });
    expect(isRight(f.answer, '9999')).toBe(true); for (const v of (q.answer as { valid: string[] }).valid) expect(isRight(f.answer, v)).toBe(true);
    const s = startSession('classic', 'fx5', 2, TEMPLATES.filter(t => t.id === 'math.add')), key = String(promptKey(s.q!));
    const t = startSession('classic', 'fx5', 2, TEMPLATES.filter(t => t.id === 'math.add'), [], undefined, { [key]: '42' });
    expect(isRight(t.q!.answer, '42')).toBe(true);
  });
  it('keeps, replaces and takes back a fix, marking its contest checked; capped, and survives garbage and a merge', () => {
    let s = addChallenge(emptyQuizSave(), { ...{ k: 1, t: 'a.b', p: 'P', a: 'A', m: 'M', v: 'wrong' as const, n: '' }, f: 77 }, '2026-12-01');
    s = setFix(s, 77, ' Berne '); expect(s.fixes).toEqual({ '77': 'Berne' }); expect(s.flags[0].s).toBe('checked');
    s = setFix(s, 77, 'Bern'); expect(s.fixes['77']).toBe('Bern'); expect(setFix(s, 77, null).fixes).toEqual({});
    for (let i = 0; i < 60; i++) s = setFix(s, 1000 + i, 'x'); expect(Object.keys(s.fixes).length).toBe(40);
    expect(sanitizeQuizSave({ fixes: { 5: 'ok', x: 'no', 6: '', 7: 3, 8: 'y'.repeat(90) } }).fixes).toEqual({ '5': 'ok' });
    expect(mergeQuizSave({ ...emptyQuizSave(), fixes: { '1': 'a' } }, { ...emptyQuizSave(), fixes: { '2': 'b' } }).fixes).toEqual({ '1': 'a', '2': 'b' });
    expect(applyRound(s, { mode: 'classic', score: 1, answered: 1, correct: 1, bestStreak: 1, tally: {} }, '2026-12-01').save.fixes).toEqual(s.fixes);
  });
  it('lookup links go to the chosen site with only the question and answer text', () => {
    expect(lookupUrl('wikipedia', 'What is X?', 'Y')).toBe('https://en.wikipedia.org/w/index.php?search=What%20is%20X%3F%20Y');
    expect(lookupUrl('duckduckgo', 'What is X?', 'Y')).toBe('https://duckduckgo.com/?q=What%20is%20X%3F%20Y'); expect(lookupUrl('perplexity', 'a', 'b')).toBe('https://www.perplexity.ai/search?q=a%20b');
  });
});

import { achievementProgress, isConditionMet } from '../domain/achievements';
import { initialStats } from '../domain/progress';

describe('quiz achievements', () => {
  const ctx = (quiz: Partial<ReturnType<typeof emptyQuizSave>>) => ({ stats: initialStats(), maxHabitStreak: 0, quiz: { ...emptyQuizSave(), ...quiz } });
  const met = (id: string, quiz: Partial<ReturnType<typeof emptyQuizSave>>) => isConditionMet(id, ctx(quiz));
  it('unlock at their thresholds and not before', () => {
    const cases: [string, Partial<ReturnType<typeof emptyQuizSave>>, Partial<ReturnType<typeof emptyQuizSave>>][] = [
      ['quiz_played_10', { played: 10 }, { played: 9 }], ['quiz_played_50', { played: 50 }, { played: 49 }], ['quiz_500', { correct: 500 }, { correct: 499 }], ['quiz_2000', { correct: 2000 }, { correct: 1999 }],
      ['quiz_streak_25', { bestStreak: 25 }, { bestStreak: 24 }], ['quiz_daily_7', { streak: 7 }, { streak: 6 }], ['quiz_daily_30', { streak: 30 }, { streak: 29 }],
      ['quiz_climb_6', { climb: 6 }, { climb: 5 }], ['quiz_climb_10', { climb: 10 }, { climb: 9 }], ['quiz_mystery_400', { best: { mystery: 400 } }, { best: { mystery: 399 } }],
      ['quiz_chain_100', { best: { chain: 100 } }, { best: { chain: 90 } }], ['quiz_nameall_200', { best: { nameall: 200 } }, { best: { nameall: 190 } }],
      ['quiz_modes_6', { best: Object.fromEntries('abcdef'.split('').map(k => [k, 1])) }, { best: Object.fromEntries('abcde'.split('').map(k => [k, 1])) }],
      ['quiz_modes_10', { best: Object.fromEntries('abcdefghijk'.split('').map(k => [k, 1])) }, { best: Object.fromEntries('abcdefghij'.split('').map(k => [k, 1])) }],
      ['quiz_where_15000', { best: { where: 15000 } }, { best: { where: 14999 } }], ['quiz_where_22000', { best: { where: 22000 } }, { best: { where: 21999 } }],
      ['quiz_kinds_10', { mastery: Object.fromEntries('abcdefghij'.split('').map(k => [k, [10, 5] as [number, number]])) }, { mastery: Object.fromEntries('abcdefghij'.split('').map((k, i) => [k, [i ? 10 : 9, 5] as [number, number]])) }],
    ];
    for (const [id, yes, no] of cases) { expect(met(id, yes), `${id} yes`).toBe(true); expect(met(id, no), `${id} no`).toBe(false); }
    expect(met('quiz_editor', {})).toBe(false); expect(met('quiz_editor', { fixes: { '1': 'x' } })).toBe(true);
    expect(met('quiz_editor', { flags: [{ k: 1, t: 'a', p: '', a: '', m: '', v: 'wrong', n: '', d: '', s: 'checked' }] })).toBe(true);
    expect(met('quiz_editor', { flags: [{ k: 1, t: 'a', p: '', a: '', m: '', v: 'wrong', n: '', d: '', s: 'open' }] })).toBe(false);
  });
  it('show progress for the counted ones, capped at the target', () => {
    expect(achievementProgress('quiz_500', ctx({ correct: 320 }))).toEqual({ current: 320, target: 500 }); expect(achievementProgress('quiz_500', ctx({ correct: 900 }))).toEqual({ current: 500, target: 500 });
    expect(achievementProgress('quiz_climb_6', ctx({ climb: 4 }))).toEqual({ current: 4, target: 6 }); expect(achievementProgress('quiz_editor', ctx({}))).toBeNull();
  });
});
