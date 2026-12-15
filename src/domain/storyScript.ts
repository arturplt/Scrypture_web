// GENERATED once from docs/Between_the_Knocks.json (scripts in the plan); edit freely from here on.
import type { BobrStage } from './types';

export type Speaker = 'STARWATCHER' | BobrStage;
/** One bubble of a story scene: who says it, its i18n key, and whether it is said to the next keeper (Rowan) rather than to you. */
export interface StoryBubble { who: Speaker; key: string; toNext?: boolean }

/** The scenes of Between the Knocks, in order. theHandover is the onboarding, fiveKnocks the Starwatcher's count (one per knock). */
export const STORY: Record<'theHandover' | 'fiveKnocks' | 'firstWords' | 'echo' | 'oldPath' | 'heartbeat' | 'newStarwatcher', StoryBubble[]> = {
  theHandover: [
    { who: 'STARWATCHER', key: 'st.theHandover.0' },
    { who: 'STARWATCHER', key: 'st.theHandover.1' },
    { who: 'STARWATCHER', key: 'st.theHandover.2' },
    { who: 'STARWATCHER', key: 'st.theHandover.3' },
    { who: 'STARWATCHER', key: 'st.theHandover.4' },
  ],
  fiveKnocks: [
    { who: 'STARWATCHER', key: 'st.fiveKnocks.0' },
    { who: 'STARWATCHER', key: 'st.fiveKnocks.1' },
    { who: 'STARWATCHER', key: 'st.fiveKnocks.2' },
    { who: 'STARWATCHER', key: 'st.fiveKnocks.3' },
    { who: 'STARWATCHER', key: 'st.fiveKnocks.4' },
  ],
  firstWords: [
    { who: 'HATCHLING', key: 'st.firstWords.0' },
    { who: 'HATCHLING', key: 'st.firstWords.1' },
    { who: 'STARWATCHER', key: 'st.firstWords.2' },
    { who: 'HATCHLING', key: 'st.firstWords.3' },
  ],
  echo: [
    { who: 'YOUNG', key: 'st.echo.0' },
    { who: 'YOUNG', key: 'st.echo.1' },
    { who: 'YOUNG', key: 'st.echo.2' },
  ],
  oldPath: [
    { who: 'MATURE', key: 'st.oldPath.0' },
    { who: 'MATURE', key: 'st.oldPath.1' },
    { who: 'MATURE', key: 'st.oldPath.2' },
  ],
  heartbeat: [
    { who: 'ANCIENT', key: 'st.heartbeat.0' },
    { who: 'ANCIENT', key: 'st.heartbeat.1' },
    { who: 'ANCIENT', key: 'st.heartbeat.2' },
    { who: 'ANCIENT', key: 'st.heartbeat.3' },
    { who: 'ANCIENT', key: 'st.heartbeat.4' },
    { who: 'ANCIENT', key: 'st.heartbeat.5' },
  ],
  newStarwatcher: [
    { who: 'ANCIENT', key: 'st.sneeze.0' },
    { who: 'ANCIENT', key: 'st.sneeze.1' },
    { who: 'ANCIENT', key: 'st.newStarwatcher.0', toNext: true },
    { who: 'ANCIENT', key: 'st.newStarwatcher.1', toNext: true },
    { who: 'ANCIENT', key: 'st.newStarwatcher.2', toNext: true },
    { who: 'ANCIENT', key: 'st.newStarwatcher.3', toNext: true },
    { who: 'ANCIENT', key: 'st.newStarwatcher.4', toNext: true },
    { who: 'ANCIENT', key: 'st.newStarwatcher.5' },
  ],
};
export const STORY_KEYS = Object.values(STORY).flat().map(b => b.key);
