/** The Meadow campaign. A level is rows of 12 characters; the bricks they stand for are in BRICKS. '0' is empty. */
import { COLS, MAX_ROWS, type BrickKind, type Level } from './types';
import { BIOME_LEVELS } from './campaign';

export type { Level };

export const BRICKS: Record<string, { kind: BrickKind; hp: number; points: number }> = {
  '1': { kind: 'standard', hp: 1, points: 100 },
  '2': { kind: 'reinforced', hp: 2, points: 200 },
  '3': { kind: 'armoured', hp: 3, points: 300 },
  X: { kind: 'solid', hp: 9, points: 0 },
  E: { kind: 'explosive', hp: 1, points: 150 },
  G: { kind: 'treasure', hp: 1, points: 500 },
  P: { kind: 'power', hp: 1, points: 100 },
  R: { kind: 'regen', hp: 2, points: 250 },
  T: { kind: 'glass', hp: 1, points: 100 },
  M: { kind: 'moving', hp: 1, points: 200 },
  S: { kind: 'switch', hp: 1, points: 150 },
  L: { kind: 'locked', hp: 9, points: 100 },
  H: { kind: 'hidden', hp: 2, points: 300 },
};
export const POINTS = Object.fromEntries(Object.values(BRICKS).map(b => [b.kind, b.points])) as Record<BrickKind, number>;

const L = (name: string, speed: number, rows: string[], dropChance = 0.15): Level => ({ name, speed, rows, dropChance });

export const BIOMES = ['Meadow', 'Woodland', 'River', 'Cavern', 'Volcano', 'Ruins', 'Cosmos'] as const;

const MEADOW: Level[] = [
  L('First Timber', 290, [
    '000000000000',
    '001111111100',
    '011111P11110',
    '001111111100',
  ], 0.2),
  L('Two Banks', 300, [
    '000000000000',
    '111100001111',
    '1P1100001P11',
    '111100001111',
    '222200002222',
  ], 0.2),
  L('Stump Row', 305, [
    '000000000000',
    '222222222222',
    '111111111111',
    '1G111PP111G1',
    '111111111111',
  ]),
  L('The Pyramid', 310, [
    '00000GG00000',
    '000011110000',
    '000111111000',
    '00112PP21100',
    '011222222110',
    '111111111111',
  ]),
  L('Berry Patch', 315, [
    '000000000000',
    '011011011011',
    '0E10110110E0',
    '000000000000',
    '110110110110',
    '1P0110110P10',
    '000000000000',
    '222222222222',
  ]),
  L('Fence Posts', 320, [
    '000000000000',
    '1X1101111X11',
    '1X11P11P1X11',
    '1X1101111X11',
    '2X2222222X22',
    '000000000000',
    '111111111111',
  ]),
  L('Fire Ring', 325, [
    '000000000000',
    '001111111100',
    '011E1111E110',
    '011100001110',
    '01110GG01110',
    '011100001110',
    '011E1111E110',
    '001111111100',
  ]),
  L('Stone Gate', 330, [
    '000000000000',
    '333333333333',
    '1111G11G1111',
    'XXX000000XXX',
    '111111111111',
    '12P21111202P',
  ]),
  L('Chain Barn', 340, [
    '000000000000',
    '1E1111111E11',
    '11E11111E111',
    '111E111E1111',
    '2222E2E22222',
    '11111E111111',
    '000000000000',
    '1P11111111P1',
  ]),
  L('The Old Dam', 350, [
    'GG33333333GG',
    '222222222222',
    '11E11PP11E11',
    '111111111111',
    'XX00XXXX00XX',
    '222222222222',
    '111111111111',
  ]),
];

/** The whole campaign: ten levels per biome, each biome a little faster than the one before. */
export const LEVELS: Level[] = [
  ...MEADOW,
  ...BIOME_LEVELS.flatMap((levels, b) => levels.map(([name, ...rows], i) => L(name, 310 + b * 12 + i * 3, rows.map(r => (r.length === COLS / 2 ? r + [...r].reverse().join('') : r))))),
];

/** What is wrong with a board, or null. Used by the editor, the importer, the generator and the tests. */
export type Problem = 'rows' | 'chars' | 'empty' | 'sealed' | 'switch';
export function validateRows(rows: readonly string[]): Problem | null {
  if (!rows.length || rows.length > MAX_ROWS || rows.some(r => r.length !== COLS)) return 'rows';
  if (rows.some(r => [...r].some(c => c !== '0' && !BRICKS[c]))) return 'chars';
  if (!rows.some(r => [...r].some(c => c !== '0' && c !== 'X'))) return 'empty';
  const grid = [...rows, '0'.repeat(COLS)];
  /** every cell the ball can get to from below */
  const flood = (walls: string) => {
    const seen = new Set<number>(), todo = [(grid.length - 1) * COLS];
    while (todo.length) {
      const at = todo.pop()!, r = Math.floor(at / COLS), c = at % COLS;
      if (seen.has(at)) continue;
      seen.add(at);
      if (walls.includes(grid[r][c])) continue;   // it can be touched, not passed
      if (r > 0) todo.push(at - COLS);
      if (r < grid.length - 1) todo.push(at + COLS);
      if (c > 0) todo.push(at - 1);
      if (c < COLS - 1) todo.push(at + 1);
    }
    return seen;
  };
  const cells = (set: string) => grid.flatMap((line, r) => [...line].flatMap((ch, c) => (set.includes(ch) ? [r * COLS + c] : [])));
  if (cells('L').length) {
    const first = flood('XL');
    if (!cells('S').some(at => first.has(at))) return 'switch';
  }
  const all = flood('X');
  const must = grid.join('');
  return [...must].some((ch, at) => ch !== '0' && ch !== 'X' && !all.has(at)) ? 'sealed' : null;
}
