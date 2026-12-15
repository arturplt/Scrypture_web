import { describe, expect, it } from 'vitest';
import { LOD, LOD_AT, lodStep, lodTier } from './penLod';

describe('lodTier', () => {
  it('goes down with size', () => {
    expect(lodTier(1.4)).toBe(0);
    expect(lodTier(0.8)).toBe(1);
    expect(lodTier(0.45)).toBe(2);
    expect(lodTier(0.2)).toBe(3);
  });
  it('the governor bias raises the thresholds', () => {
    expect(lodTier(0.8, 1)).toBe(1);
    expect(lodTier(1.3, 2)).toBe(1);
    expect(lodTier(0.9, 2)).toBe(2);
  });
  it('holds a tier until clearly past the threshold', () => {
    const edge = LOD_AT[0];
    expect(lodTier(edge * 0.97, 1, 0)).toBe(0);
    expect(lodTier(edge * 0.85, 1, 0)).toBe(1);
    expect(lodTier(edge * 1.03, 1, 1)).toBe(1);
    expect(lodTier(edge * 1.2, 1, 1)).toBe(0);
  });
  it('can jump several tiers', () => {
    expect(lodTier(0.1, 1, 0)).toBe(3);
    expect(lodTier(2, 1, 3)).toBe(0);
  });
});

describe('lod specs', () => {
  it('get cheaper', () => {
    for (let i = 1; i < LOD.length; i++) expect(LOD[i].hz).toBeLessThanOrEqual(LOD[i - 1].hz);
  });
  it('slower tiers step less', () => {
    expect(lodStep(3, 57, 10)).toBe(2);
    expect(lodStep(0, 57, 10)).toBe(57);
    expect(lodStep(1, 57, 10)).toBe(28);
    expect(lodStep(2, 100, 10)).toBe(25);
  });
});
