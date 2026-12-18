import { describe, expect, it } from 'vitest';
import { BIRDS, GROUPS } from './birds';
import { achievementProgress, isConditionMet, seedAchievements } from './achievements';
import { initialStats } from './progress';

const book = (n: number) => Object.fromEntries(BIRDS.slice(0, n).map(b => [b.id, 1]));
const ctx = (birds: Record<string, number>) => ({ stats: initialStats(), maxHabitStreak: 0, birds });

describe('bird trophies', () => {
  it('has one for each number and one for each group', () => {
    const ids = seedAchievements().filter(a => a.category === 'BIRDS' && a.id.startsWith('bird_')).map(a => a.id);
    expect(ids).toHaveLength(5 + GROUPS.length);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('unlocks by how many different birds are caught', () => {
    expect(isConditionMet('bird_first', ctx({}))).toBe(false);
    expect(isConditionMet('bird_first', ctx(book(1)))).toBe(true);
    expect(isConditionMet('bird_10', ctx(book(9)))).toBe(false);
    expect(isConditionMet('bird_10', ctx(book(10)))).toBe(true);
    expect(isConditionMet('bird_all', ctx(book(119)))).toBe(false);
    expect(isConditionMet('bird_all', ctx(book(120)))).toBe(true);
    expect(isConditionMet('bird_10', ctx({ b01: 50 }))).toBe(false);   // (the same bird again is not a new one)
  });
  it('unlocks a group only when every bird of it is caught', () => {
    const garden = Object.fromEntries(BIRDS.filter(b => b.group === 'garden').map(b => [b.id, 1]));
    expect(isConditionMet('bird_group_garden', ctx(garden))).toBe(true);
    delete garden.b09;
    expect(isConditionMet('bird_group_garden', ctx(garden))).toBe(false);
    expect(isConditionMet('bird_group_owls', ctx(garden))).toBe(false);
  });
  it('shows progress', () => {
    expect(achievementProgress('bird_30', ctx(book(12)))).toEqual({ current: 12, target: 30 });
    expect(achievementProgress('bird_group_garden', ctx(book(3)))).toEqual({ current: 3, target: 9 });
  });
});
