import { EMOTICON_EXTRAS } from './emoticons';
import { EMOTICON_LIBRARY } from './emoticonLibrary';

/**
 * Bóbr's stage: now and then he holds up one to three things from the kaomoji library: a symbol, a little scene, an animal or a
 * face from the collection. They are not picked blindly: every piece carries themes (food, sky, music, luck, love ...) and the
 * next piece usually shares one with what he already holds, so a bear, a coffee and a heart read as a story. Now and then a stray
 * piece breaks the theme. What the combination means is left to whoever is looking.
 */
export type StageKind = 'symbol' | 'scene' | 'animal' | 'collection';
export interface StagePiece { glyph: string; names: string[]; kind: StageKind; tags: string[] }
export interface StageShow { text: string; pieces: StagePiece[]; /** the theme most of the pieces share, if any */ theme?: string }

/** Theme of a piece by any of its names. */
const THEMES: Record<string, string[]> = {
  animal: ['bear', 'koala', 'bat', 'cat', 'dog', 'fish', 'jake', 'pooh', 'porcupine', 'rainbowcat', 'squid', 'nyan', 'butterfly', 'zoidberg', 'finn'],
  food: ['nom', 'yummy', 'delicious', 'coffee', 'cuppa', 'pear', 'fish', 'gift', 'present', 'squid', 'pooh'],
  sky: ['sun', 'cloud', 'star', 'emptystar', 'snowman', 'butterfly', 'rainbowcat', 'bat', 'fly', 'nyan', 'tiefighter'],
  music: ['note', 'sing', 'dj', 'loud', 'noise', 'metal', 'rock', 'bubbles'],
  luck: ['d1', 'd3', 'd4', 'd5', 'd6', 'diamond', 'club', 'spade', 'check', 'yinyang', 'yy', 'illuminati', 'gimme'],
  money: ['dollar', 'euro', 'pound', 'yen', 'bitcoin', 'dollarbill', '$', 'bribe', 'givemeyourmoney', 'gimme', 'lennybill'],
  dark: ['skull', 'ghost', 'ghast', 'cross', 'bat', 'spade', 'nuclear', 'radioactive', 'witchtext', 'crim3s', 'blackeye', 'zoidberg'],
  think: ['pi', 'sqrt', 'sum', 'infinity', 'inf', 'int', 'delta', 'alpha', 'beta', 'omega', 'lambda', 'sigma', 'tau', 'epsilon', 'therefore', 'because', 'interrobang', 'ellipsis', '...', 'look'],
  point: ['left', 'right', 'up', 'down', 'handleft', 'handright', 'hl', 'hr', 'look', 'point', '<-', '->', '<<', '>>', 'run', 'sword'],
  play: ['pingpong', 'nyan', 'run', 'loading', 'dj', 'fly', 'tiefighter', 'yolo', 'acid', 'bubbles', 'd6', 'd1'],
  love: ['rose', 'f', 'gift', 'present', 'bearhug', 'bigheart', 'duckface', 'blush', 'nom'],
};
const ANIMALS = new Set(THEMES.animal);

const tagsOf = (names: string[]) => Object.entries(THEMES).filter(([, ns]) => names.some(n => ns.includes(n))).map(([t]) => t);
const isShort = (s: string, n: number) => [...s].length <= n;

/** Longest piece that goes into a combination of more than one, and longest total (the bubble is small); a single piece may be longer. */
export const PIECE_MAX_LEN = 12, STAGE_MAX_LEN = 24, SINGLE_MAX_LEN = 24;

const asPiece = (glyph: string, names: string[], base: StageKind, extraTags: string[] = []): StagePiece => {
  const kind: StageKind = base !== 'collection' && names.some(n => ANIMALS.has(n)) ? 'animal' : base;
  return { glyph, names, kind, tags: [...new Set([...tagsOf(names), ...extraTags, kind])] };
};

/** Everything he can hold up: the library's symbols and scenes (animals among them), and its named faces (the collection). */
export const STAGE_PIECES: readonly StagePiece[] = [
  ...EMOTICON_EXTRAS.filter(x => isShort(x.face, SINGLE_MAX_LEN)).map(x => asPiece(x.face, x.names, x.kind === 'symbol' ? 'symbol' : 'scene')),
  ...EMOTICON_LIBRARY.filter(([, face, feeling, kind]) => feeling && kind === 'face' && isShort(face, PIECE_MAX_LEN)).map(([names, face, feeling]) => asPiece(face, names, 'collection', [feeling.toLowerCase()])),
];

/** How many pieces: mostly one or two, sometimes three. */
export const PIECE_COUNT_ODDS: readonly (readonly [count: number, weight: number])[] = [[1, 4], [2, 4], [3, 2]];
/** Chance the next piece shares a theme with what he already holds (otherwise it is any other piece: a surprise). */
export const THEME_KEEP = 0.75;

/** The collection is far bigger than the rest, so the kind is drawn first (symbols and scenes most, animals and the collection a little less) and then a piece of that kind. */
export const KIND_ODDS: Record<StageKind, number> = { symbol: 3, scene: 3, animal: 2.5, collection: 2 };
function pickFrom(pool: readonly StagePiece[], rand: () => number): StagePiece {
  const kinds = [...new Set(pool.map(p => p.kind))];
  let r = rand() * kinds.reduce((n, k) => n + KIND_ODDS[k], 0), kind = kinds[0];
  for (const k of kinds) { r -= KIND_ODDS[k]; if (r < 0) { kind = k; break; } }
  const of = pool.filter(p => p.kind === kind);
  return of[Math.floor(rand() * of.length)];
}

/** What he holds up this time. `rand` returns [0, 1) (inject it to test); `count` fixes how many pieces. */
export function stageFor(rand: () => number = Math.random, count?: number): StageShow {
  if (!count) {
    let r = rand() * PIECE_COUNT_ODDS.reduce((n, [, w]) => n + w, 0);
    count = PIECE_COUNT_ODDS.find(([, w]) => (r -= w) < 0)?.[0] ?? 1;
  }
  const pieces: StagePiece[] = [];
  let len = 0;
  while (pieces.length < count) {
    const first = pieces.length === 0, room = STAGE_MAX_LEN - len - (first ? 0 : 1);
    const fits = (p: StagePiece) => !pieces.includes(p) && [...p.glyph].length <= (count === 1 ? SINGLE_MAX_LEN : Math.min(PIECE_MAX_LEN, room));
    const held = new Set(pieces.flatMap(p => p.tags.filter(t => t !== p.kind)));
    const same = first || rand() >= THEME_KEEP ? [] : STAGE_PIECES.filter(p => fits(p) && p.tags.some(t => held.has(t)));
    const pool = same.length ? same : STAGE_PIECES.filter(fits);
    if (!pool.length) break;
    const p = pickFrom(pool, rand);
    pieces.push(p); len += [...p.glyph].length + (first ? 0 : 1);
  }
  const counts = new Map<string, number>();
  for (const p of pieces) for (const t of p.tags) if (t !== p.kind) counts.set(t, (counts.get(t) ?? 0) + 1);
  const best = [...counts].sort((a, b) => b[1] - a[1])[0];
  return { text: pieces.map(p => p.glyph).join(' '), pieces, theme: best && best[1] > 1 ? best[0] : undefined };
}
