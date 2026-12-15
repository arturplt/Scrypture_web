import { useLayoutEffect, useState } from 'react';
import { useI18n } from '../i18n/useT';

/** The pen over the whole screen: four corner marks bobbing in the pen (no button look). It fills the browser window only: the browser's own full screen is not used. */
export function PenFull({ playing }: { /** a game is on: the pen goes full screen, and stays so after it */ playing: boolean }) {
  const { t } = useI18n();
  const [full, setFull] = useState(false);
  const on = full || playing;
  useLayoutEffect(() => { if (playing) setFull(true); }, [playing]);   // after a game the pen stays full screen, until the mark is tapped
  useLayoutEffect(() => {   // (before the game measures the pen: this sits before it in the card)
    if (!on) return;
    const root = document.documentElement;
    root.classList.add('pen-full');
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      root.classList.remove('pen-full');
    };
  }, [on]);
  return (
    <button type="button" className="pen-full-mark" aria-label={t('penFull')} title={t('penFull')} aria-pressed={full} onClick={() => setFull(v => !v)}>
      <svg viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true"><path d="M0 0h4v1H1v3H0zM8 0h4v4h-1V1H8zM0 8h1v3h3v1H0zM11 8h1v4H8v-1h3z" fill="currentColor" /></svg>
    </button>
  );
}
