import { int, pick, shuffle } from './rng';
import { SPELLING } from './spelling';
import type { Answer, Question, Rng, Template } from './types';

export interface WordData { /** well-known words, the ones a question may be built on */ common: string[]; /** every accepted word */ all: Set<string> }

let loaded: Promise<WordData> | null = null;
/** Fetch the word list once. The file is the common words, a blank line, then the less common ones (so it is stored once). */
export function loadWords(url = '/quiz/words/words.txt'): Promise<WordData> {
  loaded ??= (async () => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`words: ${r.status}`);
    return parseWords(await r.text());
  })().catch(e => { loaded = null; throw e; });
  return loaded;
}
export function parseWords(text: string): WordData {
  const [c, rest = ''] = text.split('\n\n');
  const common = c.split('\n').filter(Boolean);
  return { common, all: new Set([...common, ...rest.split('\n').filter(Boolean)]) };
}

const up = (w: string) => w.toUpperCase();
const sig = (w: string) => [...w].sort().join('');
/** Words grouped by their sorted letters, one word length at a time and only when a question needs that length (the full list has about 96,000 words: scanning it for each question would be slow, and indexing all of it up front is a half-second pause). */
const anagramIndexes = new WeakMap<Set<string>, Map<number, Map<string, string[]>>>();
const anagramsOf = (all: Set<string>, w: string): string[] => {
  let byLen = anagramIndexes.get(all);
  if (!byLen) anagramIndexes.set(all, byLen = new Map());
  let idx = byLen.get(w.length);
  if (!idx) { idx = new Map(); for (const x of all) if (x.length === w.length) { const g = sig(x), l = idx.get(g); if (l) l.push(x); else idx.set(g, [x]); } byLen.set(w.length, idx); }
  return idx.get(sig(w)) ?? [];
};

