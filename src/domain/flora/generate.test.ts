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
  it('spreads a larger count over a wider stand, with the habits unlike one another', () => {
    const wide = (n: (typeof PLANT_NAMES)[number], count: number, variant: 0 | 1 | 2, seed = 4) => generatePlant(n, seed, { count, variant }).size[0];
    for (const n of PLANT_NAMES) {
      expect(wide(n, 6, 1), n).toBeGreaterThan(wide(n, 1, 0) * 1.4);
      expect(new Set([0, 1, 2].map(v => JSON.stringify(generatePlant(n, 4, { count: 5, variant: v as 0 | 1 | 2 }).parts.map(p => [p.file, p.x, p.y])))).size, n).toBe(3);
    }
  });
  it('keeps the heads of different stems off one another', () => {
    const heads = ['flower_front', 'flower_tilt', 'flower_open', 'head_open', 'head_young', 'head_dry', 'spike_mature', 'spike_young', 'spike_flowering', 'bell_down', 'bell_side'];
    for (const n of ['oxeye_daisy', 'meadow_buttercup', 'red_clover', 'yellow_flag_iris', 'reedmace'] as const) for (const variant of [0, 1, 2] as const) {
      let pairs = 0, crowded = 0;
      for (const seed of SEEDS) {
        const hs = generatePlant(n, seed, { count: 6, variant }).parts.filter(p => heads.includes(p.name));
        for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
          const a = hs[i], c = hs[j], w = Math.min(a.x + a.w - 3, c.x + c.w - 3) - Math.max(a.x + 3, c.x + 3), v = Math.min(a.y + a.h - 3, c.y + c.h - 3) - Math.max(a.y + 3, c.y + 3);
          pairs++;
          if (w > 0 && v > 0 && w * v > 0.5 * Math.min((a.w - 6) * (a.h - 6), (c.w - 6) * (c.h - 6))) crowded++;
        }
      }
      expect(crowded / pairs, `${n} v${variant}`).toBeLessThan(0.2);
    }
  });
  it('is made safe from a bad saved design', () => {
    expect(sanitizePlant({ species: 'x', seed: 'a', stage: 9, count: -1 })).toEqual({ species: 'reedmace', seed: 1, stage: 2, count: 1, variant: 0 });
    expect(sanitizePlant({ variant: 7 }).variant).toBe(2);
    expect(sanitizePlant(null).species).toBe('reedmace');
  });
});
