// GENERATED once from docs/Between_the_Knocks.json; edit freely from here on.
import type { BobrStage } from './types';

/** What a line of Bóbr's is about: a mood, a time of day, or something that just happened. */
export type Cue = 'morning' | 'noneYet' | 'task' | 'habit' | 'proud' | 'levelUp' | 'achievement' | 'evening' | 'allDone' | 'happy' | 'neutral' | 'excited' | 'sleepy' | 'hungry' | 'mischievous' | 'curious' | 'sad' | 'return' | 'longReturn' | 'brokenStreak' | 'restart' | 'hay' | 'berry' | 'stick' | 'stone' | 'bird' | 'moonrock' | 'eclipse' | 'rock' | 'paperplane' | 'breakrite' | 'maluchrite' | 'rhythm' | 'mindArcade' | 'pushups' | 'reflection' | 'reflectionRain' | 'reflectionNight';

/** The lines for each cue (each line is said differently at each stage: `lineKey`). */
export const CUES: Record<Cue, string[]> = {
  morning: ['morning1'],
  noneYet: ['noneYet1'],
  task: ['task1', 'task2'],
  habit: ['habit1', 'habit2'],
  proud: ['proud1'],
  levelUp: ['levelUp1'],
  achievement: ['achievement1'],
  evening: ['evening1'],
  allDone: ['allDone1'],
  happy: ['happy1', 'happy2'],
  neutral: ['neutral1', 'neutral2'],
  excited: ['excited1', 'excited2'],
  sleepy: ['sleepy1', 'sleepy2'],
  hungry: ['hungry1', 'hungry2'],
  mischievous: ['mischievous1', 'mischievous2'],
  curious: ['curious1'],
  sad: ['sad1', 'sad2'],
  return: ['return1'],
  longReturn: ['longReturn1'],
  brokenStreak: ['brokenStreak1'],
  restart: ['restart1'],
  hay: ['hay1'],
  berry: ['berry1'],
  stick: ['stick1'],
  stone: ['stone1'],
  bird: ['bird1'],
  moonrock: ['moonrock1'],
  eclipse: ['eclipse1'],
  rock: ['rock1'],
  paperplane: ['paperplane1'],
  breakrite: ['breakrite1'],
  maluchrite: ['maluchrite1'],
  rhythm: ['rhythm1'],
  mindArcade: ['mindArcade1'],
  pushups: ['pushups1'],
  reflection: ['reflection1'],
  reflectionRain: ['reflectionRain1'],
  reflectionNight: ['reflectionNight1'],
};

const STAGE_SUFFIX: Record<BobrStage, string> = { HATCHLING: 'h', YOUNG: 'y', MATURE: 'm', ANCIENT: 'a' };
/** The i18n key of line `id` as Bóbr says it at `stage`. */
export const lineKey = (id: string, stage: BobrStage) => `bl.${id}.${STAGE_SUFFIX[stage]}`;
/** Every key a line can be (the i18n test checks each is translated). */
export const LINE_KEYS = Object.values(CUES).flat().flatMap(id => (['HATCHLING', 'YOUNG', 'MATURE', 'ANCIENT'] as const).map(s => lineKey(id, s)));
