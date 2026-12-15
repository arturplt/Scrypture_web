import { describe, expect, it } from 'vitest';
import { SAYS_EVERY_MS, SAYS_FIRST_MS, SAYS_SHOW_MS, bobrSays, cueLine, saysSlot, type SaysInput } from './bobrSays';
import { CUES, LINE_KEYS } from './bobrLines';
import { STORY_KEYS } from './storyScript';
import { en } from '../i18n/en';

const base: SaysInput = { stage: 'YOUNG', emotion: 'NEUTRAL', hour: 14, doneToday: 1 };
const many = (inp: SaysInput) => Array.from({ length: 200 }, (_, i) => bobrSays(inp, i));

describe('bobrSays', () => {
  it('every line and story bubble is translated', () => {
    for (const k of [...LINE_KEYS, ...STORY_KEYS]) expect(en, k).toHaveProperty(k);
  });
  it('the same slot always gives the same line', () => {
    expect(bobrSays(base, 42)).toEqual(bobrSays(base, 42));
  });
  it('he speaks in the voice of his stage', () => {
    expect(many(base).every(l => l.key.endsWith('.y'))).toBe(true);
    expect(many({ ...base, stage: 'ANCIENT' }).every(l => l.key.endsWith('.a'))).toBe(true);
  });
  it('a calm day: idle, curious or glad lines', () => {
    const cues = new Set(many(base).map(l => l.cue));
    expect([...cues].every(c => ['neutral', 'curious', 'happy', 'noneYet', 'evening'].includes(c))).toBe(true);
    expect(cues.has('curious')).toBe(true);
  });
  it('hungry or sleepy: always about that', () => {
    expect(many({ ...base, emotion: 'HUNGRY' }).every(l => l.cue === 'hungry')).toBe(true);
    expect(many({ ...base, emotion: 'SLEEPY', hour: 1 }).every(l => l.cue === 'sleepy')).toBe(true);
  });
  it('sad, excited or playful: mostly about that, sometimes not', () => {
    const sad = many({ ...base, emotion: 'SAD' }).filter(l => l.cue === 'sad').length;
    expect(sad).toBeGreaterThan(110); expect(sad).toBeLessThan(180);
  });
  it('a good day is praised, a finished one is noticed', () => {
    expect(many({ ...base, doneToday: 4 }).some(l => l.cue === 'proud')).toBe(true);
    expect(many({ ...base, doneToday: 2, allDone: true }).some(l => l.cue === 'allDone')).toBe(true);
    expect(many({ ...base, doneToday: 0, allDone: true }).some(l => l.cue === 'allDone')).toBe(false);
  });
  it('a morning with nothing done yet asks what comes first', () => {
    expect(many({ ...base, hour: 8, doneToday: 0 }).map(l => l.cue)).toContain('morning');
    expect(many({ ...base, hour: 8, doneToday: 2 }).map(l => l.cue)).not.toContain('morning');
  });
  it('the pond: his reflection, the rain, the moon in the water', () => {
    expect(many({ ...base, pond: 'day' }).map(l => l.cue)).toContain('reflection');
    expect(many({ ...base, pond: 'rain' }).map(l => l.cue)).toContain('reflectionRain');
    expect(many({ ...base, pond: 'night' }).map(l => l.cue)).toContain('reflectionNight');
    expect(many(base).some(l => l.cue.startsWith('reflection'))).toBe(false);
  });
  it('a cue line is one of that cue\'s lines', () => {
    for (let n = 0; n < 20; n++) expect(CUES.task.map(id => `bl.${id}.m`)).toContain(cueLine('task', 'MATURE', n).key);
  });
});

describe('saysSlot', () => {
  const since = 1_000_000;
  it('quiet at first, then shows for a while every period', () => {
    expect(saysSlot(since + SAYS_FIRST_MS - 1, since).showing).toBe(false);
    const a = saysSlot(since + SAYS_FIRST_MS, since), b = saysSlot(since + SAYS_FIRST_MS + SAYS_SHOW_MS + 1, since), c = saysSlot(since + SAYS_FIRST_MS + SAYS_EVERY_MS, since);
    expect(a.showing).toBe(true); expect(b.showing).toBe(false); expect(c.showing).toBe(true);
    expect(c.slot).toBe(a.slot + 1); expect(b.slot).toBe(a.slot);
  });
});
