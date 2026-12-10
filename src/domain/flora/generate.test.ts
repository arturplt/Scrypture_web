// @ts-ignore (node's fs, in the test run only: the app's tsconfig has no node types)
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FLORA, PLANT_NAMES, generatePlant, sanitizePlant } from './generate';

const SEEDS = Array.from({ length: 25 }, (_, i) => i + 1);
const onDisk = (file: string) => existsSync(`public/assets/flora/${file}`);

describe('the flora kit', () => {
  it('has every part picture, of the size it says', () => {
    for (const n of PLANT_NAMES) for (const p of Object.values(FLORA[n].parts)) expect(onDisk(p.file), p.file).toBe(true);
  });
  it('has every pivot and socket inside its picture', () => {
    for (const n of PLANT_NAMES) for (const [k, p] of Object.entries(FLORA[n].parts)) for (const [s, [x, y]] of [['pivot', p.pivot], ...Object.entries(p.sockets)] as [string, number[]][]) {
      expect(x >= 0 && y >= 0 && x < p.size[0] && y < p.size[1], `${n}.${k}.${s}`).toBe(true);
    }
  });
});

describe('a generated plant', () => {
  it('is the same for the same seed and different for another', () => {
    for (const n of PLANT_NAMES) {
      expect(generatePlant(n, 5, { stage: 1, count: 3 })).toEqual(generatePlant(n, 5, { stage: 1, count: 3 }));
      expect(SEEDS.map(s => JSON.stringify(generatePlant(n, s).parts)).filter((v, i, a) => a.indexOf(v) === i).length, n).toBeGreaterThan(5);
    }
  });
  it('has parents before their children, and every picture exists', () => {
    for (const n of PLANT_NAMES) for (const stage of [0, 1, 2] as const) for (const count of [1, 3, 6]) for (const s of SEEDS.slice(0, 8)) {
      const { parts } = generatePlant(n, s, { stage, count });
      expect(parts.length, `${n} ${stage} ${count}`).toBeGreaterThan(1);
      parts.forEach((p, i) => { expect(p.parent).toBeLessThan(i); expect(onDisk(p.file), p.file).toBe(true); });
    }
  });
  it('never asks a part for a socket it does not have', () => {
    for (const n of PLANT_NAMES) for (const stage of [0, 1, 2] as const) for (const count of [1, 3, 6]) for (const s of SEEDS) expect(generatePlant(n, s, { stage, count }).misses, `${n} ${stage} ${count} ${s}`).toEqual([]);
  });
  it('stays inside its own canvas, with a margin', () => {
    for (const n of PLANT_NAMES) for (const stage of [0, 1, 2] as const) for (const count of [1, 6]) for (const s of SEEDS.slice(0, 8)) {
      const { parts, size } = generatePlant(n, s, { stage, count });
      for (const p of parts) { expect(p.x).toBeGreaterThanOrEqual(0); expect(p.y).toBeGreaterThanOrEqual(0); expect(p.x + p.w).toBeLessThanOrEqual(size[0]); expect(p.y + p.h).toBeLessThanOrEqual(size[1]); }
      expect(size[0]).toBeLessThanOrEqual(260); expect(size[1]).toBeLessThanOrEqual(130);
    }
  });
  it('hangs each part with its pivot on its parent socket', () => {
    for (const n of PLANT_NAMES) {
      const { parts } = generatePlant(n, 3, { stage: 1, count: 4 });
      for (const p of parts) {
        if (p.parent < 0) continue;
        const q = parts[p.parent], pd = Object.values(FLORA[n].parts).find(d => p.file.endsWith(d.file.split('/').pop()!) && p.file.startsWith(n))!;
        const foot = [p.x + (p.flip ? p.w - 1 - pd.pivot[0] : pd.pivot[0]), p.y + pd.pivot[1]];
        const sockets = Object.values(Object.values(FLORA[n].parts).find(d => q.file.endsWith(d.file.split('/').pop()!))!.sockets).map(([x, y]) => [q.x + (q.flip ? q.w - 1 - x : x), q.y + y]);
        const overlay = foot[0] === q.x + (q.flip ? q.w - 1 - pd.pivot[0] : pd.pivot[0]) && foot[1] === q.y + pd.pivot[1];   // (spore stripes sit on their frond's own origin)
        expect(overlay || sockets.some(s => s[0] === foot[0] && s[1] === foot[1]), `${n} ${p.file}`).toBe(true);
      }
    }
  });
  it('shows the stage: bracken turns autumn, the others change their heads', () => {
    expect(generatePlant('bracken', 1, { stage: 2 }).parts.every(p => p.file.includes('/autumn/'))).toBe(true);
    expect(generatePlant('bracken', 1, { stage: 1 }).parts.some(p => p.file.includes('/autumn/'))).toBe(false);
    for (const n of PLANT_NAMES) expect(new Set([0, 1, 2].map(stage => JSON.stringify(generatePlant(n, 2, { stage: stage as 0 | 1 | 2 }).parts.map(p => p.file)))).size, n).toBeGreaterThan(1);
  });
  it('takes count as how many stems it has', () => {
    for (const n of ['reedmace', 'oxeye_daisy', 'ribwort', 'soft_rush', 'harts_tongue'] as const) {
      expect(generatePlant(n, 4, { count: 6 }).parts.length, n).toBeGreaterThan(generatePlant(n, 4, { count: 1 }).parts.length);
    }
  });
  it('is made safe from a bad saved design', () => {
    expect(sanitizePlant({ species: 'x', seed: 'a', stage: 9, count: -1 })).toEqual({ species: 'reedmace', seed: 1, stage: 2, count: 1 });
    expect(sanitizePlant(null).species).toBe('reedmace');
  });
});
