import { useState } from 'react';
import { store } from '../data/hooks';
import { newSeed, Play, type Start } from './BreakritePlay';

/** Where the pen picks up: the interrupted game if there is one, else the furthest open campaign level. The other modes and the editor stay on Breakrite's own page. */
function penStart(): Start {
  const { run, unlocked } = store.getState().breakrite;
  return run
    ? { mode: run.mode, level: run.level, seed: run.seed || newSeed(), resume: { score: run.score, lives: run.lives, lost: run.lost, hp: run.board } }
    : { mode: 'classic', level: unlocked, seed: newSeed() };
}

export function PenBreakrite({ hold, onExit }: { hold: boolean; onExit: () => void }) {
  const [game, setGame] = useState(() => ({ start: penStart(), id: 0 }));
  return <Play key={game.id} start={game.start} onStart={start => setGame(g => ({ start, id: g.id + 1 }))} onMenu={onExit} embedded={{ hold, onExit }} />;
}
