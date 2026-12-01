import { useEffect, useState } from 'react';
import { useT } from '../i18n/useT';

/** Shown while a screen's code is fetched. Waits a moment first so a fast load never flashes it. */
export function LoadingScreen({ delay = 150 }: { delay?: number }) {
  const t = useT();
  const [show, setShow] = useState(delay <= 0);
  useEffect(() => {
    if (show) return;
    const id = setTimeout(() => setShow(true), delay);
    return () => clearTimeout(id);
  }, [show, delay]);
  if (!show) return null;
  return (
    <div className="loading-screen" role="status" aria-live="polite">
      <span className="loading-text">{t('loading')}</span>
      <span className="loading-dots" aria-hidden="true"><i /><i /><i /></span>
    </div>
  );
}
