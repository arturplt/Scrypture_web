import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/useT';
import { GROOVES, grooveById } from '../rhythm/patterns';
import { PixelButton } from '../ui/PixelButton';

export const useInfo = (): [boolean, () => void] => {
  const [info, setInfo] = useState(() => { try { return localStorage.getItem('rhythmInfo') === '1'; } catch { return false; } });
  return [info, () => setInfo(v => { try { localStorage.setItem('rhythmInfo', v ? '0' : '1'); } catch { /* private mode */ } return !v; })];
};
export function InfoButton({ info, toggle }: { info: boolean; toggle: () => void }) {
  const { t } = useI18n();
  return <PixelButton scale={1} size="compact" variant={info ? 'red' : 'green'} className="rh-info" aria-label={t('qzInfo')} aria-pressed={info} onClick={toggle}>i</PixelButton>;
}


/** A small - or + button: one step on press, and it keeps stepping while held. */
export function Stepper({ label, onStep }: { label: string; onStep: () => void }) {
  const timer = useRef(0), fast = useRef(0), step = useRef(onStep); step.current = onStep;
  const stop = () => { window.clearTimeout(timer.current); window.clearInterval(fast.current); };
  useEffect(() => stop, []);
  return (
    <PixelButton scale={1} size="compact" aria-label={label}
      onPointerDown={() => { stop(); step.current(); timer.current = window.setTimeout(() => { fast.current = window.setInterval(() => step.current(), 70); }, 400); }}
      onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); step.current(); } }}>{label}</PixelButton>
  );
}

/** A pixel-styled dropdown for the groove: the chosen one on a button, the 22 in a scrolling list under it. */
export function GroovePicker({ value, onChange, label }: { value: string; onChange: (id: string) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const cur = grooveById(value);
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' });
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div className="rh-pick" ref={box}>
      <button type="button" className="rh-pickbtn" aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => setOpen(o => !o)}>
        <span className="rh-pickname">{cur.name}</span><span className="rh-picksub">{cur.sig} · {cur.bpm[0]}-{cur.bpm[1]}</span><span aria-hidden>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="rh-picklist" role="listbox" aria-label={label}>
          {GROOVES.map(g => (
            <button key={g.id} type="button" role="option" aria-selected={g.id === value} className={`rh-opt ${g.id === value ? 'on' : ''}`} onClick={() => { onChange(g.id); setOpen(false); }}>
              <span className="rh-pickname">{g.name}</span><span className="rh-picksub">{g.sig} · {g.bpm[0]}-{g.bpm[1]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

