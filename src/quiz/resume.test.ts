import { beforeEach, describe, expect, it } from 'vitest';
import { dailyWeights } from './daily';
import { TEMPLATES } from './generate';
import { clearRun, loadRun, restore, saveRun, snapshot } from './resume';
import { next, startSession, subjectOf, submit } from './session';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: k => void store.delete(k), clear: () => store.clear(), key: () => null, length: 0 };
});

describe('resuming a game', () => {
  it('deals the same question again, with the same counts, after a reload', () => {
    let s = startSession('classic', 'seed-1', 2, TEMPLATES, [], { 'math.add': 2 });
    for (let i = 0; i < 5; i++) { s = submit(s, '0').s; s = next(s); }   // five answered, the sixth question is on screen
    const run = JSON.parse(JSON.stringify(snapshot(s, 'mix', null, 1234)));   // (through JSON, as it is kept)
    const back = restore(run, TEMPLATES);
    expect(back.q).toEqual(s.q); expect(back.index).toBe(s.index); expect(back.answered).toBe(5); expect(back.score).toBe(s.score);
    expect(back.seen).toEqual(s.seen); expect(back.tally).toEqual(s.tally); expect(back.bobrPick).toBe(s.bobrPick);
    expect(next(back).q).toEqual(next(s).q);   // and the game goes on the same way
  });
  it('works for the first question too, and a timed mode', () => {
    for (const mode of ['classic', 'quick', 'dont', 'daily'] as const) {
      const s = startSession(mode, 'x1', 1, TEMPLATES);
      expect(restore(JSON.parse(JSON.stringify(snapshot(s, 'mix', null, 0))), TEMPLATES).q).toEqual(s.q);
    }
  });
  it('keeps a recent game only, and the Daily Challenge only on its day', () => {
    const s = startSession('classic', 'a', 1, TEMPLATES), now = 1_000_000;
    saveRun(snapshot(s, 'mix', { id: 'fal-basics', counts: true }, 50, now));
    expect(loadRun('2026-01-01', now + 1000)?.unit).toEqual({ id: 'fal-basics', counts: true });
    expect(loadRun('2026-01-01', now + 13 * 3_600_000)).toBeNull();
    clearRun(); expect(loadRun('2026-01-01', now)).toBeNull();
    saveRun(snapshot(startSession('daily', 'daily-2026-01-01', 3, TEMPLATES), 'mix', null, 0, now));
    expect(loadRun('2026-01-01', now)).not.toBeNull(); expect(loadRun('2026-01-02', now)).toBeNull();
    localStorage.setItem('quizRun', '{broken'); expect(loadRun('2026-01-01')).toBeNull();
  });
});

describe('Daily Challenge weights', () => {
  it('give every topic the same chance however many kinds of question it has', () => {
    const w = dailyWeights(TEMPLATES), total = new Map<string, number>();
    for (const t of TEMPLATES) total.set(t.domain, (total.get(t.domain) ?? 0) + w[t.id]);
    for (const v of total.values()) expect(v).toBeCloseTo(1, 6);
    expect(total.has('thinking') && total.has('fallacies') && total.has('math')).toBe(true);
  });
});

describe('Daily Challenge questions', () => {
  it('are ten different kinds of question, with no topic twice running', () => {
    for (let d = 0; d < 30; d++) {
      let s = startSession('daily', `daily-2026-03-${String(d + 1).padStart(2, '0')}`, 3, TEMPLATES, [], dailyWeights(TEMPLATES));
      const ids: string[] = [], doms: string[] = [];
      for (let i = 0; i < 10; i++) { ids.push(s.q!.templateId); doms.push(s.q!.domain); s = next(submit(s, '0').s); }
      expect(new Set(ids).size, ids.join()).toBe(10);
      doms.forEach((x, i) => { if (i) expect(x, doms.join()).not.toBe(doms[i - 1]); });
    }
  });
});

describe('what was asked comes up less often', () => {
  it('remembers the subjects asked, and deals those asked longest ago more often', () => {
    const lore = TEMPLATES.filter(t => t.id.startsWith('fal.') || t.id.startsWith('lore.'));
    let s = startSession('classic', 'subj', 3, lore);
    for (let i = 0; i < 12; i++) s = next(submit(s, '0').s);
    expect(s.subjects).toHaveLength(13);   // one for every question dealt
    // 150 rounds of ten, once knowing the 300 subjects asked before and once knowing none: how many of the questions repeat one of those?
    const repeats = (known: boolean) => { let rep = 0; for (let k = 0; k < 150; k++) { let r = startSession('classic', `h${k}`, 3, lore, [], undefined, undefined, known ? history : []); for (let i = 0; i < 9; i++) { if (history.includes(subjectOf(r.q!))) rep++; r = next(submit(r, '0').s); } } return rep; };
    let run = startSession('classic', 'long', 3, lore); const history: number[] = [];
    for (let i = 0; i < 300; i++) { history.push(subjectOf(run.q!)); run = next(submit(run, '0').s); }
    expect(repeats(true)).toBeLessThan(repeats(false) * 0.85);
  });
  it('is not used in the Daily Challenge, which is the same for everyone', () => {
    const a = startSession('daily', 'daily-2026-02-02', 3, TEMPLATES, [], dailyWeights(TEMPLATES), undefined, [1, 2, 3, 4, 5]), b = startSession('daily', 'daily-2026-02-02', 3, TEMPLATES, [], dailyWeights(TEMPLATES));
    expect(a.q).toEqual(b.q); expect(a.subjects).toEqual([]);
  });
});
