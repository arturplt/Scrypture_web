/**
 * Which kind of screen the floating game windows are on: `bottom` = a portrait phone (they become a sheet rising from the bottom), `side` = a phone on its side (a panel at the right
 * edge), `float` = anything bigger (draggable windows). The breakpoints are the ones world.css already uses (520px wide; landscape and no taller than 500px). `useCoarse` is a touch screen.
 */
import { useEffect, useState } from 'react';

export type PhoneLayout = 'bottom' | 'side' | 'float';
const PORTRAIT = '(max-width: 520px)', LANDSCAPE = '(orientation: landscape) and (max-height: 500px)', COARSE = '(pointer: coarse)';
const matches = (q: string) => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(q).matches;
/** The layout right now (for handlers that run outside React's render). */
export const phoneLayout = (): PhoneLayout => (matches(LANDSCAPE) ? 'side' : matches(PORTRAIT) ? 'bottom' : 'float');
export const isCoarse = (): boolean => matches(COARSE);

function useQueries<T>(queries: string[], read: () => T): T {
  const [v, setV] = useState(read);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const ms = queries.map(q => window.matchMedia(q)), on = () => setV(read());
    ms.forEach(m => m.addEventListener('change', on)); on();
    return () => ms.forEach(m => m.removeEventListener('change', on));
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}
export const usePhoneLayout = (): PhoneLayout => useQueries([PORTRAIT, LANDSCAPE], phoneLayout);
export const useCoarse = (): boolean => useQueries([COARSE], isCoarse);
