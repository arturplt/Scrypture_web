import { DEFAULT_MIX, type SoundMix } from '../audio/levels';
import type { Achievement, CustomCategory, Habit, Task, UserStats } from '../domain';
import type { FishBook } from '../domain/fishing';
import { DEFAULT_LOOK, DEFAULT_PEN, emptyExerciseSave, emptyMindMaps, emptyNotes, emptyPlanner, emptyQuizSave, emptyBreakriteSave, emptyMaluchSave, emptyRhythmSave, emptyRockSave, emptySanctuarySave, emptyWorlds, emptyStory, emptyValley, initialStats, seedAchievements, type ExerciseSave, type Look, type PenSettings, type MindMapsSave, type NotesSave, type PlannerSave, type QuizSave, type BreakriteSave, type MaluchSave, type RhythmSave, type RockSave, type SanctuarySave, type StorySave, type ValleySave, type WorldsSave } from '../domain';

export interface ChatMessage {
  id: string;
  type: 'NORMAL' | 'QUICK_ACTION' | 'SYSTEM';
  fromBobr: boolean;
  text: string;
  at: number;
}

/** Something deleted on purpose, so that an older copy of the save does not bring it back. */
export interface Tombstone { kind: string; id: string; at: number }
export const MAX_TOMBSTONES = 2000;

export interface AppState {
  version: number;
  deleted: Tombstone[];
  user: { name: string | null; onboarded: boolean; tutorialSeen: boolean };
  tasks: Task[];
  /** your own task categories */
  categories: CustomCategory[];
  habits: Habit[];
  stats: UserStats;
  /** How many times the stats were reset on purpose. Sync adds up what each device earned, which would bring a reset right back; the side with the higher count wins the stats whole. */
  statsReset: number;
  achievements: Achievement[];
  inventory: Record<string, number>; // itemId -> amount
  chat: ChatMessage[];
  /** Rock-throwing minigame: lifetime stats + the best scores. */
  rockGame: RockSave;
  /** Lake District: the named waters the plane has flown over (across all worlds), for the lake achievements. */
  lakesFlown: string[];
  /** The birds caught by tapping them (pen and intro): species id -> times caught (domain/birdCollection.ts). */
  birds: Record<string, number>;
  /** The fish caught in the pen: how many of each, and the longest (domain/fishing.ts). */
  fish: FishBook;
  /** Paperplane: how many flights have reached orbit (across all worlds), for the orbit achievements. */
  orbitsReached: number;
  /** Lifetime counters for the app achievements (workouts done, notes made, ...): keys are listed in domain/achievements.ts (COUNT_KEYS). They only go up, so deleting things never loses progress. */
  counts: Record<string, number>;
  /** Sanctuary block builder: saved levels + the unsaved work in progress. */
  sanctuary: SanctuarySave;
  /** Mind maps: boxes and the links between them. */
  mindMaps: MindMapsSave;
  notes: NotesSave;
  /** Exercise tracker: the workouts (one may be in progress). */
  exercise: ExerciseSave;
  /** Planner: activities on the calendar and the shortlist of to-dos. */
  planner: PlannerSave;
  /** Mind Arcade: lifetime counters, best scores and what you have practised. */
  quiz: QuizSave;
  /** Rhythm & Reflex: levels, latency offset and bests. */
  rhythm: RhythmSave;
  /** Breakrite: campaign progress, bests and the interrupted game. */
  breakrite: BreakriteSave;
  /** Maluchrite: best time per level. */
  maluch: MaluchSave;
  /** Bóbr world map: saved worlds (seed + changes + plane + sky). */
  worlds: WorldsSave;
  /** Between the Knocks: the egg's knocks, the story scenes played, the last visit (domain/story.ts). */
  story: StorySave;
  /** Bóbr's valley: where he is along it and what has been built there (domain/valley.ts). */
  valley: ValleySave;
  bobr: { happiness: number; happinessAt: number; lastInteraction: number; feedings: number; /** accepted trades (absent in older saves) */ trades?: number; /** excited until then: a berry was just eaten */ treatUntil?: number; /** playful until then: a level-up or an achievement */ mischiefUntil?: number };
  settings: { frameTheme: string; language: 'EN' | 'LA' | 'PL'; fullscreen: boolean; /** sound volume 0..1 (0 = off) */ volume: number; soundMix: SoundMix; /** switch off animations */ reduceMotion?: boolean; /** stronger text and border colours */ highContrast?: boolean; /** vibrate on taps that matter (unset = on) */ haptics?: boolean; /** Bóbr's pen: screen filter, sky clock, scenery (see domain/penSettings.ts) */ pen?: PenSettings } & Look;
}

export const CURRENT_VERSION = 1;

export const defaultState = (now = Date.now()): AppState => ({
  version: CURRENT_VERSION,
  deleted: [],
  user: { name: null, onboarded: false, tutorialSeen: false },
  tasks: [],
  categories: [],
  habits: [],
  stats: initialStats(),
  statsReset: 0,
  achievements: seedAchievements(),
  inventory: {},
  chat: [],
  rockGame: emptyRockSave(),
  lakesFlown: [],
  birds: {},
  fish: {},
  orbitsReached: 0,
  counts: {},
  sanctuary: emptySanctuarySave(),
  mindMaps: emptyMindMaps(),
  notes: emptyNotes(),
  exercise: emptyExerciseSave(),
  planner: emptyPlanner(),
  quiz: emptyQuizSave(),
  rhythm: emptyRhythmSave(),
  breakrite: emptyBreakriteSave(),
  maluch: emptyMaluchSave(),
  worlds: emptyWorlds(),
  story: emptyStory(),
  valley: emptyValley(),
  bobr: { happiness: 1, happinessAt: now, lastInteraction: now, feedings: 0 },
  settings: { frameTheme: 'green_bev', language: 'EN', fullscreen: true, volume: 0.7, soundMix: { ...DEFAULT_MIX }, reduceMotion: false, highContrast: false, haptics: true, pen: DEFAULT_PEN, ...DEFAULT_LOOK },
});

/** Transient UI events (not persisted): level-ups and achievement unlocks to celebrate. */
export type AppEvent =
  | { type: 'levelUp'; level: number }
  | { type: 'achievement'; achievement: Achievement }
  | { type: 'taskComplete'; taskId: string; xp: number };
