import { useEffect, useRef } from 'react';

/** A number answer: the box, and a keypad for touch screens. Digits and Backspace from the keyboard work too; Enter submits a wrong-looking answer. */
export function NumberEntry({ value, state, live, onChange, onEnter, max = 7 }: { value: string; state: '' | 'ok' | 'no'; live: boolean; onChange: (v: string) => void; onEnter: (v: string) => void; max?: number }) {
  const press = (k: string) => {
    if (!live) return;
    if (k === 'b') onChange(value.slice(0, -1));
    else if (k === 'e') { if (value) onEnter(value); }
    else if (value.length < max) onChange((value === '0' ? '' : value) + k);
  };
  const ref = useRef(press); ref.current = press;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return;
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); ref.current(e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); ref.current('b'); }
      else if (e.key === 'Enter') { e.preventDefault(); ref.current('e'); }
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, []);
  return (
    <div className="wn-entry">
      <div className={`wn-ans ${state}`} role="status" aria-live="polite">{value ? Number(value).toLocaleString('en-GB') : ' '}</div>
      <div className="wn-kp" role="group" aria-label="Keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(n => <button type="button" key={n} onClick={() => press(n)}>{n}</button>)}
        <button type="button" className="x" aria-label="Delete" onClick={() => press('b')}>&lt;</button>
        <button type="button" onClick={() => press('0')}>0</button>
        <button type="button" className="e" aria-label="Enter" onClick={() => press('e')}>OK</button>
      </div>
    </div>
  );
}
