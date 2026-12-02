import { describe, expect, it } from 'vitest';
import wordsRaw from '../../../public/quiz/words/words.txt?raw';
import { rngFrom } from '../rng';
import { parseWords } from '../words';
import { adapt, newTally, type Outcome } from './core';
import { closestReach, combine, estJudge, genEstimate, genMaths, genPattern, genTarget } from './numbergames';
import { buildTrie, makeKit, neighbours, solveGrid, trieHas, tracePath } from './words';
import { ALLANA_LEN, allAnaOutcome, ANAGRAM_LEN, anagramAccepts, builderJudge, builderPoints, genAllAna, genAnagram, genBuilder, genGrid, genLadder, genMarathon, gridJudge, ladderHint, ladderStep } from './wordgames';
import { sprintGoal, sprintOutcome } from './numbergames';

const data = parseWords(wordsRaw), kit = makeKit(data);
const seeds = (n: number) => Array.from({ length: n }, (_, i) => rngFrom(`wn${i}`));
const out = (o: Partial<Outcome>): Outcome => ({ ok: true, pts: 1, msg: '', note: '', ms: 1, upN: 3, down: true, ...o });

describe('levels', () => {
  it('moves up after upN right answers in a row, down on a miss, within 1..12', () => {
    let lv = 1, t = newTally();
    for (let i = 0; i < 3; i++) ({ level: lv, tally: t } = adapt(lv, t, out({})));
    expect(lv).toBe(2);
    const miss = adapt(lv, t, out({ ok: false }));
    expect(miss.level).toBe(1); expect(miss.tally.streak).toBe(0); expect(miss.change).toBe(-1);
    expect(adapt(1, newTally(), out({ ok: false })).level).toBe(1);
    expect(adapt(12, { ...newTally(), ups: 2 }, out({})).level).toBe(12);
    expect(adapt(5, newTally(), out({ ok: false, down: false })).level).toBe(5);
  });
});

describe('packed letter tree', () => {
  const t = kit.trie();
  it('holds every word and nothing else', () => {
    for (const w of ['radar', 'listen', 'zucchini', 'cat', 'cats']) expect(trieHas(t, w), w).toBe(true);
    for (const w of ['zzzz', 'catz', 'ca']) expect(trieHas(t, w), w).toBe(false);
    let i = 0; for (const w of data.all) if (i++ % 97 === 0) expect(trieHas(t, w), w).toBe(true);
  });
  it('stays small', () => { expect(t.size * 10).toBeLessThan(10_000_000); });
  it('solves a grid, with Qu as one tile', () => {
    const small = buildTrie(['cat', 'cats', 'quit', 'act', 'tac']);
    const tiles = ['c', 'a', 't', 's', 'qu', 'i', 'x', 'x', 'x'];
    expect([...solveGrid(small, tiles, 3, 3)].sort()).toEqual(['cat', 'quit', 'tac']);
    expect(tracePath(['qu', 'i', 't', 'x'], 2, 'quit')).toEqual([0, 1, 2]);
    expect(tracePath(['qu', 'i', 't', 'x'], 2, 'quits')).toBeNull();
  });
  it('solves a 5x5 grid fast', () => {
    const tiles = [...'estarloinsdeatrpmeouygcns'], t0 = performance.now();
    solveGrid(t, tiles, 5, 3);
    expect(performance.now() - t0).toBeLessThan(50);
  });
});

describe('Anagrams', () => {
  it('uses common words whose scramble is not itself a word', () => {
    for (let L = 1; L <= 12; L++) for (const r of seeds(15)) {
      const p = genAnagram(kit, L, r);
      expect(kit.common.has(p.word)).toBe(true); expect(p.word).toHaveLength(ANAGRAM_LEN[L - 1]);
      expect(p.tiles.join('')).not.toBe(p.word); expect(kit.all.has(p.tiles.join(''))).toBe(false);
      expect(anagramAccepts(p, kit, p.word)).toBe(true);
    }
  });
  it('accepts another real word with the same letters and nothing else', () => {
    const p = { word: 'listen', tiles: [], n: 6, time: 30 };
    expect(anagramAccepts(p, kit, 'silent')).toBe(true); expect(anagramAccepts(p, kit, 'tinsle')).toBe(false); expect(anagramAccepts(p, kit, 'listed')).toBe(false);
  });
});

