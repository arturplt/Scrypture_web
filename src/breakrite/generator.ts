/** Seeded boards for Endless, Time Trial, Zen and the Daily Challenge: the same seed and depth give the same board. */
import { rngFrom } from '../quiz/rng';
import { validateRows } from './levels';
import { COLS, type Level } from './types';

export function generate(seed: string, depth: number): Level {
  const r = rngFrom(`breakrite:gen:${seed}:${depth}`);
  const pick = <T,>(list: T[]) => list[Math.floor(r() * list.length)];
  // new brick types join as the boards get deeper
  const pool = ['1', '1', '1', '1', '2'];
  if (depth >= 2) pool.push('2', 'P');
  if (depth >= 3) pool.push('E', '3', 'G');
  if (depth >= 5) pool.push('T', '3', 'R');
  if (depth >= 7) pool.push('H', 'E', 'R');
  const speed = Math.min(400, 290 + depth * 9);
  for (let attempt = 0; attempt < 20; attempt++) {
    const height = Math.min(11, 4 + Math.floor(depth / 2) + Math.floor(r() * 2));
    const gap = 0.12 + r() * 0.3;
    const rows: string[] = [];
    for (let row = 0; row < height; row++) {
      if (depth >= 4 && row > 1 && r() < 0.12) { rows.push(pick(['M00000000000', '0M0000000M00', '00M000M00000'])); continue; }
      const main = pick(pool);
      let half = '';
      for (let c = 0; c < COLS / 2; c++) half += r() < gap ? '0' : depth >= 4 && r() < 0.05 ? 'X' : r() < 0.7 ? main : pick(pool);
      rows.push(half + [...half].reverse().join(''));
    }
    if (!validateRows(rows)) return { name: `#${depth}`, rows, speed, dropChance: 0.16 };
  }
  return { name: `#${depth}`, rows: ['111111111111', '222222222222', '111111111111'], speed, dropChance: 0.16 };
}
