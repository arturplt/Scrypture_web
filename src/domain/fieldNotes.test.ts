import { describe, expect, it } from 'vitest';
import { addNote, actOf, fieldStats, mergeField, sanitizeField } from './fieldNotes';
import { isConditionMet } from './achievements';

const base = { stats: { body: 0, mind: 0, soul: 0 } } as unknown as Parameters<typeof isConditionMet>[1];
describe('field notes', () => {
  it('counts sightings and records each behaviour once', () => {
    let f = addNote(undefined, 'fox', 'feeding', 5);
    f = addNote(f, 'fox', 'feeding', 6);
    f = addNote(f, 'fox', 'tracks', 7);
    expect(f.fox).toMatchObject({ seen: 3, acts: ['feeding', 'tracks'], first: 5 });
  });
  it('maps activities to behaviours', () => {
    expect(actOf('groom')).toBe('grooming');
    expect(actOf('enter')).toBeNull();
  });
  it('sanitizes and merges by union', () => {
    expect(sanitizeField({ 'a b': { seen: 2 }, ok: { seen: 'x', acts: ['tracks', 'nope', 'tracks'] } })).toEqual({ ok: { seen: 1, acts: ['tracks'], first: 0 } });
    const m = mergeField({ a: { seen: 2, acts: ['feeding'], first: 9 } }, { a: { seen: 5, acts: ['tracks'], first: 3, rare: true } });
    expect(m.a).toEqual({ seen: 5, acts: ['feeding', 'tracks'], first: 3, rare: true });
  });
  it('drives the trophies', () => {
    let f = addNote(undefined, 'a', 'chasing', 1, true);
    expect(isConditionMet('field_first', { ...base, field: f })).toBe(true);
    expect(isConditionMet('field_hunt', { ...base, field: f })).toBe(true);
    expect(isConditionMet('field_rare', { ...base, field: f })).toBe(true);
    expect(isConditionMet('field_10', { ...base, field: f })).toBe(false);
    for (const id of 'bcdefghij') f = addNote(f, id, 'tracks', 1);
    expect(fieldStats(f).species).toBe(10);
    expect(isConditionMet('field_10', { ...base, field: f })).toBe(true);
    expect(isConditionMet('field_tracks_5', { ...base, field: f })).toBe(true);
  });
});
