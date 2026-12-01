import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '../i18n/useT';
import '../ui/loadCard.css';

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
  // (a portal to <body>: inside the app an ancestor's transform or containment would make `fixed` mean "fixed to the menu", and the card sat at its top)
  return createPortal(
    <div className="qz-loading" role="status" aria-live="polite">
      <div className="lc">
        <div className="lc-title">{t('loading')}</div>
        <div className="lc-bar lc-sweep" aria-hidden="true"><i /></div>
        <div className="lc-tip" key={i}>{t(order[i])}</div>
      </div>
    </div>,
    document.body,
  );
}
