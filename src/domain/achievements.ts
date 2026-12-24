import { emptyRockStats, type RockStats } from './rockgame';
import type { RhythmSave } from './rhythmsave';
import { BREAKRITE_LEVELS, BREAKRITE_MODES, type BreakriteSave } from './breakritesave';
import { MALUCH_LEVELS, type MaluchSave } from './maluchsave';
import { COURSE_UNITS, RHYTHM_UNITS, mathUnitsPassed, rhythmUnitsPassed, unitsPassed, type QuizSave } from './quizsave';
import { cleanCount } from './progress';
import { BIRDS, GROUPS, type GroupName } from './birds';
import { byGroup, caughtCount, type BirdBook } from './birdCollection';
import { FISH, fishCaught, type FishBook } from './fishing';
import { fieldStats, type Field } from './fieldNotes';
import type { Achievement, AchievementCategory, Rarity, UserStats } from './types';

type Def = [condition: string, title: string, description: string, category: AchievementCategory, rarity: Rarity];

/** What each group of birds is called in the trophy list (the group's own names are in the Faunarite labels). */
const BIRD_GROUP_NAME: Record<GroupName, string> = { garden: 'garden', thrushes: 'thrush and starling', finches: 'finch', woods: 'woodland', crows: 'crow', pigeons: 'pigeon and dove', meadows: 'meadow', aerial: 'swift and swallow', water: 'waterfowl', marsh: 'marsh', waders: 'wader', raptors: 'bird of prey', owls: 'owl', moor: 'moorland', gulls: 'gull', seabirds: 'seabird' };
const BIRD_GROUP_TITLE: Record<GroupName, string> = { garden: 'Garden Gang', thrushes: 'Thrush Hour', finches: 'Finch Fan', woods: 'Woodland Walk', crows: 'Corvid Club', pigeons: 'Dovecote', meadows: 'Meadow Song', aerial: 'Sky Dancers', water: 'Duck Pond', marsh: 'Marsh Mystery', waders: 'Mudflat Walkers', raptors: 'Eyes of the Hunter', owls: 'Night Shift', moor: 'Moorland Hush', gulls: 'Gull Gathering', seabirds: 'Salt and Spray' };

