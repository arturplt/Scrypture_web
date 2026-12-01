import { useEffect, useMemo, useState } from 'react';
import { useT } from '../i18n/useT';
import { PixelFrame } from '../ui/PixelFrame';

/** Loading-screen tips: all of them, in a shuffled rotation (they are not tied to what is loading). */
const TIPS = ['qzLoadLib', 'qzLoadGeo', 'qzLoadMap', 'qzLoadWords', 'qzLoadJoke1', 'qzLoadJoke2', 'qzLoadJoke3', 'qzLoadJoke4'] as const;
const shuffled = () => { const a = [...TIPS]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** The loading card for Mind Arcade (its code, and the geography and word packs): "Loading...", a sweeping pixel bar, and a tip that changes every couple of seconds. */
export function ArcadeLoading() {
  const t = useT();
  const order = useMemo(shuffled, []);
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI(x => (x + 1) % order.length), 2200);
    return () => clearInterval(id);
  }, [order]);
  return (
    <div className="qz-loading" role="status" aria-live="polite">
      <PixelFrame scale={1} className="qz-loading-card">
        <div className="qz-loading-title">{t('loading')}</div>
        <div className="qz-loading-bar" aria-hidden="true"><i /></div>
        <div className="qz-loading-joke" key={i}>{t(order[i])}</div>
      </PixelFrame>
    </div>
  );
}
