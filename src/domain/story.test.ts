import { describe, expect, it } from 'vitest';
import { KNOCKS_TO_HATCH, emptyStory, hatched, knock, markSeen, mergeStory, returnCue, sanitizeStory, sceneDue, storyForOldSave, syllable, dayStart } from './story';

describe('the egg', () => {
  it('hatches after five knocks, and knocks no further', () => {
    let s = emptyStory();
    for (let i = 0; i < KNOCKS_TO_HATCH - 1; i++) s = knock(s);
    expect(hatched(s)).toBe(false);
    s = knock(s);
    expect(hatched(s)).toBe(true);
    expect(knock(s)).toBe(s);
  });
});

describe('scenes', () => {
  it('nothing plays before the egg hatches; then each stage once, in order', () => {
    expect(sceneDue(emptyStory(), 15)).toBeNull();
    let s = { ...emptyStory(), knocks: 5 };
    expect(sceneDue(s, 1)).toBe('firstWords');
    s = markSeen(s, 'firstWords');
    expect(sceneDue(s, 3)).toBeNull();
    expect(sceneDue(s, 4)).toBe('echo');
    s = markSeen(markSeen(s, 'echo'), 'oldPath');
    expect(sceneDue(s, 11)).toBe('heartbeat');
    s = markSeen(s, 'heartbeat');
    expect(sceneDue(s, 14)).toBeNull();
    expect(sceneDue(s, 15)).toBe('newStarwatcher');
  });
  it('a save from before the story: Bóbr is out, and only scenes still ahead will play', () => {
    const s = storyForOldSave(8);
    expect(hatched(s)).toBe(true);
    expect(sceneDue(s, 8)).toBeNull();
    expect(sceneDue(s, 11)).toBe('heartbeat');
  });
});

describe('names and coming back', () => {
  it('the first syllable a hatchling says', () => {
    expect(syllable('Artur')).toBe('Ar');
    expect(syllable('Rowan')).toBe('Ro');
    expect(syllable('Ola')).toBe('Ol');
    expect(syllable('Krzysztof')).toBe('Krzy');
    expect(syllable('  Ewa Nowak ')).toBe('Ew');
    expect(syllable('')).toBe('');
  });
  it('a missed day or two, or a long time away', () => {
    const today = new Date(2026, 11, 15, 10).getTime(), day = (n: number) => dayStart(today - n * 86_400_000);
    expect(returnCue(null, today)).toBeNull();
    expect(returnCue(day(1), today)).toBeNull();
    expect(returnCue(day(2), today)).toBe('return');
    expect(returnCue(day(7), today)).toBe('longReturn');
  });
});

describe('saving', () => {
  it('cleans what it reads', () => {
    expect(sanitizeStory({ knocks: 9, seen: ['echo', 'nope'], lastSeenDay: 'x' })).toEqual({ knocks: 5, seen: ['echo'], lastSeenDay: null });
    expect(sanitizeStory(null)).toEqual(emptyStory());
  });
  it('two devices: the further story', () => {
    expect(mergeStory({ knocks: 2, seen: [], lastSeenDay: 5 }, { knocks: 5, seen: ['firstWords'], lastSeenDay: 3 })).toEqual({ knocks: 5, seen: ['firstWords'], lastSeenDay: 5 });
  });
});