const DEFS: Def[] = [
  ['first_task', 'First Step', 'Complete your first task', 'TASK', 'COMMON'],
  ['ten_tasks', 'Task Master', 'Complete 10 tasks', 'TASK', 'UNCOMMON'],
  ['fifty_tasks', 'Productivity Pro', 'Complete 50 tasks', 'TASK', 'RARE'],
  ['hundred_tasks', 'Task Legend', 'Complete 100 tasks', 'TASK', 'EPIC'],
  ['level_5', 'Rising Star', 'Reach Level 5', 'STAT', 'UNCOMMON'],
  ['level_10', 'Master Builder', 'Reach Level 10', 'STAT', 'LEGENDARY'],
  ['streak_7', 'Week Warrior', 'Maintain a 7-day habit streak', 'STREAK', 'UNCOMMON'],
  ['streak_30', 'Month Master', 'Maintain a 30-day habit streak', 'STREAK', 'EPIC'],
  ['body_100', 'Body Builder', 'Reach 100 Body points', 'STAT', 'RARE'],
  ['mind_100', 'Mind Master', 'Reach 100 Mind points', 'STAT', 'RARE'],
  ['soul_100', 'Soul Seeker', 'Reach 100 Soul points', 'STAT', 'RARE'],
  // Rock-throwing minigame (evaluated when the game is ported)
  ['rock_game_first', 'First Throw', 'Complete your first rock throwing game', 'SPECIAL', 'COMMON'],
  ['rock_game_bullseye_10', 'Bullseye', 'Hit 10 perfect center shots', 'SPECIAL', 'UNCOMMON'],
  ['rock_game_combo_10', 'Combo Master', 'Achieve a 10x combo', 'SPECIAL', 'RARE'],
  ['rock_game_speed_30s', 'Speed Demon', 'Complete a level in under 30 seconds', 'SPECIAL', 'UNCOMMON'],
  ['rock_game_score_1000', 'High Score', 'Reach 1000 points in a single game', 'SPECIAL', 'RARE'],
  ['rock_game_perfect_level', 'Perfectionist', 'Complete a level without missing a throw', 'SPECIAL', 'UNCOMMON'],
  ['rock_game_max_distance', 'Distance King', 'Hit a far-away target from near the edge of the field', 'SPECIAL', 'RARE'],
  // Lake District: flying over its named waters
  ['lake_first', 'Over the Water', 'Fly over a lake in the Lake District', 'PAPERPLANE', 'COMMON'],
  ['lake_5', 'Lake Hopper', 'Fly over 5 different lakes', 'PAPERPLANE', 'UNCOMMON'],
  ['lake_10', 'Lakeland Explorer', 'Fly over 10 different lakes', 'PAPERPLANE', 'RARE'],
  ['lake_windermere', 'Queen of the Lakes', 'Fly over Windermere', 'PAPERPLANE', 'UNCOMMON'],
  ['lake_ullswater', 'Ullswater Steamer', 'Fly over Ullswater', 'PAPERPLANE', 'UNCOMMON'],
  ['road_m6', 'Motorway Overpass', 'Fly over the M6 motorway', 'PAPERPLANE', 'UNCOMMON'],
  ['lake_coniston', 'Coniston Crossing', 'Fly over Coniston Water', 'PAPERPLANE', 'COMMON'],
  // Paperplane: the rocket stage
  ['orbit_first', 'Low Orbit', 'Reach orbit with the paper plane', 'PAPERPLANE', 'RARE'],
  ['orbit_10', 'Frequent Orbiter', 'Reach orbit 10 times', 'PAPERPLANE', 'EPIC'],
  ['eclipse_total', 'Totality', 'Fly through the total shadow of the moon in a solar eclipse', 'PAPERPLANE', 'RARE'],
  ['eclipse_stars', 'Stars at Noon', 'See a total eclipse with the Milky Way showing in the daytime sky', 'PAPERPLANE', 'EPIC'],
  ['moon_encounter', 'Captured', "Climb out to the moon's pull and be caught by it", 'PAPERPLANE', 'RARE'],
  ['moon_orbit', 'Lunar Orbit', 'Settle into a steady orbit round the moon', 'PAPERPLANE', 'RARE'],
  ['moon_landing', 'One Small Hop', 'Land on the moon', 'PAPERPLANE', 'EPIC'],
  ['moon_soft', 'Soft Touch', 'Land on the moon without a bump', 'PAPERPLANE', 'EPIC'],
  ['moon_return', 'Free Return', 'Come home from the moon', 'PAPERPLANE', 'RARE'],
  ['moon_relic_1', 'Moon Collector', 'Pick up a relic on the moon', 'PAPERPLANE', 'RARE'],
  ['moon_relic_5', 'Moon Hoarder', 'Pick up five relics on the moon', 'PAPERPLANE', 'EPIC'],
  ['moon_relic_all', 'Lunar Curator', 'Find one of every kind of moon relic', 'PAPERPLANE', 'LEGENDARY'],
  ['earthrise', 'Earthrise', 'See your planet rise over the moon from the ground', 'PAPERPLANE', 'RARE'],
  // Photo mode (see photoachieve.ts): what the picture shows
  ['photo_first', 'Say Cheese', 'Take a photo', 'PAPERPLANE', 'COMMON'],
  ['photo_sunrise', 'First Light', 'Photograph a sunrise', 'PAPERPLANE', 'UNCOMMON'],
  ['photo_sunset', 'Golden Hour', 'Photograph a sunset', 'PAPERPLANE', 'UNCOMMON'],
  ['photo_moon', 'Moonshot', 'Photograph the moon in the night sky', 'PAPERPLANE', 'UNCOMMON'],
  ['photo_eclipse', 'Eclipse Chaser', 'Photograph a total solar eclipse', 'PAPERPLANE', 'EPIC'],
  ['photo_hill', 'Hill Portrait', 'Photograph a hill from the ground', 'PAPERPLANE', 'COMMON'],
  ['photo_mountain', 'Mountain Portrait', 'Photograph a mountain from the ground', 'PAPERPLANE', 'UNCOMMON'],
  ['photo_peak', 'Roof of the World', 'Photograph the snowy top of a high mountain', 'PAPERPLANE', 'RARE'],
  ['photo_planet_orbit', 'Overview Effect', 'Photograph the planet from orbit, looking straight down', 'PAPERPLANE', 'RARE'],
  ['photo_moon_orbit', 'Moon from Above', 'Photograph the moon from orbit', 'PAPERPLANE', 'RARE'],
  ['photo_earth_moon', 'Earth from the Moon', 'Photograph your planet from the surface of the moon', 'PAPERPLANE', 'RARE'],
  ['photo_earth_lunar_orbit', 'Blue Marble', 'Photograph your planet from orbit round the moon', 'PAPERPLANE', 'EPIC'],
  ['burn_first', 'Toasted Paper', 'Burn up in fire, lightning or on re-entry', 'PAPERPLANE', 'COMMON'],
  // Mind Arcade
  ['quiz_first', 'Quiz Beaver', 'Finish your first Mind Arcade round', 'MIND', 'COMMON'],
  ['quiz_100', 'Sharp Mind', 'Answer 100 Mind Arcade questions right', 'MIND', 'UNCOMMON'],
  ['quiz_daily_3', 'Daily Habit', 'Finish the Daily Challenge 3 days in a row', 'MIND', 'UNCOMMON'],
  ['quiz_played_10', 'Regular', 'Finish 10 Mind Arcade rounds', 'MIND', 'COMMON'],
  ['quiz_played_50', 'Arcade Devotee', 'Finish 50 Mind Arcade rounds', 'MIND', 'RARE'],
  ['quiz_500', 'Scholar', 'Answer 500 Mind Arcade questions right', 'MIND', 'RARE'],
  ['quiz_2000', 'Professor', 'Answer 2000 Mind Arcade questions right', 'MIND', 'EPIC'],
  ['quiz_streak_25', 'Unstoppable', 'Answer 25 questions right in a row', 'MIND', 'EPIC'],
  ['quiz_daily_7', 'Week of Wisdom', 'Finish the Daily Challenge 7 days in a row', 'MIND', 'RARE'],
  ['quiz_daily_30', 'Daily Devotion', 'Finish the Daily Challenge 30 days in a row', 'MIND', 'EPIC'],
  ['quiz_climb_6', 'Word Climber', 'Solve a 6-letter word in Word Climb', 'MIND', 'UNCOMMON'],
  ['quiz_climb_10', 'Summit', 'Solve a 10-letter word in Word Climb', 'MIND', 'EPIC'],
  ['quiz_mystery_400', 'Sharp Detective', 'Score 400 or more in Mystery Answer', 'MIND', 'RARE'],
  ['quiz_chain_100', 'Chain Master', 'Link 10 answers in a Category Chain', 'MIND', 'RARE'],
  ['quiz_nameall_200', 'Name Dropper', 'Score 200 in Name Them All', 'MIND', 'RARE'],
  ['quiz_where_15000', 'Globetrotter', 'Score 15000 or more in Where in the World?', 'MIND', 'RARE'],
  ['quiz_where_22000', 'Pinpoint', 'Score 22000 or more in Where in the World?', 'MIND', 'EPIC'],
  ['quiz_modes_6', 'Arcade Explorer', 'Play 6 different Mind Arcade games', 'MIND', 'UNCOMMON'],
  ['quiz_modes_10', 'Arcade Master', 'Play all 11 Mind Arcade games', 'MIND', 'EPIC'],
  ['quiz_kinds_10', 'Well Rounded', 'Answer 10 or more questions in each of 10 different kinds of question', 'MIND', 'RARE'],
  ['quiz_editor', 'Fact Checker', 'Check a contested answer or fix one', 'MIND', 'UNCOMMON'],
  ['quiz_streak_10', 'On a Roll', 'Answer 10 questions right in a row', 'MIND', 'RARE'],
  ['quiz_unit_1', 'Student of Thought', 'Pass your first unit quiz in Learn to think', 'MIND', 'COMMON'],
  ['quiz_unit_8', 'Clear Thinker', 'Pass 8 units of Learn to think', 'MIND', 'RARE'],
  ['br_first', 'First Timber Down', 'Clear your first Breakrite level', 'BREAKRITE', 'COMMON'],
  ['br_chain', 'Chain Reaction', 'Break 8 bricks with one explosion in Breakrite', 'BREAKRITE', 'RARE'],
  ['br_multi', 'Multiball Madness', 'Have 9 balls in the air in Breakrite', 'BREAKRITE', 'RARE'],
  ['br_perfect', 'Perfect Board', 'Clear a Breakrite level without losing a life', 'BREAKRITE', 'UNCOMMON'],
  ['br_last_life', 'Last Life Legend', 'Clear a Breakrite level on your last life', 'BREAKRITE', 'RARE'],
  ['br_meadow', 'Meadow Cleared', 'Clear all 10 Meadow levels in Breakrite', 'BREAKRITE', 'EPIC'],
  ['br_campaign', 'Master Builder', 'Clear all 70 Breakrite levels', 'BREAKRITE', 'EPIC'],
  ['br_score', 'High Water', 'Score 100000 in one game of Breakrite', 'BREAKRITE', 'RARE'],
  ['br_daily', 'Daily Timber', 'Beat a Breakrite Daily Challenge', 'BREAKRITE', 'UNCOMMON'],
  ['br_precision', 'Precision Master', 'Beat 5 Breakrite Precision boards', 'BREAKRITE', 'RARE'],
  ['br_destroyer', 'Brick Destroyer', 'Destroy 2000 bricks in Breakrite', 'BREAKRITE', 'UNCOMMON'],
  ['br_modes', 'Master of All Dams', 'Win every Breakrite mode', 'BREAKRITE', 'EPIC'],
  ['ml_first', 'Little Engine', 'Finish a Maluchrite level', 'MALUCH', 'COMMON'],
  ['ml_half', 'On the Road', 'Finish 5 Maluchrite levels', 'MALUCH', 'UNCOMMON'],
  ['ml_all', 'Grand Tourer', 'Finish all 10 Maluchrite levels', 'MALUCH', 'EPIC'],
  ['ml_rally', 'Rally 69', 'Best times of all 10 Maluchrite levels add up to under 2 minutes', 'MALUCH', 'RARE'],
  ['ml_hill_300', 'Over the Hills', 'Drive 300 m in Maluchrite hill mode', 'MALUCH', 'UNCOMMON'],
  ['ml_hill_1000', 'Long Way Home', 'Drive 1000 m in Maluchrite hill mode', 'MALUCH', 'EPIC'],
  ['rhythm_first', 'Metronome Beaver', 'Finish your first Rhythm & Reflex game', 'RHYTHM', 'COMMON'],
  ['rhythm_played_25', 'Groove Regular', 'Finish 25 Rhythm & Reflex games', 'RHYTHM', 'UNCOMMON'],
  ['rhythm_level_6', 'Steady Hands', 'Reach level 6 in Rhythm Rounds', 'RHYTHM', 'UNCOMMON'],
  ['rhythm_level_12', 'Drummer', 'Reach level 12 in Rhythm Rounds', 'RHYTHM', 'EPIC'],
  ['rhythm_perfect_6', 'Dead On', 'Hit 6 Perfect taps in one Rhythm round', 'RHYTHM', 'RARE'],
  ['rhythm_survive_10', 'Survivor', 'Last 10 listen-and-play pairs in Rhythm Survival', 'RHYTHM', 'RARE'],
  ['rhythm_course_1', 'First Beat', 'Pass your first unit of the Rhythm course', 'RHYTHM', 'COMMON'],
  ['rhythm_course_6', 'Reading Rhythms', 'Pass 6 units of the Rhythm course', 'RHYTHM', 'RARE'],
  ['rhythm_course_all', 'Rhythm Scholar', 'Pass every unit of the Rhythm course', 'RHYTHM', 'EPIC'],
  ['reflex_250', 'Quick Paws', 'Get a Reflex block median under 250 ms', 'RHYTHM', 'RARE'],
  ['quiz_unit_all', 'Master of Thought', 'Pass every unit of Learn to think', 'MIND', 'EPIC'],
  // Apps: exercise, pushups, notes, mind maps, sanctuary, pixelite, Bóbr's pen, planner, Word & Number, Math course
  ['exercise_first', 'Warm-Up', 'Finish your first workout', 'EXERCISE', 'COMMON'],
  ['exercise_10', 'Gym Beaver', 'Finish 10 workouts', 'EXERCISE', 'UNCOMMON'],
  ['exercise_50', 'Iron Habit', 'Finish 50 workouts', 'EXERCISE', 'RARE'],
  ['pushups_20', 'Twenty Down', 'Do 20 pushups in one Pushups session', 'EXERCISE', 'UNCOMMON'],
  ['pushups_50', 'Fifty Strong', 'Do 50 pushups in one Pushups session', 'EXERCISE', 'RARE'],
  ['pushups_500', 'Pushup Legend', 'Do 500 pushups in total', 'EXERCISE', 'EPIC'],
  ['notes_first', 'Dear Diary', 'Write your first note', 'NOTES', 'COMMON'],
  ['notes_10', 'Note Taker', 'Write 10 notes', 'NOTES', 'UNCOMMON'],
  ['mindmap_first', 'Mapmaker', 'Make your first mind map', 'MINDMAP', 'COMMON'],
  ['mindmap_nodes_20', 'Branching Out', 'Put 20 boxes in one mind map', 'MINDMAP', 'UNCOMMON'],
  ['mindmap_maps_5', 'Cartographer', 'Make 5 mind maps', 'MINDMAP', 'RARE'],
  ['sanctuary_first', 'Block Builder', 'Save your first Sanctuary level', 'SANCTUARY', 'COMMON'],
  ['sanctuary_5', 'Level Designer', 'Save 5 Sanctuary levels', 'SANCTUARY', 'RARE'],
  ['pixelite_export', 'Pixel Pusher', 'Export a picture from Pixelite', 'PIXELITE', 'COMMON'],
  ['pixelite_10', 'Pixel Artist', 'Export 10 pictures from Pixelite', 'PIXELITE', 'UNCOMMON'],
  ['bobr_feed_first', 'Snack Time', 'Feed Bóbr for the first time', 'BOBR', 'COMMON'],
  ['bobr_feed_10', 'Good Keeper', 'Feed Bóbr 10 times', 'BOBR', 'UNCOMMON'],
  ['bobr_feed_100', 'Best Friend', 'Feed Bóbr 100 times', 'BOBR', 'EPIC'],
  ['bobr_trade_5', 'Market Day', 'Trade with Bóbr 5 times', 'BOBR', 'UNCOMMON'],
  ['bobr_trade_25', 'Shrewd Trader', 'Trade with Bóbr 25 times', 'BOBR', 'RARE'],
  ['plan_done_1', 'On the Calendar', 'Tick off a planned activity', 'PLANNER', 'COMMON'],
  ['plan_done_10', 'Well Planned', 'Tick off 10 planned activities', 'PLANNER', 'UNCOMMON'],
  ['plan_done_50', 'Master Planner', 'Tick off 50 planned activities', 'PLANNER', 'RARE'],
  ['wn_level_6', 'Word Smith', 'Reach level 6 in a Word & Number game', 'MIND', 'UNCOMMON'],
  ['wn_level_12', 'Word & Number Master', 'Reach level 12 in a Word & Number game', 'MIND', 'EPIC'],
  ['wn_games_11', 'All Rounder', 'Reach a level in all 11 Word & Number games', 'MIND', 'RARE'],
  ['math_unit_1', 'Counting Beaver', 'Pass your first unit of the Math course', 'MIND', 'COMMON'],
  ['math_unit_all', 'Maths Whiz', 'Pass every unit of the Math course', 'MIND', 'EPIC'],
  // Rock throwing and Paperplane: more milestones
  ['rock_played_25', 'Rock Regular', 'Finish 25 rock throwing games', 'SPECIAL', 'UNCOMMON'],
  ['rock_level_10', 'Deep Cut', 'Reach level 10 in rock throwing', 'SPECIAL', 'RARE'],
  ['rock_targets_500', 'Target Practice', 'Hit 500 targets in total', 'SPECIAL', 'RARE'],
  ['paper_worlds_3', 'World Builder', 'Make 3 worlds in Paperplane', 'PAPERPLANE', 'UNCOMMON'],
  ['paper_hoops_100', 'Hoop Hero', 'Fly through 100 hoops in total', 'PAPERPLANE', 'RARE'],
  ['paper_dam', 'Dam Good', 'Help the beavers lay a dam', 'PAPERPLANE', 'UNCOMMON'],
  // Faunarite: birds caught by tapping them in Bóbr's pen (domain/birdCollection.ts)
  ['bird_first', 'Sharp Eyes', 'Discover your first bird', 'BIRDS', 'COMMON'],
  ['bird_10', 'Bird Watcher', 'Discover 10 different birds', 'BIRDS', 'UNCOMMON'],
  ['bird_30', 'Twitcher', 'Discover 30 different birds', 'BIRDS', 'UNCOMMON'],
  ['bird_60', 'Aviary Keeper', 'Discover 60 different birds', 'BIRDS', 'RARE'],
  ['bird_all', 'Complete Field Guide', 'Discover all 120 birds', 'BIRDS', 'LEGENDARY'],
  // The Pen's field notebook: watching animals, following their tracks, finding who lives where
  ['field_first', 'First Entry', 'Watch an animal through the binoculars and write it up', 'BIRDS', 'COMMON'],
  ['field_10', 'Naturalist', 'Record 10 different animals', 'BIRDS', 'UNCOMMON'],
  ['field_30', 'Field Biologist', 'Record 30 different animals', 'BIRDS', 'RARE'],
  ['field_acts_25', 'Behaviour Notes', 'Record 25 different behaviours across your animals', 'BIRDS', 'UNCOMMON'],
  ['field_tracks_5', 'Tracker', 'Follow the tracks of 5 different animals', 'BIRDS', 'UNCOMMON'],
  ['field_dens_3', 'Home Visit', 'Find 3 different animals at home in their burrows', 'BIRDS', 'UNCOMMON'],
  ['field_young', 'Nursery Watch', 'See a family with young', 'BIRDS', 'UNCOMMON'],
  ['field_hunt', 'Food Chain', 'Watch a hunter stalk or chase its prey', 'BIRDS', 'RARE'],
  ['field_rare', 'Rare Encounter', 'Record a rare animal', 'BIRDS', 'RARE'],
  ['fish_first', 'First Bite', 'Catch a fish in the pen', 'BIRDS', 'COMMON'],
  ['fish_10', 'Angler', 'Catch 10 different fish', 'BIRDS', 'UNCOMMON'],
  ['fish_25', 'Master Angler', 'Catch 25 different fish', 'BIRDS', 'RARE'],
  ['fish_all', 'Every Last Fish', 'Catch all 48 kinds of fish', 'BIRDS', 'LEGENDARY'],
  ...GROUPS.map((g): Def => [`bird_group_${g}`, `${BIRD_GROUP_TITLE[g]}`, `Discover every ${BIRD_GROUP_NAME[g]} bird`, 'BIRDS', g === 'garden' ? 'UNCOMMON' : 'RARE']),
];