describe('Word Ladder', () => {
  it('par is the shortest route over the whole list, and the route is a legal ladder', () => {
    for (const L of [1, 4, 7, 10, 11, 12]) for (const r of seeds(3)) {
      const p = genLadder(kit, L, r);
      expect(p.route).toHaveLength(p.par + 1); expect(p.route[0]).toBe(p.start); expect(p.route[p.route.length - 1]).toBe(p.goal);
      for (let i = 1; i < p.route.length; i++) expect(neighbours(kit, p.route[i - 1], false)).toContain(p.route[i]);
    }
  });
  it('checks steps and gives a hint that is one step on', () => {
    expect(ladderStep(kit, ['cat'], 'cot', 3)).toBeNull(); expect(ladderStep(kit, ['cat'], 'dog', 3)).toBe('diff'); expect(ladderStep(kit, ['cat'], 'cxt', 3)).toBe('unknown');
    expect(ladderStep(kit, ['cat', 'cot'], 'cat', 3)).toBe('dup'); expect(ladderStep(kit, ['cat'], 'cats', 3)).toBe('len');
    const h = ladderHint(kit, ['cat'], 'dog'); expect(neighbours(kit, 'cat', false)).toContain(h);
  });
});

describe('Letter Grid', () => {
  it('has the minimum common words and every listed word can be traced', () => {
    for (const L of [1, 6, 7, 10]) for (const r of seeds(3)) {
      const p = genGrid(kit, L, r);
      expect(p.common.length).toBeGreaterThanOrEqual(p.size === 4 ? 22 : 45);
      for (const w of p.common.slice(0, 20)) expect(tracePath(p.tiles, p.size, w), w).not.toBeNull();
      expect(p.total).toBeGreaterThan(0);
      expect(gridJudge(p, [], p.common[0])).toBe('ok'); expect(gridJudge(p, [p.common[0]], p.common[0])).toBe('dup'); expect(gridJudge(p, [], 'zz')).toBe('short');
    }
  });
});

describe('number games', () => {
  it('Number Target puzzles are solvable', () => {
    for (let L = 1; L <= 12; L++) for (const r of seeds(10)) {
      const p = genTarget(L, r);
      expect(p.nums.length).toBe(L <= 3 ? 4 : L <= 7 ? 5 : 6); expect(p.nums).not.toContain(p.target);
      expect(closestReach(p.nums, p.target)).toBe(p.target);
    }
    expect(combine(6, 4, '/')).toBeNull(); expect(combine(4, 4, '-')).toBeNull(); expect(combine(8, 4, '/')).toBe(2);
    expect(closestReach([2, 3], 50)).toBe(6);
  });
  it('Speed Maths and Patterns give whole answers', () => {
    for (let L = 1; L <= 12; L++) for (const r of seeds(40)) {
      const m = genMaths(L, r); expect(Number.isInteger(m.a) && m.a >= 0).toBe(true);
      const p = genPattern(L, r); expect(p.shown).toHaveLength(5); expect(Number.isInteger(p.a)).toBe(true);
    }
  });
  it('Estimation tolerance tightens with level', () => {
    for (let L = 1; L <= 12; L++) for (const r of seeds(10)) { const p = genEstimate(L, r); expect(p.ans).toBeGreaterThan(0); if (p.kind === 'dots') expect(p.dots).toHaveLength(p.ans); }
    const p = { kind: 'prod' as const, ans: 1000, time: 9 };
    expect(estJudge(p, 1, 1200).ok).toBe(true); expect(estJudge(p, 12, 1200).ok).toBe(false); expect(estJudge(p, 1, null).ok).toBe(false);
  });
});

