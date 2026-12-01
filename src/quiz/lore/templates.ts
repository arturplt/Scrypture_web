import { canon } from '../check';
import { pick, shuffle } from '../rng';
import type { Answer, Domain, Rng, Template } from '../types';

/**
 * One thing to learn: a fallacy, a bias, a paradox ... Written for this app (the txt files in public/quiz are only reading material).
 * `def` is one short line; `ex` is an original example that never contains the name; `tip` is how to spot or answer it (optional).
 * `lvl` is how well known it is (0 = very); `unit` is the course unit it is taught in.
 */
export interface Entry { name: string; alt?: string[]; def: string; ex: string; tip?: string; lvl: number; unit?: string }

export const nameAnswer = (f: Entry): Extract<Answer, { kind: 'set' }> => {
  const v = canon(f.name), alias: Record<string, string> = {};
  for (const a of f.alt ?? []) { const k = canon(a); if (k !== v) alias[k] = v; }
  return { kind: 'set', valid: [v], alias, show: { [v]: f.name } };
};
export const choice = (r: Rng, right: string, wrong: string[]): Answer | null => {
  const w = [...new Set(wrong.filter(x => x !== right))];
  if (w.length < 3) return null;
  const options = shuffle(r, [right, ...shuffle(r, w).slice(0, 3)]);
  return { kind: 'choice', options, correct: options.indexOf(right) };
};
/** The better-known entries (lvl <= d + 1); a short list that has too few of them still offers its five best known. */
export const easiest = <T extends { lvl: number }>(list: readonly T[], d: number): T[] => {
  const k = list.filter(f => f.lvl <= d + 1);
  return k.length >= 5 || list.length <= k.length ? k : [...list].sort((a, b) => a.lvl - b.lvl).slice(0, Math.min(5, list.length));
};
const low = (s: string) => `${s.charAt(0).toLowerCase()}${s.slice(1)}`;

/** The question kinds every list of entries gets: spot it from an example, name it from its meaning, say what it means, match four, and (when most entries have one) what to do about it. */
export function entryTemplates(o: { prefix: string; domain: Domain; /** "fallacy", "bias" ... */ noun: string; entries: readonly Entry[] }): Template[] {
  const { prefix, domain, noun, entries } = o;
  const T = (id: string, make: Template['make']): Template => ({ id: `${prefix}.${id}`, domain, make });
  /** The better-known ones come first at low difficulty. */
  const known = (d: number) => easiest(entries, d);
  const others = (r: Rng, f: Entry) => shuffle(r, entries.filter(x => x !== f));
  const why = (f: Entry) => `${f.name}: ${low(f.def)}${f.tip ? ` ${f.tip}` : ''}`;
  const list: Template[] = [
    T('example', (r, d) => {
      const f = pick(r, known(d)), prompt = `Which ${noun} is this? "${f.ex}"`;
      if (d >= 4) return { prompt, answer: nameAnswer(f), explanation: why(f), subject: f.name };
      const a = choice(r, f.name, others(r, f).map(x => x.name));
      return a && { prompt, answer: a, explanation: why(f), subject: f.name };
    }),
    T('name', (r, d) => {
      const f = pick(r, known(d)), a = choice(r, f.name, others(r, f).map(x => x.name));
      return a && { prompt: `Which ${noun} is this? ${f.def}`, answer: a, explanation: `${f.name}. For example: "${f.ex}"${f.tip ? ` ${f.tip}` : ''}`, subject: f.name };
    }),
    T('meaning', (r, d) => {
      const f = pick(r, known(d)), a = choice(r, f.def, others(r, f).map(x => x.def));
      return a && { prompt: `What is "${f.name}"?`, answer: a, explanation: `For example: "${f.ex}"${f.tip ? ` ${f.tip}` : ''}`, subject: f.name };
    }),
    T('match', (r, d) => {
      const picks = shuffle(r, known(d)).slice(0, 4);
      if (picks.length < 4) return null;
      const right = shuffle(r, picks.map(f => f.def));
      return { prompt: `Match each ${noun} to what it means.`, answer: { kind: 'match', left: picks.map(f => f.name), right, pairs: picks.map(f => right.indexOf(f.def)) }, explanation: picks.map(f => why(f)).join(' ') };
    }),
  ];
  const tipped = entries.filter(f => f.tip);
  if (tipped.length >= 8 && tipped.length >= entries.length * 0.8) {
    list.push(T('tip', (r, d) => {
      const f = pick(r, easiest(tipped, d)), a = choice(r, f.tip!, shuffle(r, tipped.filter(x => x !== f)).map(x => x.tip!));
      return a && { prompt: `What is the way to spot or answer "${f.name}"?`, answer: a, explanation: `${f.name}: ${low(f.def)} For example: "${f.ex}"`, subject: f.name };
    }));
  }
  return list;
}