export const seedAchievements = (): Achievement[] =>
  DEFS.map(([condition, title, description, category, rarity]) =>
    ({ id: condition, condition, title, description, category, rarity, unlocked: false, unlockedAt: null }));

export interface AchievementContext {
  stats: UserStats;
  maxHabitStreak: number;
  /** Rock-throwing progress; absent means no games played. */
  rock?: RockStats;
  /** Named Lake District waters flown over. */
  lakes?: string[];
  /** Paperplane flights that reached orbit (all worlds). */
  orbits?: number;
  /** Mind Arcade progress. */
  quiz?: QuizSave;
  /** Rhythm & Reflex progress. */
  rhythm?: RhythmSave;
  breakrite?: BreakriteSave;
  maluch?: MaluchSave;
  /** Lifetime counters (see COUNT_KEYS). */
  counts?: Record<string, number>;
  /** Bóbr's pen: times fed and traded with. */
  bobr?: { feedings: number; trades?: number };
  /** Birds caught (domain/birdCollection.ts). */
  birds?: BirdBook;
  /** Fish caught (domain/fishing.ts). */
  fish?: FishBook;
  /** The Pen's field notebook (domain/fieldNotes.ts). */
  field?: Field;
  /** Planner activities ticked done right now. */
  plannerDone?: number;
  /** Paperplane worlds (the moons do not count). */
  worlds?: { moon?: unknown; scores?: { hoops: number }[]; beavers?: { dams: unknown[] } }[];
}

