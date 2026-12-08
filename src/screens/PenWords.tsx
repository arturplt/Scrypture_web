import { useEffect, useState } from 'react';
import { useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { wnSfx } from '../audio/wnSounds';
import { NUMBER_GAMES, WORD_GAMES, type GameId } from '../quiz/wn/core';
import type { Kit } from '../quiz/wn/words';
import { PixelButton } from '../ui/PixelButton';
import { PenBoard } from '../ui/PenBoard';
import { loadKit, NAME, readLast, Session } from './wn/WordNumber';
import './mindarcade.css';

/** Word & Number on Bóbr's signboard. A game starts at the level it was last left on. */
export function PenWords({ hold, onExit }: { hold: boolean; onExit: () => void }) {
  const { t } = useI18n();
  const wn = useAppState(s => s.quiz.wn);
  const [game, setGame] = useState<{ id: GameId; level: number } | null>(null), [kit, setKit] = useState<Kit | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => { loadKit().then(setKit).catch(() => setFailed(true)); }, []);
  if (game) return <Session game={game.id} kit={kit} startLevel={game.level} onExit={() => setGame(null)} frame={(body, ok) => <PenBoard backed hold={hold} ok={ok}>{body}</PenBoard>} />;
  const pick = (g: GameId) => (
    <PixelButton key={g} scale={1} disabled={WORD_GAMES.includes(g) && !kit} onClick={() => { const top = wn[g] ?? 1; wnSfx.start(); setGame({ id: g, level: Math.min(top, readLast(g) ?? top) }); }}>{t(NAME[g][0])}</PixelButton>
  );
  return (
    <PenBoard backed hold={hold} ok={null}>
      <div className="row between"><span className="qz-hud">{t('wnMenu')}</span><PixelButton scale={1} size="compact" variant="red" aria-label={t('back')} onClick={onExit}>X</PixelButton></div>
      {failed && <p className="small qz-fb no" role="alert">{t('qzLoadFail')}</p>}
      <div className="pen-pick">{WORD_GAMES.map(pick)}{NUMBER_GAMES.map(pick)}</div>
    </PenBoard>
  );
}
