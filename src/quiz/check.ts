import { distKm } from './geomath';
import type { Answer } from './types';

/** What was typed, in the one form answers are compared in: no spaces, lower case, thousands commas dropped. */
export function canon(s: string): string {
  const t = s.trim().toLowerCase().replace(/(\d),(?=\d{3}\b)/g, '$1');
  if (/^[-\d.,/\s]+$/.test(t)) return t.replace(/\s+/g, '');   // a number or a fraction
  // words: no accents, no punctuation, no spaces, no leading "the" (so "The Gambia", "gambia" and "Côte d'Ivoire" all compare)
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^the\s+/, '').replace(/[^a-z0-9]/g, '');
}
/** The canonical answer a typed text means (aliases resolved), or null when it is not a right answer. */
export function rightAnswer(a: Answer, input: string): string | null {
  if (a.kind === 'word') { const w = canon(input); return /^[a-z]+$/.test(w) && a.lex.has(w) && a.rule(w) ? w : null; }
  if (a.kind !== 'set') return isRight(a, input) ? canon(input) : null;
  const c = canon(input).replace(/^0+(?=\d)/, '');
  if (a.valid.includes(c)) return c;
  return a.alias?.[c] && a.valid.includes(a.alias[c]) ? a.alias[c] : null;
}

const indices = (input: string): number[] | null => { const p = input.split(',').map(x => x.trim()); return p.every(x => /^\d{1,2}$/.test(x)) && input.trim() !== '' ? p.map(Number) : null; };

/** Is this typed text (or, for a choice, the option index as text) a right answer? Never throws on odd input. */
export function isRight(a: Answer, input: string): boolean {
  if (a.kind === 'country') return input.trim() === a.target;
  if (a.kind === 'pin') { const p = input.split(',').map(x => Number(x.trim())); return p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 90 && distKm(p[0], p[1], a.lat, a.lon) <= a.tolKm; }
  if (a.kind === 'multi' || a.kind === 'order' || a.kind === 'match') {
    const got = indices(input), want = a.kind === 'multi' ? [...a.correct].sort((x, y) => x - y) : a.kind === 'order' ? a.correct : a.pairs;
    if (!got) return false;
    return (a.kind === 'multi' ? [...new Set(got)].sort((x, y) => x - y) : got).join(',') === want.join(',') && (a.kind !== 'multi' || new Set(got).size === got.length);
  }
  if (a.kind === 'choice') return Number(input) === a.correct;
  if (a.kind === 'word') return rightAnswer(a, input) !== null;
  const c = canon(input);
  if (!c) return false;
  if (a.kind === 'number') { const n = Number(c); return Number.isFinite(n) && /^-?\d+(\.\d+)?$/.test(c) && Math.abs(n - a.value) <= a.tol; }
  return rightAnswer(a, input) !== null;
}