/** The keys of `counts`. 'sum' ones add up, 'max' ones keep the best. */
export const COUNT_KEYS = { workouts: 'sum', pu_reps: 'sum', pu_best: 'max', notes: 'sum', maps: 'sum', map_nodes: 'max', levels: 'sum', px_export: 'sum' } as const;
export type CountKey = keyof typeof COUNT_KEYS;
/** A counter changed: `counts` with `n` added (or, for a 'max' key, raised to `n`). */
export const bumpCount = (counts: Record<string, number> | undefined, key: CountKey, n = 1): Record<string, number> => {
  const c = counts ?? {}, cur = c[key] ?? 0;
  return { ...c, [key]: cleanCount(Math.min(1e9, COUNT_KEYS[key] === 'max' ? Math.max(cur, n) : cur + n)) };
};
export const sanitizeCounts = (raw: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (typeof raw === 'object' && raw !== null) for (const k of Object.keys(COUNT_KEYS)) { const v = (raw as Record<string, unknown>)[k]; if (typeof v === 'number' && v > 0) out[k] = cleanCount(Math.min(1e9, v)); }
  return out;
};
/** Two devices' counters: the higher of each (they only go up). */
export const mergeCounts = (a: Record<string, number> | undefined, b: Record<string, number> | undefined): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const k of Object.keys(COUNT_KEYS)) { const v = Math.max(a?.[k] ?? 0, b?.[k] ?? 0); if (v > 0) out[k] = v; }
  return out;
};