/** Word challenges. A prompt is only asked when enough well-known words fit it, so there is always something fair to type. */
export function wordTemplates({ common, all }: WordData): Template[] {
  const byLen = new Map<number, string[]>();
  for (const w of common) { const l = byLen.get(w.length); if (l) l.push(w); else byLen.set(w.length, [w]); }
  const ofLen = (lo: number, hi = lo) => { const out: string[] = []; for (let n = lo; n <= hi; n++) out.push(...(byLen.get(n) ?? [])); return out; };
  const T = (id: string, make: Template['make']): Template => ({ id: `word.${id}`, domain: 'words', make });
  /** A rule with its examples: needs at least `min` common words that pass it. */
  const rule = (r: Rng, prompt: string, test: (w: string) => boolean, min: number, from: string[] = common, why?: string): ReturnType<Template['make']> => {
    const hits = from.filter(test);
    if (hits.length < min) return null;
    const sample = shuffle(r, hits).slice(0, 12);
    const answer: Answer = { kind: 'word', rule: test, sample, lex: all };
    return { prompt, answer, explanation: why ?? 'Any word from the list that fits counts.' };
  };
  // spelling: only pairs where the list knows the right word and none of the wrong ones (so the question has one defensible answer)
  const spell = SPELLING.map(([right, wrong]) => ({ right, wrong: wrong.filter(x => !all.has(x)) })).filter(p => all.has(p.right) && p.wrong.length >= 2);
  const isPal = (w: string) => w === [...w].reverse().join('');
  const rev = (w: string) => [...w].reverse().join('');
  const vowels = /[aeiou]/g;

  return [
    T('length', (r, d) => { const n = int(r, 4, Math.min(9, 5 + Math.floor(d / 2))); return rule(r, `Name a word with exactly ${n} letters.`, w => w.length === n, 10); }),
    T('palindrome', (r, d) => { const n = int(r, 3, Math.min(7, 4 + Math.floor(d / 2))); return rule(r, `Name a ${n}-letter palindrome (a word that reads the same backwards).`, w => w.length === n && isPal(w), 3); }),
    T('startend', (r, d) => {
      const a = pick(r, [...'bcdfghlmnprst']), b = pick(r, [...'deghklnrsty']);
      return rule(r, `Name a word that begins with ${up(a)} and ends with ${up(b)}.`, w => w[0] === a && w[w.length - 1] === b && w.length >= 4, 6 - Math.min(3, Math.floor(d / 3)));
    }),
    T('contains', (r, d) => {
      const c = pick(r, d < 4 ? [...'kwy'] : [...'zxjvq']);
      return rule(r, `Name a word that contains the letter ${up(c)}.`, w => w.includes(c), 6);
    }),
    T('double', (r, d) => { const n = int(r, 5, Math.min(9, 6 + Math.floor(d / 3))); return rule(r, `Name a ${n}-letter word that has a double letter (the same letter twice in a row).`, w => w.length === n && /(.)\1/.test(w), 8); }),
    T('isogram', (r, d) => { const n = int(r, 6, Math.min(10, 7 + Math.floor(d / 3))); return rule(r, `Name a ${n}-letter word in which no letter is used twice.`, w => w.length === n && new Set(w).size === n, 8); }),
    T('novowel', (r, d) => (d < 4 ? null : rule(r, 'Name a word that has none of the letters A, E, I, O, U.', w => !/[aeiou]/.test(w), 3))),
    T('allvowels', (r, d) => (d < 5 ? null : rule(r, 'Name a word that contains all five vowels: A, E, I, O and U.', w => new Set(w.match(vowels)).size === 5, 3))),
    T('alphabetical', (r, d) => {
      if (d < 4) return null;
      const n = int(r, 4, 6);
      return rule(r, `Name a ${n}-letter word whose letters are in alphabetical order, like the A, B, C of the alphabet.`, w => w.length === n && w === [...w].sort().join(''), 2);
    }),
    T('reverse', (r, d) => (d < 2 ? null : rule(r, 'Name a word that spells a different word when it is read backwards.', w => w.length >= 3 && rev(w) !== w && all.has(rev(w)), 6))),
    T('suffix', (r, d) => {
      const s = pick(r, d < 4 ? ['ness', 'ful', 'less', 'ment'] : ['ology', 'hood', 'ship', 'ward']);
      return rule(r, `Name a word that ends in "${s}".`, w => w.endsWith(s) && w.length > s.length + 1, 5);
    }),
    T('spell.choice', (r, d) => {
      if (d > 6 || !spell.length) return null;
      const p = pick(r, spell), options = shuffle(r, [p.right, ...shuffle(r, p.wrong).slice(0, 3)]);
      if (options.length < 3) return null;
      return { prompt: 'Which of these is spelled correctly?', answer: { kind: 'choice', options, correct: options.indexOf(p.right) }, explanation: `The correct spelling is ${p.right}.` };
    }),
    T('spell.fix', (r, d) => {
      if (d < 2 || !spell.length) return null;
      const p = pick(r, spell), wrong = pick(r, p.wrong);
      return { prompt: `Correct the spelling: ${wrong}`, answer: { kind: 'set', valid: [p.right], show: { [p.right]: p.right } }, explanation: `The correct spelling is ${p.right}.` };
    }),
    T('anagram', (r, d) => {
      const pool = ofLen(4, Math.min(7, 5 + Math.floor(d / 3)));
      for (let tries = 0; tries < 30; tries++) {
        const w = pick(r, pool), k = sig(w);
        const sibs = anagramsOf(all, w).filter(x => x !== w);
        if (sibs.length < 1) continue;
        const sample = shuffle(r, sibs).slice(0, 12);
        return { prompt: `Rearrange the letters of ${up(w)} to make a different word.`, answer: { kind: 'word', rule: x => x.length === w.length && x !== w && sig(x) === k, sample, lex: all }, explanation: `Any word made from exactly the letters of ${up(w)}, in a different order.` };
      }
      return null;
    }),
    T('ladder', (r, d) => {
      const pool = ofLen(3, Math.min(5, 3 + Math.floor(d / 4)));
      for (let tries = 0; tries < 30; tries++) {
        const w = pick(r, pool), one = (x: string) => { if (x.length !== w.length || x === w) return false; let diff = 0; for (let i = 0; i < w.length; i++) if (x[i] !== w[i] && ++diff > 1) return false; return diff === 1; };
        const hits = common.filter(one);
        if (hits.length < 3) continue;
        return { prompt: `Change exactly one letter of ${up(w)} to make a different word.`, answer: { kind: 'word', rule: one, sample: shuffle(r, hits).slice(0, 12), lex: all }, explanation: `Change one letter of ${up(w)} and keep the rest in place.` };
      }
      return null;
    }),
    T('missing', (r, d) => {
      const pool = ofLen(5, 9), blanks = d < 3 ? 1 : d < 6 ? 2 : 3;
      for (let tries = 0; tries < 40; tries++) {
        const w = pick(r, pool), idx = shuffle(r, [...Array(w.length).keys()].filter(i => i > 0)).slice(0, blanks).sort((a, b) => a - b);
        const shown = [...w].map((c, i) => (idx.includes(i) ? '_' : c)).join(''), re = new RegExp(`^${shown.replace(/_/g, '[a-z]')}$`);
        let n = 0; for (const x of all) if (x.length === w.length && re.test(x) && ++n > 1) break;
        if (n !== 1) continue;   // the blanks must have exactly one way to be filled
        return { prompt: `Complete the word: ${up(shown)}`, answer: { kind: 'set', valid: [w], show: { [w]: w } } as Answer, explanation: `The word is ${up(w)}.` };
      }
      return null;
    }),
  ] satisfies Template[];
}
export type { Question };
