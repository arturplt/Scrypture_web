import { lazy, Suspense } from 'react';
import { BOBR_SCALE, FIELD_H, FIELD_W, THROWER, type GameMode } from '../domain';
import type { PlayMode } from '../screens/useRhythmPlay';
import { PenHost, type Spot } from './PenHost';

/** The games are fetched when first started from the pen, not with Home (Home prefetches them once idle). */
const RockGame = lazy(() => import('../screens/RockGame').then(m => ({ default: m.RockGame })));
const PenRhythm = lazy(() => import('../screens/PenRhythm').then(m => ({ default: m.PenRhythm })));
const PenQuiz = lazy(() => import('../screens/PenQuiz').then(m => ({ default: m.PenQuiz })));
const PenWords = lazy(() => import('../screens/PenWords').then(m => ({ default: m.PenWords })));
const PenBreakrite = lazy(() => import('../screens/PenBreakrite').then(m => ({ default: m.PenBreakrite })));

const PenMaluch = lazy(() => import('../screens/PenMaluch').then(m => ({ default: m.PenMaluch })));

export type PenPlay = { kind: 'rock'; mode: GameMode } | { kind: 'rhythm'; mode: PlayMode } | { kind: 'quiz' } | { kind: 'wn' } | { kind: 'chat' } | { kind: 'pushups' } | { kind: 'breakrite' } | { kind: 'maluch' };

const Chat = lazy(() => import('../screens/Chat').then(m => ({ default: m.Chat })));

const Pushups = lazy(() => import('../screens/Pushups').then(m => ({ default: m.Pushups })));

const rockSpot: Spot = (g, nh) => { const k = Math.min(g.width / FIELD_W, g.height / FIELD_H); return { x: THROWER.x * k, y: g.height - (FIELD_H - THROWER.y - (nh * BOBR_SCALE) / 2) * k, s: k * BOBR_SCALE }; };
/** Rhythm: low on the left of the field (see rhythmDraw). */
const rhythmSpot: Spot = g => { const k = g.width / FIELD_W; return { x: 170 * k, y: 1170 * k, s: k }; };
/** Mind games: in the bottom corner under the signboard (see PenBoard). */
const boardSpot: Spot = g => ({ x: g.width * 0.14, y: g.height - 4, s: (g.width / FIELD_W) * 0.8 });

export function PenGame({ card, play, onClose }: { card: HTMLElement; play: PenPlay; onClose: () => void }) {
  const fill = play.kind !== 'rhythm';   // (rhythm keeps the field's shape; the others use the whole pen)
  return (
    <PenHost card={card} spot={play.kind === 'rock' ? rockSpot : play.kind === 'rhythm' ? rhythmSpot : boardSpot} fill={fill} onClose={onClose}>
      {({ hold, exit }) => (
        <Suspense fallback={null}>
          {play.kind === 'rock' && <RockGame mode={play.mode} embedded={{ hold, onExit: exit }} />}
          {play.kind === 'rhythm' && <PenRhythm mode={play.mode} hold={hold} onExit={exit} />}
          {play.kind === 'quiz' && <PenQuiz hold={hold} onExit={exit} />}
          {play.kind === 'breakrite' && <PenBreakrite hold={hold} onExit={exit} />}
          {play.kind === 'maluch' && <PenMaluch hold={hold} onExit={exit} />}
          {play.kind === 'wn' && <PenWords hold={hold} onExit={exit} />}
          {play.kind === 'chat' && <Chat pen={{ hold, onExit: exit }} />}
          {play.kind === 'pushups' && <Pushups pen={{ hold, onExit: exit }} />}
        </Suspense>
      )}
    </PenHost>
  );
}