/** The flown-over list holds lakes and roads (the M6): only the waters count towards the lake achievements. */
const waterCount = (places: string[]) => places.filter(n => n !== 'M6' && !n.startsWith('ev:')).length;   // (names starting 'ev:' are things that happened in flight, kept in the same list)

const maluchMet = (m: MaluchSave | undefined, met: (v: { done: number; total: number; far: number }) => boolean) => {
  const times = Object.values(m?.best ?? {});
  return met({ done: times.length, total: times.reduce((a, b) => a + b, 0), far: m?.far ?? 0 });
};

/** The Math course has 10 units (quiz/lore/mathcourse.ts; a test keeps this in step). */
export const MATH_UNIT_COUNT = 10;
const topWn = (q?: QuizSave) => Math.max(0, ...Object.values(q?.wn ?? {}));
const playable = (w: NonNullable<AchievementContext['worlds']>) => w.filter(x => !x.moon);
const hoopsFlown = (w: NonNullable<AchievementContext['worlds']>) => playable(w).reduce((n, x) => n + (x.scores ?? []).reduce((m, r) => m + r.hoops, 0), 0);

/** The Faunarite trophies: a number of birds caught, or a whole group. */
const fieldMet = (condition: string, field: Field | undefined) => {
  const f = fieldStats(field);
  switch (condition) {
    case 'field_first': return f.species >= 1;
    case 'field_10': return f.species >= 10;
    case 'field_30': return f.species >= 30;
    case 'field_acts_25': return f.pairs >= 25;
    case 'field_tracks_5': return f.tracked >= 5;
    case 'field_dens_3': return f.dens >= 3;
    case 'field_young': return f.young >= 1;
    case 'field_hunt': return f.hunts >= 1;
    case 'field_rare': return Object.values(field ?? {}).some((n) => n.rare);
  }
  return false;
};
const birdMet = (condition: string, book: BirdBook, field?: Field) => {
  if (condition.startsWith('field_')) return fieldMet(condition, field);
  const n = caughtCount(book);
  switch (condition) {
    case 'bird_first': return n >= 1;
    case 'bird_10': return n >= 10;
    case 'bird_30': return n >= 30;
    case 'bird_60': return n >= 60;
    case 'bird_all': return n >= BIRDS.length;
  }
  if (condition.startsWith('bird_group_')) { const g = byGroup(book).find(x => `bird_group_${x.group}` === condition); return !!g && g.caught >= g.total; }
  return false;
};

