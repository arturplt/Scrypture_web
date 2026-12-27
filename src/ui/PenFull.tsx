import { useLayoutEffect, useState } from 'react';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { penView } from './penView';

/** The pen over the whole screen: four corner marks bobbing in the pen (no button look). It fills the browser window only: the browser's own full screen is not used. */
export function PenFull({ playing, startFull = false }: { startFull?: boolean; /** a game is on: the pen goes full screen, and stays so after it */ playing: boolean }) {
  const { t } = useI18n();
  const [full, setFull] = useState(startFull);
  const [zoom, setZoom] = useState(penView.zoom);
  const stepZoom = () => {   // (closer in steps, then back out to the widest the screen allows)
    const lo = 1 - Math.max(1, Math.round(devicePixelRatio || 1));
    penView.zoom = penView.zoom >= 2 ? lo : penView.zoom + 1;
    setZoom(penView.zoom);
  };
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
  return (<>
    {!playing && <>   {/* (the valley: its map, and building in it) */}
      <button type="button" className="pen-full-mark pen-valley-mark" aria-label={t('vmOpen')} title={t('vmOpen')} onClick={() => navigate('/apps/valley')}>
        <svg viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true"><path d="M0 2h4v1h4V2h4v9H8v-1H4v1H0zM1 3v7h3V4H1zm4 1v6h2V4zm3 0v6h3V3H8z" fill="currentColor" /></svg>
      </button>
      <button type="button" className="pen-full-mark pen-build-mark" aria-label={t('build')} title={t('build')} onClick={() => navigate('/build')}>
        <svg viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true"><path d="M1 1h7v1h1v2H8v1H6v6H4V5H2V4H1z" fill="currentColor" /></svg>
      </button>
    </>}
    <button type="button" className="pen-full-mark pen-zoom-mark" aria-label={t('penZoom')} title={t('penZoom')} data-zoom={zoom} onClick={stepZoom}>
      <svg viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true"><path d="M3 0h4v1h1v1h1v4H8v1H7v1H3V7H2V6H1V2h1V1h1zm0 1v1H2v4h1v1h4V6h1V2H7V1zm4 7h1v1h1v1h1v1h1v1h-2v-1H9v-1H8V9H7z" fill="currentColor" /><path d="M4 4h2v1H4z" fill="currentColor" /></svg>
    </button>
    <button type="button" className="pen-full-mark" aria-label={t('penFull')} title={t('penFull')} aria-pressed={full} onClick={() => setFull(v => !v)}>
      <svg viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true"><path d="M0 0h4v1H1v3H0zM8 0h4v4h-1V1H8zM0 8h1v3h3v1H0zM11 8h1v4H8v-1h3z" fill="currentColor" /></svg>
    </button>
  </>);
}
