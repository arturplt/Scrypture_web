import { useEffect, useState } from 'react';
import { useT } from '../i18n/useT';
import { PixelFrame } from '../ui/PixelFrame';

/** What Mind Arcade is waiting for: its own code, then (for geography and words) the data packs. */
export type ArcadeStage = 'lib' | 'geo' | 'map' | 'words';
const STAGE_KEY = { lib: 'qzLoadLib', geo: 'qzLoadGeo', map: 'qzLoadMap', words: 'qzLoadWords' } as const;
const JOKES = ['qzLoadJoke1', 'qzLoadJoke2', 'qzLoadJoke3', 'qzLoadJoke4'] as const;

/** The loading card: the real step in the title, a rotating quip under it, and a pixel bar that sweeps (the packs have no length to measure). */
export function ArcadeLoading({ stage }: { stage: ArcadeStage }) {
  const t = useT();
  const [j, setJ] = useState(() => Math.floor(Math.random() * JOKES.length));
  useEffect(() => {
    const id = setInterval(() => setJ(x => (x + 1) % JOKES.length), 1800);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="qz-loading" role="status" aria-live="polite">
      <PixelFrame scale={1} className="qz-loading-card">
        <div className="qz-loading-title">{t(STAGE_KEY[stage])}</div>
        <div className="qz-loading-bar" aria-hidden="true"><i /></div>
        <div className="qz-loading-joke" key={j}>{t(JOKES[j])}</div>
      </PixelFrame>
    </div>
  );
}