/** Same rules as Android AchievementViewModel.checkAndUnlockAchievements (level checks use total XP). */
export function isConditionMet(condition: string, { stats, maxHabitStreak, rock = emptyRockStats(), lakes = [], orbits = 0, quiz, rhythm, breakrite, maluch, counts = {}, bobr, plannerDone = 0, worlds = [], birds = {}, fish, field }: AchievementContext): boolean {
  switch (condition) {
    case 'fish_first': return fishCaught(fish) >= 1;
    case 'fish_10': return fishCaught(fish) >= 10;
    case 'fish_25': return fishCaught(fish) >= 25;
    case 'fish_all': return fishCaught(fish) >= FISH.length;
    case 'first_task': return stats.totalTasksCompleted >= 1;
    case 'ten_tasks': return stats.totalTasksCompleted >= 10;
    case 'fifty_tasks': return stats.totalTasksCompleted >= 50;
    case 'hundred_tasks': return stats.totalTasksCompleted >= 100;
    case 'level_5': return stats.totalExperiencePoints >= 700;
    case 'level_10': return stats.totalExperiencePoints >= 2700;
    case 'streak_7': return maxHabitStreak >= 7;
    case 'streak_30': return maxHabitStreak >= 30;
    case 'body_100': return stats.body >= 100;
    case 'mind_100': return stats.mind >= 100;
    case 'soul_100': return stats.soul >= 100;
    case 'rock_game_first': return rock.gamesPlayed >= 1;
    case 'rock_game_bullseye_10': return rock.bullseyes >= 10;
    case 'rock_game_combo_10': return rock.longestCombo >= 10;
    case 'rock_game_speed_30s': return rock.fastLevel;
    case 'rock_game_score_1000': return rock.highScore >= 1000;
    case 'rock_game_perfect_level': return rock.perfectLevel;
    case 'rock_game_max_distance': return rock.farHit;
    case 'lake_first': return waterCount(lakes) >= 1;
    case 'lake_5': return waterCount(lakes) >= 5;
    case 'lake_10': return waterCount(lakes) >= 10;
    case 'road_m6': return lakes.includes('M6');
    case 'lake_windermere': return lakes.includes('Windermere');
    case 'lake_ullswater': return lakes.includes('Ullswater');
    case 'lake_coniston': return lakes.includes('Coniston Water');
    case 'orbit_first': return orbits >= 1;
    case 'orbit_10': return orbits >= 10;
    case 'eclipse_total': return lakes.includes('ev:eclipse');
    case 'eclipse_stars': return lakes.includes('ev:eclipse_mw');
    case 'moon_encounter': return lakes.includes('ev:moon_encounter');
    case 'moon_orbit': return lakes.includes('ev:moon_orbit');
    case 'moon_landing': return lakes.includes('ev:moon_landing');
    case 'moon_soft': return lakes.includes('ev:moon_soft');
    case 'moon_return': return lakes.includes('ev:moon_return');
    case 'moon_relic_1': return lakes.includes('ev:moon_relic_1');
    case 'moon_relic_5': return lakes.includes('ev:moon_relic_5');
    case 'moon_relic_all': return lakes.includes('ev:moon_relic_all');
    case 'earthrise': return lakes.includes('ev:earthrise');
    case 'photo_first': return lakes.includes('ev:photo');
    case 'photo_sunrise': return lakes.includes('ev:photo_sunrise');
    case 'photo_sunset': return lakes.includes('ev:photo_sunset');
    case 'photo_moon': return lakes.includes('ev:photo_moon');
    case 'photo_eclipse': return lakes.includes('ev:photo_eclipse');
    case 'photo_hill': return lakes.includes('ev:photo_hill');
    case 'photo_mountain': return lakes.includes('ev:photo_mountain');
    case 'photo_peak': return lakes.includes('ev:photo_peak');
    case 'photo_planet_orbit': return lakes.includes('ev:photo_planet_orbit');
    case 'photo_moon_orbit': return lakes.includes('ev:photo_moon_orbit');
    case 'photo_earth_moon': return lakes.includes('ev:photo_earth_moon');
    case 'photo_earth_lunar_orbit': return lakes.includes('ev:photo_earth_lunar_orbit');
    case 'burn_first': return lakes.includes('ev:burned');
    case 'quiz_first': return (quiz?.played ?? 0) >= 1;
    case 'quiz_100': return (quiz?.correct ?? 0) >= 100;
    case 'quiz_daily_3': return (quiz?.streak ?? 0) >= 3;
    case 'quiz_played_10': return (quiz?.played ?? 0) >= 10;
    case 'quiz_played_50': return (quiz?.played ?? 0) >= 50;
    case 'quiz_500': return (quiz?.correct ?? 0) >= 500;
    case 'quiz_2000': return (quiz?.correct ?? 0) >= 2000;
    case 'quiz_streak_25': return (quiz?.bestStreak ?? 0) >= 25;
    case 'quiz_daily_7': return (quiz?.streak ?? 0) >= 7;
    case 'quiz_daily_30': return (quiz?.streak ?? 0) >= 30;
    case 'quiz_climb_6': return (quiz?.climb ?? 0) >= 6;
    case 'quiz_climb_10': return (quiz?.climb ?? 0) >= 10;
    case 'quiz_mystery_400': return (quiz?.best.mystery ?? 0) >= 400;
    case 'quiz_chain_100': return (quiz?.best.chain ?? 0) >= 100;
    case 'quiz_nameall_200': return (quiz?.best.nameall ?? 0) >= 200;
    case 'quiz_modes_6': return Object.keys(quiz?.best ?? {}).length >= 6;
    case 'quiz_modes_10': return Object.keys(quiz?.best ?? {}).length >= 11;
    case 'quiz_where_15000': return (quiz?.best.where ?? 0) >= 15000;
    case 'quiz_where_22000': return (quiz?.best.where ?? 0) >= 22000;
    case 'quiz_kinds_10': return Object.values(quiz?.mastery ?? {}).filter(m => m[0] >= 10).length >= 10;
    case 'quiz_editor': return Object.keys(quiz?.fixes ?? {}).length > 0 || !!quiz?.flags.some(f => f.s === 'checked');
    case 'quiz_streak_10': return (quiz?.bestStreak ?? 0) >= 10;
    case 'ml_first': return maluchMet(maluch, ({ done }) => done >= 1);
    case 'ml_half': return maluchMet(maluch, ({ done }) => done >= 5);
    case 'ml_all': return maluchMet(maluch, ({ done }) => done >= MALUCH_LEVELS);
    case 'ml_rally': return maluchMet(maluch, ({ done, total }) => done >= MALUCH_LEVELS && total < 120000);
    case 'ml_hill_300': return maluchMet(maluch, ({ far }) => far >= 300);
    case 'ml_hill_1000': return maluchMet(maluch, ({ far }) => far >= 1000);
    case 'br_first': return (breakrite?.cleared ?? 0) >= 1;
    case 'br_chain': return (breakrite?.maxChain ?? 0) >= 8;
    case 'br_multi': return (breakrite?.maxBalls ?? 0) >= 9;
    case 'br_perfect': return (breakrite?.perfect ?? 0) >= 1;
    case 'br_last_life': return (breakrite?.lastLife ?? 0) >= 1;
    case 'br_meadow': return (breakrite?.cleared ?? 0) >= 10;
    case 'br_campaign': return (breakrite?.cleared ?? 0) >= BREAKRITE_LEVELS;
    case 'br_score': return (breakrite?.highScore ?? 0) >= 100000;
    case 'br_daily': return (breakrite?.daily ?? 0) >= 1;
    case 'br_precision': return (breakrite?.precision ?? 0) >= 5;
    case 'br_destroyer': return (breakrite?.bricks ?? 0) >= 2000;
    case 'br_modes': return (breakrite?.won.length ?? 0) >= BREAKRITE_MODES.length;
    case 'rhythm_first': return (rhythm?.played ?? 0) >= 1;
    case 'rhythm_played_25': return (rhythm?.played ?? 0) >= 25;
    case 'rhythm_level_6': return (rhythm?.bestLevel.rounds ?? 0) >= 6;
    case 'rhythm_level_12': return (rhythm?.bestLevel.rounds ?? 0) >= 12;
    case 'rhythm_perfect_6': return (rhythm?.maxPerfects ?? 0) >= 6;
    case 'rhythm_survive_10': return (rhythm?.bestPairs ?? 0) >= 10;
    case 'rhythm_course_1': return rhythmUnitsPassed(quiz) >= 1;
    case 'rhythm_course_6': return rhythmUnitsPassed(quiz) >= 6;
    case 'rhythm_course_all': return rhythmUnitsPassed(quiz) >= RHYTHM_UNITS;
    case 'reflex_250': return !!rhythm && rhythm.bestReflexMs > 0 && rhythm.bestReflexMs < 250;
    case 'quiz_unit_1': return unitsPassed(quiz) >= 1;
    case 'quiz_unit_8': return unitsPassed(quiz) >= 8;
    case 'quiz_unit_all': return unitsPassed(quiz) >= COURSE_UNITS;
    case 'exercise_first': return (counts.workouts ?? 0) >= 1;
    case 'exercise_10': return (counts.workouts ?? 0) >= 10;
    case 'exercise_50': return (counts.workouts ?? 0) >= 50;
    case 'pushups_20': return (counts.pu_best ?? 0) >= 20;
    case 'pushups_50': return (counts.pu_best ?? 0) >= 50;
    case 'pushups_500': return (counts.pu_reps ?? 0) >= 500;
    case 'notes_first': return (counts.notes ?? 0) >= 1;
    case 'notes_10': return (counts.notes ?? 0) >= 10;
    case 'mindmap_first': return (counts.maps ?? 0) >= 1;
    case 'mindmap_nodes_20': return (counts.map_nodes ?? 0) >= 20;
    case 'mindmap_maps_5': return (counts.maps ?? 0) >= 5;
    case 'sanctuary_first': return (counts.levels ?? 0) >= 1;
    case 'sanctuary_5': return (counts.levels ?? 0) >= 5;
    case 'pixelite_export': return (counts.px_export ?? 0) >= 1;
    case 'pixelite_10': return (counts.px_export ?? 0) >= 10;
    case 'bobr_feed_first': return (bobr?.feedings ?? 0) >= 1;
    case 'bobr_feed_10': return (bobr?.feedings ?? 0) >= 10;
    case 'bobr_feed_100': return (bobr?.feedings ?? 0) >= 100;
    case 'bobr_trade_5': return (bobr?.trades ?? 0) >= 5;
    case 'bobr_trade_25': return (bobr?.trades ?? 0) >= 25;
    case 'plan_done_1': return plannerDone >= 1;
    case 'plan_done_10': return plannerDone >= 10;
    case 'plan_done_50': return plannerDone >= 50;
    case 'wn_level_6': return topWn(quiz) >= 6;
    case 'wn_level_12': return topWn(quiz) >= 12;
    case 'wn_games_11': return Object.keys(quiz?.wn ?? {}).length >= 11;
    case 'math_unit_1': return mathUnitsPassed(quiz) >= 1;
    case 'math_unit_all': return mathUnitsPassed(quiz) >= MATH_UNIT_COUNT;
    case 'rock_played_25': return rock.gamesPlayed >= 25;
    case 'rock_level_10': return rock.bestLevel >= 10;
    case 'rock_targets_500': return rock.totalTargetsHit >= 500;
    case 'paper_worlds_3': return playable(worlds).length >= 3;
    case 'paper_hoops_100': return hoopsFlown(worlds) >= 100;
    case 'paper_dam': return playable(worlds).some(w => (w.beavers?.dams.length ?? 0) > 0);
    default: return birdMet(condition, birds, field);
  }
}

