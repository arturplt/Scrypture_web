import type { BobrStage } from './types';
import type { Emotion } from './bobr';
import { CUES, lineKey, type Cue } from './bobrLines';

/**
 * What Bóbr says on Home: a short line in a speech bubble over him, a new one every SAYS_EVERY_MS, shown for SAYS_SHOW_MS.
 * The lines are Between the Knocks' (domain/bobrLines.ts): each one is said differently at each stage. What he talks about is his
 * mood, the time of day, how the day is going and the pond. Returns a translation key, picked the same way for the same slot so a
 * re-render never changes it.
 */
export const SAYS_EVERY_MS = 30_000, SAYS_SHOW_MS = 7_000, SAYS_FIRST_MS = 4_000;

/** What the pond shows now (absent: no pond in this pen). */
export type PondView = 'day' | 'rain' | 'night';
export interface SaysInput { stage: BobrStage; emotion: Emotion; hour: number; /** tasks and habits done today */ doneToday: number; /** nothing left for today (and something was done) */ allDone?: boolean; pond?: PondView }
export interface SaysLine { key: string; cue: Cue }

const MOOD: Partial<Record<Emotion, Cue[]>> = {
  HUNGRY: ['hungry'],
  SAD: ['sad'],
  SLEEPY: ['sleepy'],
  EXCITED: ['excited'],
  MISCHIEVOUS: ['mischievous'],
  HAPPY: ['happy'],
};
/** A quiet moment: idle, wondering, or glad. */
const IDLE: Cue[] = ['neutral', 'neutral', 'curious', 'happy'];
const POND: Record<PondView, Cue> = { day: 'reflection', rain: 'reflectionRain', night: 'reflectionNight' };

/** A small deterministic hash, so slot n always gives the same pick. */
const mix = (n: number) => { let x = (n | 0) * 2654435761; x ^= x >>> 15; x = Math.imul(x, 2246822519); x ^= x >>> 13; return (x >>> 0) / 4294967296; };

/** One of the lines for `cue`, as Bóbr says it at `stage` (`n` picks which, the same n giving the same line). */
export function cueLine(cue: Cue, stage: BobrStage, n: number): SaysLine {
  const ids = CUES[cue];
  return { key: lineKey(ids[Math.floor(mix(n * 13 + 5) * ids.length)], stage), cue };
}

export function bobrSays({ stage, emotion, hour, doneToday, allDone, pond }: SaysInput, slot: number): SaysLine {
  const r = mix(slot), pick = (a: Cue[]) => cueLine(a[Math.floor(mix(slot * 7 + 3) * a.length)], stage, slot);
  // a strong mood comes first (he says what he feels most of the time), hungry and sleepy always
  const mood = MOOD[emotion];
  if (mood && (emotion === 'HUNGRY' || emotion === 'SLEEPY' || r < 0.7)) return pick(mood);
  if (allDone && doneToday > 0 && r < 0.6) return pick(['allDone']);
  if (doneToday >= 3 && r < 0.85) return pick(['proud']);
  if (hour >= 6 && hour < 11 && doneToday === 0 && r < 0.85) return pick(['morning']);
  if (hour >= 19 && hour < 23 && r < 0.4) return pick(['evening']);
  if (doneToday === 0 && hour >= 11 && r < 0.4) return pick(['noneYet']);
  if (pond && mix(slot * 3 + 1) < (pond === 'day' ? 0.3 : 0.6)) return pick([POND[pond]]);
  return pick(IDLE);
}

/** Which line slot `now` falls in, and whether the bubble is showing then (`since`: when Home was opened). */
export function saysSlot(now: number, since: number): { slot: number; showing: boolean } {
  const t = now - since - SAYS_FIRST_MS;
  if (t < 0) return { slot: -1, showing: false };
  const slot = Math.floor(t / SAYS_EVERY_MS);
  return { slot: slot + Math.floor(since / SAYS_EVERY_MS), showing: t - slot * SAYS_EVERY_MS < SAYS_SHOW_MS };
}