describe('save', () => {
  it('keeps levels in range, drops junk, merges to the higher level and keeps the Mind point rule', async () => {
    const q = await import('../../domain/quizsave');
    expect(q.sanitizeQuizSave({ wn: { anagram: 99, ladder: 0, 'bad key!': 3, grid: 'x' } }).wn).toEqual({ anagram: 12, ladder: 1, grid: 1 });
    expect(q.sanitizeQuizSave(undefined).wn).toEqual({});
    const s = q.setWnLevel(q.emptyQuizSave(), 'maths', 7);
    expect(s.wn.maths).toBe(7); expect(q.setWnLevel(s, 'maths', 7)).toBe(s); expect(q.setWnLevel(s, 'maths', 3)).toBe(s); expect(q.setWnLevel(s, 'maths', 40).wn.maths).toBe(12);
    expect(q.mergeWn({ maths: 3, grid: 5 }, { maths: 6 })).toEqual({ maths: 6, grid: 5 });
    expect(q.finishMind({ mode: 'wn-maths', answered: 2, correct: 2 })).toBe(0); expect(q.finishMind({ mode: 'wn-maths', answered: 4, correct: 3 })).toBe(1);
  });
});

describe('Word Builder, All Anagrams, Marathon, Sprint', () => {
  it('Word Builder: enough common words, a pangram, and the centre letter in every word', () => {
    for (const L of [1, 7, 11]) for (const r of seeds(4)) {
      const p = genBuilder(kit, L, r), k = p.letters.length;
      expect(k).toBe(L <= 6 ? 7 : L <= 10 ? 8 : 9); expect(p.letters).toContain(p.centre); expect(p.pangrams.length).toBeGreaterThan(0);
      expect(p.common.length).toBeGreaterThanOrEqual(k === 7 ? 20 : 10);
      for (const w of p.sol) { expect(w).toContain(p.centre); expect(w.length).toBeGreaterThanOrEqual(4); expect([...w].every(c => p.letters.includes(c))).toBe(true); }
      expect(p.total).toBe(p.common.reduce((a, w) => a + builderPoints(w, k), 0));
      expect(builderJudge(p, [], p.common[0])).toBe('ok'); expect(builderJudge(p, [p.common[0]], p.common[0])).toBe('dup'); expect(builderJudge(p, [], 'abc')).toBe('short');
      expect(builderJudge(p, [], 'qqqq')).toBe('letters');
    }
    expect(builderPoints('abcd', 7)).toBe(1); expect(builderPoints('abcde', 7)).toBe(5); expect(builderPoints('abcdefg', 7)).toBe(14);
  });
  it('All Anagrams: 3+ real words from the same letters, none equal to the scramble', () => {
    for (let L = 1; L <= 12; L++) for (const r of seeds(5)) {
      const p = genAllAna(kit, L, r);
      expect(p.words.length).toBeGreaterThanOrEqual(3); expect(p.tiles).toHaveLength(ALLANA_LEN[L - 1]);
      for (const w of p.words) { expect(kit.all.has(w)).toBe(true); expect([...w].sort().join('')).toBe([...p.tiles].sort().join('')); }
      expect(p.words).not.toContain(p.tiles.join(''));
    }
    const p = { words: ['listen', 'silent', 'tinsel'], tiles: [], time: 60 };
    expect(allAnaOutcome(p, p.words).ok).toBe(true); expect(allAnaOutcome(p, ['listen']).ok).toBe(false); expect(allAnaOutcome(p, ['listen']).down).toBe(true);
  });
  it('Marathon is a 6x6 grid with a fair number of words', () => {
    const p = genMarathon(kit, 1, rngFrom('m'));
    expect(p.size).toBe(6); expect(p.tiles).toHaveLength(36); expect(p.time).toBe(300); expect(p.common.length).toBeGreaterThan(30);
  });
  it('Sprint goal grows with level', () => {
    expect(sprintGoal(1)).toBe(7); expect(sprintGoal(12)).toBe(18);
    expect(sprintOutcome(3, 9, 2).ok).toBe(true); expect(sprintOutcome(3, 8, 0).ok).toBe(false); expect(sprintOutcome(3, 4, 9).down).toBe(true);
  });
});
