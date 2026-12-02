import { describe, expect, it } from 'vitest';
import { PIECE_MAX_LEN, STAGE_MAX_LEN, STAGE_PIECES, stageFor } from './stage';

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe('Bóbr\'s stage', () => {
  it('draws on symbols, scenes, animals and the collection', () => {
    const kinds = new Set(STAGE_PIECES.map(p => p.kind));
    for (const k of ['symbol', 'scene', 'animal', 'collection']) expect(kinds.has(k as never)).toBe(true);
    expect(STAGE_PIECES.length).toBeGreaterThan(150);
  });
  it('holds up one to three pieces, never the same piece twice, and fits the bubble', () => {
    const rand = seeded(4), counts = new Set<number>();
    for (let i = 0; i < 1000; i++) {
      const s = stageFor(rand);
      counts.add(s.pieces.length);
      expect(new Set(s.pieces).size).toBe(s.pieces.length);
      expect([...s.text].length).toBeLessThanOrEqual(STAGE_MAX_LEN);
      if (s.pieces.length > 1) for (const p of s.pieces) expect([...p.glyph].length).toBeLessThanOrEqual(PIECE_MAX_LEN);
    }
    expect([...counts].sort()).toEqual([1, 2, 3]);
  });
  it('keeps pieces together by theme far more often than chance (the emergence)', () => {
    const rand = seeded(8);
    const themed = (n: number) => Array.from({ length: n }, () => stageFor(rand, 2)).filter(s => s.theme).length;
    const shared = themed(600);
    // chance baseline: pick two random pieces and see how often they share a theme
    let chance = 0;
    for (let i = 0; i < 600; i++) {
      const a = STAGE_PIECES[Math.floor(rand() * STAGE_PIECES.length)], b = STAGE_PIECES[Math.floor(rand() * STAGE_PIECES.length)];
      if (a !== b && a.tags.some(t => t !== a.kind && b.tags.includes(t) && t !== b.kind)) chance++;
    }
    expect(shared).toBeGreaterThan(chance * 2);
    expect(shared).toBeLessThan(600);   // and now and then it is a surprise
  });
  it('is not swamped by the big collection: every kind turns up often', () => {
    const rand = seeded(21), n = new Map<string, number>();
    for (let i = 0; i < 600; i++) for (const p of stageFor(rand, 1).pieces) n.set(p.kind, (n.get(p.kind) ?? 0) + 1);
    for (const k of ['symbol', 'scene', 'animal', 'collection']) expect(n.get(k) ?? 0).toBeGreaterThan(60);
  });
  it('can be told how many pieces', () => {
    expect(stageFor(seeded(1), 3).pieces).toHaveLength(3);
    expect(stageFor(seeded(1), 1).pieces).toHaveLength(1);
  });
});
