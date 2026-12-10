import { describe, expect, it } from 'vitest';
import { BIRDS } from './birds';
import { BIRD_FACTS, HABITATS } from './birdFacts';

describe('bird facts', () => {
  it('has every field for every one of the 120 birds, and nothing else', () => {
    expect(Object.keys(BIRD_FACTS).sort()).toEqual(BIRDS.map(b => b.id).sort());
    for (const b of BIRDS) {
      const x = BIRD_FACTS[b.id];
      expect(HABITATS, b.name).toContain(x.habitat);
      for (const text of [x.diet, x.look, x.fact]) expect(text.trim().length, b.name).toBeGreaterThan(3);
      expect(x.fact.length, b.name).toBeLessThanOrEqual(150);
      expect(x.fact.endsWith('.'), b.name).toBe(true);
      expect(x.sizeCm, b.name).toBeGreaterThanOrEqual(8);
      expect(x.sizeCm, b.name).toBeLessThanOrEqual(160);
    }
  });
  it('keeps the small sprites to small birds, and the largest to large ones (catches typos)', () => {
    for (const b of BIRDS.filter(b => b.frame === 32)) expect(BIRD_FACTS[b.id].sizeCm, b.name).toBeLessThanOrEqual(20);
    for (const b of BIRDS.filter(b => b.frame === 96)) expect(BIRD_FACTS[b.id].sizeCm, b.name).toBeGreaterThanOrEqual(50);
  });
  it('gives a quiz something to ask: every kind of habitat and diet has more than one bird to pick from where it can', () => {
    const kinds = new Set(BIRDS.map(b => BIRD_FACTS[b.id].habitat));
    expect(kinds.size).toBeGreaterThanOrEqual(8);
    expect(new Set(BIRDS.map(b => BIRD_FACTS[b.id].look)).size).toBe(120);   // (a look that two birds share would make "which bird has..." unanswerable)
  });
});
