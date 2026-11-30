import { int, rngFrom } from './rng';

/** Word Climb: guess a hidden word in a few tries; every solved round the word is one letter longer. */
export type Mark = 'hit' | 'near' | 'miss';   // right place, in the word but elsewhere, not in the word
export const CHANCES = 5, START_LEN = 4, MAX_LEN = 10;

/** Mark each letter of a guess. Repeated letters are counted properly: a letter is "near" only as many times as the secret still has it. */
export function markGuess(secret: string, guess: string): Mark[] {
  const marks: Mark[] = [...guess].map(() => 'miss'), left: Record<string, number> = {};
  for (let i = 0; i < secret.length; i++) { if (guess[i] === secret[i]) marks[i] = 'hit'; else left[secret[i]] = (left[secret[i]] ?? 0) + 1; }
  for (let i = 0; i < guess.length; i++) if (marks[i] !== 'hit' && (left[guess[i]] ?? 0) > 0) { marks[i] = 'near'; left[guess[i]]--; }
  return marks;
}

export interface Round { len: number; secret: string; guesses: string[]; marks: Mark[][]; status: 'play' | 'won' | 'lost' }
export const newRound = (len: number, secret: string): Round => ({ len, secret, guesses: [], marks: [], status: 'play' });
/** The word length of round `n` (0-based) for a game that starts at `start` letters: 4, 5, 6 ... up to the longest the list has. */
export const lengthOf = (n: number, start = START_LEN) => Math.min(MAX_LEN, Math.max(START_LEN, start) + n);
/** The start lengths you may choose: from 4 up to the longest word you have solved. */
export const unlockedStart = (climb: number) => Math.min(MAX_LEN, Math.max(START_LEN, climb));

export type GuessError = 'short' | 'unknown' | 'over';
/** Play a guess. `isWord` says whether the list knows it. A refused guess costs nothing. */
export function play(r: Round, raw: string, isWord: (w: string) => boolean): { round: Round; error?: GuessError } {
  const g = raw.toLowerCase();
  if (r.status !== 'play') return { round: r, error: 'over' };
  if (g.length !== r.len) return { round: r, error: 'short' };
  if (!isWord(g)) return { round: r, error: 'unknown' };
  const guesses = [...r.guesses, g], marks = [...r.marks, markGuess(r.secret, g)];
  return { round: { ...r, guesses, marks, status: g === r.secret ? 'won' : guesses.length >= CHANCES ? 'lost' : 'play' } };
}
/** Points for a solved round: longer words and fewer tries are worth more. */
export const roundPoints = (len: number, tries: number) => len * 10 + (CHANCES - tries) * 5;

/** The best thing known about each letter so far (for the on-screen keys). */
export function keyMarks(r: Round): Record<string, Mark> {
  const rank: Record<Mark, number> = { miss: 0, near: 1, hit: 2 }, out: Record<string, Mark> = {};
  r.guesses.forEach((g, i) => [...g].forEach((c, k) => { const m = r.marks[i][k]; if (!out[c] || rank[m] > rank[out[c]]) out[c] = m; }));
  return out;
}

/** A hidden word of this length from the well-known words, seeded, and not one already used this game. */
export function pickSecret(common: readonly string[], len: number, seed: string, used: ReadonlySet<string> = new Set()): string | null {
  const pool = common.filter(w => w.length === len && !used.has(w));
  return pool.length ? pool[int(rngFrom(seed), 0, pool.length - 1)] : null;
}