/** Returns the achievements list with newly met ones unlocked, plus which ones just unlocked. */
export function checkAchievements(list: Achievement[], ctx: AchievementContext, now: number) {
  const newlyUnlocked: Achievement[] = [];
  const next = list.map(a => {
    if (a.unlocked || !isConditionMet(a.condition, ctx)) return a;
    const u = { ...a, unlocked: true, unlockedAt: now };
    newlyUnlocked.push(u);
    return u;
  });
  return { achievements: next, newlyUnlocked };
}

const TARGETS: Record<string, [value: (c: AchievementContext) => number, target: number]> = {
  first_task: [c => c.stats.totalTasksCompleted, 1],
  ten_tasks: [c => c.stats.totalTasksCompleted, 10],
  fifty_tasks: [c => c.stats.totalTasksCompleted, 50],
  hundred_tasks: [c => c.stats.totalTasksCompleted, 100],
  level_5: [c => c.stats.totalExperiencePoints, 700],
  level_10: [c => c.stats.totalExperiencePoints, 2700],
  streak_7: [c => c.maxHabitStreak, 7],
  streak_30: [c => c.maxHabitStreak, 30],
  body_100: [c => c.stats.body, 100],
  mind_100: [c => c.stats.mind, 100],
  soul_100: [c => c.stats.soul, 100],
  rock_game_first: [c => c.rock?.gamesPlayed ?? 0, 1],
  rock_game_bullseye_10: [c => c.rock?.bullseyes ?? 0, 10],
  rock_game_combo_10: [c => c.rock?.longestCombo ?? 0, 10],
  rock_game_score_1000: [c => c.rock?.highScore ?? 0, 1000],
  lake_first: [c => waterCount(c.lakes ?? []), 1],
  lake_5: [c => waterCount(c.lakes ?? []), 5],
  lake_10: [c => waterCount(c.lakes ?? []), 10],
  orbit_10: [c => c.orbits ?? 0, 10],
  quiz_first: [c => c.quiz?.played ?? 0, 1],
  quiz_100: [c => c.quiz?.correct ?? 0, 100],
  quiz_daily_3: [c => c.quiz?.streak ?? 0, 3],
  quiz_played_10: [c => c.quiz?.played ?? 0, 10],
  quiz_played_50: [c => c.quiz?.played ?? 0, 50],
  quiz_500: [c => c.quiz?.correct ?? 0, 500],
  quiz_2000: [c => c.quiz?.correct ?? 0, 2000],
  quiz_streak_25: [c => c.quiz?.bestStreak ?? 0, 25],
  quiz_daily_7: [c => c.quiz?.streak ?? 0, 7],
  quiz_daily_30: [c => c.quiz?.streak ?? 0, 30],
  quiz_climb_6: [c => c.quiz?.climb ?? 0, 6],
  quiz_climb_10: [c => c.quiz?.climb ?? 0, 10],
  quiz_mystery_400: [c => c.quiz?.best.mystery ?? 0, 400],
  quiz_chain_100: [c => c.quiz?.best.chain ?? 0, 100],
  quiz_nameall_200: [c => c.quiz?.best.nameall ?? 0, 200],
  quiz_modes_6: [c => Object.keys(c.quiz?.best ?? {}).length, 6],
  quiz_modes_10: [c => Object.keys(c.quiz?.best ?? {}).length, 11],
  quiz_where_15000: [c => c.quiz?.best.where ?? 0, 15000],
  quiz_where_22000: [c => c.quiz?.best.where ?? 0, 22000],
  quiz_kinds_10: [c => Object.values(c.quiz?.mastery ?? {}).filter(m => m[0] >= 10).length, 10],
  quiz_streak_10: [c => c.quiz?.bestStreak ?? 0, 10],
  br_meadow: [c => c.breakrite?.cleared ?? 0, 10],
  br_campaign: [c => c.breakrite?.cleared ?? 0, BREAKRITE_LEVELS],
  br_precision: [c => c.breakrite?.precision ?? 0, 5],
  br_destroyer: [c => c.breakrite?.bricks ?? 0, 2000],
  br_modes: [c => c.breakrite?.won.length ?? 0, BREAKRITE_MODES.length],
  rhythm_course_6: [c => rhythmUnitsPassed(c.quiz), 6],
  rhythm_course_all: [c => rhythmUnitsPassed(c.quiz), RHYTHM_UNITS],
  rhythm_played_25: [c => c.rhythm?.played ?? 0, 25],
  rhythm_level_6: [c => c.rhythm?.bestLevel.rounds ?? 0, 6],
  rhythm_level_12: [c => c.rhythm?.bestLevel.rounds ?? 0, 12],
  rhythm_perfect_6: [c => c.rhythm?.maxPerfects ?? 0, 6],
  rhythm_survive_10: [c => c.rhythm?.bestPairs ?? 0, 10],
  quiz_unit_1: [c => unitsPassed(c.quiz), 1],
  quiz_unit_8: [c => unitsPassed(c.quiz), 8],
  quiz_unit_all: [c => unitsPassed(c.quiz), COURSE_UNITS],
  exercise_first: [c => c.counts?.workouts ?? 0, 1],
  exercise_10: [c => c.counts?.workouts ?? 0, 10],
  exercise_50: [c => c.counts?.workouts ?? 0, 50],
  pushups_20: [c => c.counts?.pu_best ?? 0, 20],
  pushups_50: [c => c.counts?.pu_best ?? 0, 50],
  pushups_500: [c => c.counts?.pu_reps ?? 0, 500],
  notes_first: [c => c.counts?.notes ?? 0, 1],
  notes_10: [c => c.counts?.notes ?? 0, 10],
  mindmap_first: [c => c.counts?.maps ?? 0, 1],
  mindmap_nodes_20: [c => c.counts?.map_nodes ?? 0, 20],
  mindmap_maps_5: [c => c.counts?.maps ?? 0, 5],
  sanctuary_first: [c => c.counts?.levels ?? 0, 1],
  sanctuary_5: [c => c.counts?.levels ?? 0, 5],
  pixelite_export: [c => c.counts?.px_export ?? 0, 1],
  pixelite_10: [c => c.counts?.px_export ?? 0, 10],
  bobr_feed_first: [c => c.bobr?.feedings ?? 0, 1],
  bobr_feed_10: [c => c.bobr?.feedings ?? 0, 10],
  bobr_feed_100: [c => c.bobr?.feedings ?? 0, 100],
  bobr_trade_5: [c => c.bobr?.trades ?? 0, 5],
  bobr_trade_25: [c => c.bobr?.trades ?? 0, 25],
  plan_done_1: [c => c.plannerDone ?? 0, 1],
  plan_done_10: [c => c.plannerDone ?? 0, 10],
  plan_done_50: [c => c.plannerDone ?? 0, 50],
  wn_level_6: [c => topWn(c.quiz), 6],
  wn_level_12: [c => topWn(c.quiz), 12],
  wn_games_11: [c => Object.keys(c.quiz?.wn ?? {}).length, 11],
  math_unit_1: [c => mathUnitsPassed(c.quiz), 1],
  math_unit_all: [c => mathUnitsPassed(c.quiz), MATH_UNIT_COUNT],
  rock_played_25: [c => c.rock?.gamesPlayed ?? 0, 25],
  rock_level_10: [c => c.rock?.bestLevel ?? 0, 10],
  rock_targets_500: [c => c.rock?.totalTargetsHit ?? 0, 500],
  paper_worlds_3: [c => playable(c.worlds ?? []).length, 3],
  paper_hoops_100: [c => hoopsFlown(c.worlds ?? []), 100],
  field_10: [c => fieldStats(c.field).species, 10],
  field_30: [c => fieldStats(c.field).species, 30],
  field_acts_25: [c => fieldStats(c.field).pairs, 25],
  field_tracks_5: [c => fieldStats(c.field).tracked, 5],
  field_dens_3: [c => fieldStats(c.field).dens, 3],
  fish_first: [c => fishCaught(c.fish), 1],
  fish_10: [c => fishCaught(c.fish), 10],
  fish_25: [c => fishCaught(c.fish), 25],
  fish_all: [c => fishCaught(c.fish), FISH.length],
  bird_first: [c => caughtCount(c.birds ?? {}), 1],
  bird_10: [c => caughtCount(c.birds ?? {}), 10],
  bird_30: [c => caughtCount(c.birds ?? {}), 30],
  bird_60: [c => caughtCount(c.birds ?? {}), 60],
  bird_all: [c => caughtCount(c.birds ?? {}), BIRDS.length],
  ...Object.fromEntries(GROUPS.map(g => [`bird_group_${g}`, [(c: AchievementContext) => byGroup(c.birds ?? {}).find(x => x.group === g)!.caught, BIRDS.filter(b => b.group === g).length]])),
};

/** Progress toward a count-based achievement, or null when it has no countable progress (speed, perfect-level and distance minigame ones). */
export function achievementProgress(condition: string, ctx: AchievementContext): { current: number; target: number } | null {
  const t = TARGETS[condition];
  if (!t) return null;
  return { current: Math.min(t[0](ctx), t[1]), target: t[1] };
}
