import { describe, expect, it } from 'vitest';
import wordsRaw from '../../public/quiz/words/words.txt?raw';
import { canon, isRight, rightAnswer } from './check';
import { generate } from './generate';
import { rngFrom } from './rng';
import { next, startSession, submit } from './session';
import { parseWords, wordTemplates } from './words';

const data = parseWords(wordsRaw), TPL = wordTemplates(data);
const sig = (w: string) => [...w].sort().join('');

describe('word list', () => {
  it('is lower-case words of 3 to 10 letters, common ones first', () => {
    expect(data.common.length).toBeGreaterThan(20000); expect(data.all.size).toBeGreaterThan(data.common.length);
    for (const w of data.all) expect(w).toMatch(/^[a-z]{3,10}$/);
    for (const w of ['radar', 'level', 'listen', 'silent', 'rhythm', 'planet', 'bookkeeper'.slice(0, 10)]) expect(data.all.has(w), w).toBe(true);
    expect(data.all.has('zzzzq')).toBe(false);
  });
  it('has no blocked words', () => { for (const w of ['fuck', 'shit', 'cunt', 'nigger', 'whore', 'bitch']) expect(data.all.has(w), w).toBe(false); });
});

describe('word templates', () => {
  for (const t of TPL) {
    it(`${t.id}: fair over 600 seeds`, () => {
      let made = 0;
      for (let i = 0; i < 600; i++) {
        const m = t.make(rngFrom(`${t.id}/${i}`), i % 10);
        if (!m) continue;
        made++;
        const a = m.answer;
        if (a.kind === 'word') {
          expect(a.sample.length).toBeGreaterThanOrEqual(1);
          for (const w of a.sample) { expect(data.all.has(w)).toBe(true); expect(a.rule(w), `${m.prompt} / ${w}`).toBe(true); expect(isRight(a, w)).toBe(true); expect(isRight(a, w.toUpperCase())).toBe(true); }
          expect(isRight(a, 'zzzqx')).toBe(false); expect(isRight(a, '')).toBe(false);
        } else if (a.kind === 'set') {
          expect(a.valid).toHaveLength(1); expect(data.all.has(a.valid[0])).toBe(true);
        }
        expect(m.prompt.length).toBeGreaterThan(10);
      }
      if (!['novowel', 'allvowels', 'alphabetical', 'reverse'].some(x => t.id.endsWith(x))) expect(made).toBeGreaterThan(200);   // (the hard ones only come at higher difficulty)
      else expect(made).toBeGreaterThan(0);
    });
  }

  it('checks answers against the prompt, not just the sample', () => {
    const only = (id: string) => TPL.filter(t => t.id === `word.${id}`);
    for (let i = 0; i < 200; i++) {
      let q = generate(`p${i}`, 6, { templates: only('palindrome') });
      const n = +q.prompt.match(/a (\d)-letter/)![1];
      for (const w of data.all) if (w.length === n && w === [...w].reverse().join('')) expect(isRight(q.answer, w), w).toBe(true);
      expect(isRight(q.answer, 'plane')).toBe(false);
      q = generate(`a${i}`, 6, { templates: only('anagram') });
      const src = q.prompt.match(/of ([A-Z]+) to/)![1].toLowerCase();
      expect(isRight(q.answer, src)).toBe(false);   // the same word is not a rearrangement
      for (const w of data.all) if (w.length === src.length && w !== src) expect(isRight(q.answer, w), `${src} ${w}`).toBe(sig(w) === sig(src));
      q = generate(`m${i}`, i % 10, { templates: only('missing') });
      const shown = q.prompt.match(/word: ([A-Z_]+)$/)![1].toLowerCase(), re = new RegExp(`^${shown.replace(/_/g, '[a-z]')}$`);
      expect([...data.all].filter(w => re.test(w))).toHaveLength(1);   // exactly one way to complete it
      if (q.answer.kind === 'set') expect(isRight(q.answer, q.answer.valid[0])).toBe(true);
    }
  });
  it('only accepts real words: "xyzzy" fits a rule but is not in the list', () => {
    const q = generate('len', 3, { templates: TPL.filter(t => t.id === 'word.length') });
    expect(rightAnswer(q.answer, 'qqqqq')).toBeNull();
    expect(canon('Rad-Ar')).toBe('radar');
  });
  it("Don't Match Bóbr works with word rules", () => {
    for (let i = 0; i < 80; i++) {
      const s = startSession('dont', `w${i}`, 3, TPL);
      expect(s.bobrPick).toBeTruthy();
      expect(submit(s, s.bobrPick!).verdict).toBe('matched');
      const a = s.q!.answer;
      if (a.kind === 'word') { const other = a.sample.find(w => w !== s.bobrPick); if (other) expect(submit(s, other).verdict).toBe('right'); }
      expect(next(s).q).toBeTruthy();
    }
  });
});
