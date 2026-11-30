/**
 * Word prediction for the on-screen keyboard: the Mind Arcade word list (English, well-known words first) is fetched the first time a text field
 * opens the keyboard, and kept by the service worker like the quiz data. Nothing is sent anywhere; nothing the player types is stored.
 */
export interface WordList { common: string[]; rest: string[] }

let list: WordList | null = null, pending: Promise<void> | null = null;
export const predictorReady = () => list !== null;

export function parseWordList(text: string): WordList {
  const [c, r = ''] = text.split('\n\n');
  return { common: c.split('\n').filter(Boolean), rest: r.split('\n').filter(Boolean) };
}
/** Fetch the list once (a failure is quiet: there are simply no suggestions, and the next field tries again). */
export function loadPredictor(url = '/quiz/words/words.txt'): Promise<void> {
  if (list) return Promise.resolve();
  pending ??= fetch(url).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.text(); }).then(t => { list = parseWordList(t); }).catch(() => { pending = null; });
  return pending;
}
export function setWordList(l: WordList | null) { list = l; }

const lower = (a: string[], p: string) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < p) lo = m + 1; else hi = m; } return lo; };
function withPrefix(a: string[], p: string, max: number): string[] {
  const out: string[] = [];
  for (let i = lower(a, p); i < a.length && a[i].startsWith(p) && out.length < max; i++) out.push(a[i]);
  return out;
}

/** The word being typed: the letters just before the caret. */
export const currentWord = (value: string, caret: number): string => /[A-Za-z]+$/.exec(value.slice(0, caret))?.[0] ?? '';

/**
 * Up to `n` words that continue `prefix` (two letters or more). Well-known words come first, and shorter ones before longer ones (they are
 * the ones people mean more often); a word that is already complete is not offered back. Capital letters in the prefix carry over.
 */
export function suggest(prefix: string, n = 3, l: WordList | null = list): string[] {
  if (!l || prefix.length < 2) return [];
  const p = prefix.toLowerCase(), byLen = (a: string, b: string) => a.length - b.length || (a < b ? -1 : 1);
  let out = withPrefix(l.common, p, 400).filter(w => w !== p).sort(byLen).slice(0, n);
  if (out.length < n) out = [...out, ...withPrefix(l.rest, p, 400).filter(w => w !== p).sort(byLen)].slice(0, n);
  const cap = prefix[0] !== prefix[0].toLowerCase(), all = prefix.length > 1 && prefix === prefix.toUpperCase();
  return out.map(w => (all ? w.toUpperCase() : cap ? w[0].toUpperCase() + w.slice(1) : w));
}
