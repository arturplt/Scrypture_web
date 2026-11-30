import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/useT';
import { flagOf } from '../quiz/geo';
import type { Answer } from '../quiz/types';
import { PixelButton } from '../ui/PixelButton';

/** A flag: a small picture (decorative: the question text says what to do). */
export function Flag({ id, label }: { id: string; label?: string }) {
  const f = flagOf(id);
  if (!f) return null;
  const box = { width: 'calc(120 * var(--u))', aspectRatio: '4 / 3', display: 'block', border: 'calc(2 * var(--u)) solid #0008' } as const;
  return f.startsWith('data:') ? <img src={f} alt={label ?? ''} style={{ ...box, objectFit: 'cover' }} /> : <span role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} style={box} dangerouslySetInnerHTML={{ __html: f.replace('<svg', '<svg style="width:100%;height:100%;display:block"') }} />;   // (the SVG strings come from our own pack, sanitised when it is built)
}

type Tap = Extract<Answer, { kind: 'multi' | 'order' | 'match' }>;
const LETTERS = 'abcdefgh';

/**
 * The three ways to answer by tapping: tick all that fit, tap in order, pair left with right. No dragging anywhere; every control is a
 * button, and numbers (and letters, for the right side of a match) work from the keyboard. It reports the answer as text ("0,2,3").
 */
export function TapInput({ a, disabled, onSubmit }: { a: Tap; disabled: boolean; onSubmit: (input: string) => void }) {
  const { t } = useI18n();
  const [picked, setPicked] = useState<number[]>([]);          // multi: ticked; order: the order tapped
  const [pair, setPair] = useState<(number | undefined)[]>([]); // match: right index for each left
  const [side, setSide] = useState<number | null>(null);       // match: the left item waiting for a partner
  const n = a.kind === 'multi' ? a.options.length : a.kind === 'order' ? a.items.length : a.left.length;

  const ready = a.kind === 'multi' ? picked.length > 0 : a.kind === 'order' ? picked.length === n : Array.from({ length: n }, (_, i) => pair[i]).every(x => x !== undefined);
  const send = () => { if (disabled || !ready) return; onSubmit(a.kind === 'match' ? Array.from({ length: n }, (_, i) => pair[i]).join(',') : a.kind === 'multi' ? [...picked].sort((x, y) => x - y).join(',') : picked.join(',')); };

  const tapItem = (i: number) => {
    if (disabled) return;
    if (a.kind === 'multi') setPicked(p => (p.includes(i) ? p.filter(x => x !== i) : [...p, i]));
    else if (a.kind === 'order') setPicked(p => (p.includes(i) ? (p[p.length - 1] === i ? p.slice(0, -1) : p) : [...p, i]));
    else if (pair[i] !== undefined) { setPair(p => p.map((x, k) => (k === i ? undefined : x))); setSide(i); }   // tapping a paired item frees it
    else setSide(i);
  };
  const tapRight = (j: number) => {
    if (disabled || a.kind !== 'match' || side === null) return;
    setPair(p => { const q = Array.from({ length: n }, (_, k) => p[k]).map(x => (x === j ? undefined : x)); q[side] = j; return q; });
    setSide(null);
  };
  const undo = () => { if (a.kind === 'order') setPicked(p => p.slice(0, -1)); else if (a.kind === 'match') { setPair([]); setSide(null); } else setPicked([]); };

  // keys: 1-9 pick an item (the left items of a match), a-h the right items of a match, Backspace undoes, Enter checks
  const press = useRef((e: KeyboardEvent) => { void e; });
  press.current = (e: KeyboardEvent) => {
    if (disabled || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return;
    if (/^[1-9]$/.test(e.key) && +e.key <= n) tapItem(+e.key - 1);
    else if (a.kind === 'match' && /^[a-h]$/i.test(e.key) && LETTERS.indexOf(e.key.toLowerCase()) < n) tapRight(LETTERS.indexOf(e.key.toLowerCase()));
    else if (e.key === 'Backspace') undo();
    else if (e.key === 'Enter' && ready) { e.preventDefault(); send(); }
    else return;
  };
  useEffect(() => { const h = (e: KeyboardEvent) => press.current(e); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);

  const hint = a.kind === 'multi' ? 'qzHintMulti' : a.kind === 'order' ? 'qzHintOrder' : 'qzHintMatch';
  return (
    <div className="qz-tap">
      <p className="small qz-bobr">{t(hint)}</p>
      {a.kind === 'multi' && (
        <div className="qz-choices" role="group">
          {a.options.map((o, i) => <PixelButton key={o} scale={1} aria-pressed={picked.includes(i)} className={picked.includes(i) ? 'qz-on' : ''} disabled={disabled} onClick={() => tapItem(i)}>{`${picked.includes(i) ? '[x]' : '[ ]'} ${i + 1}. ${o}`}</PixelButton>)}
        </div>
      )}
      {a.kind === 'order' && (
        <div className="qz-choices" role="group">
          {a.items.map((o, i) => <PixelButton key={o} scale={1} aria-pressed={picked.includes(i)} className={picked.includes(i) ? 'qz-on' : ''} disabled={disabled} onClick={() => tapItem(i)}>{`${picked.includes(i) ? `(${picked.indexOf(i) + 1})` : `${i + 1}.`} ${o}`}</PixelButton>)}
        </div>
      )}
      {a.kind === 'match' && (
        <div className="qz-match">
          <div className="qz-choices" role="group">
            {a.left.map((o, i) => (
              <PixelButton key={o} scale={1} aria-pressed={side === i} className={side === i ? 'qz-on' : pair[i] !== undefined ? 'qz-paired' : ''} disabled={disabled} onClick={() => tapItem(i)}>
                {a.leftFlags ? <span className="qz-flagbtn"><span>{i + 1}.</span><Flag id={a.leftFlags[i]} /></span> : `${i + 1}. ${o}`}{pair[i] !== undefined ? ` > ${LETTERS[pair[i]!].toUpperCase()}` : ''}
              </PixelButton>
            ))}
          </div>
          <div className="qz-choices" role="group">
            {a.right.map((o, j) => {
              const owner = pair.findIndex(x => x === j);
              return (
                <PixelButton key={o} scale={1} className={owner >= 0 ? 'qz-paired' : ''} disabled={disabled || side === null} onClick={() => tapRight(j)} aria-label={a.rightFlags ? `${LETTERS[j].toUpperCase()}${owner >= 0 ? `, ${owner + 1}` : ''}` : undefined}>
                  {a.rightFlags ? <span className="qz-flagbtn"><span>{LETTERS[j].toUpperCase()}.</span><Flag id={a.rightFlags[j]} /></span> : `${LETTERS[j].toUpperCase()}. ${o}`}{owner >= 0 ? ` < ${owner + 1}` : ''}
                </PixelButton>
              );
            })}
          </div>
        </div>
      )}
      <div className="row">
        <PixelButton scale={1} disabled={disabled || !ready} onClick={send}>{t('qzCheck')}</PixelButton>
        <PixelButton scale={1} variant="red" disabled={disabled || (picked.length === 0 && pair.every(x => x === undefined) && side === null)} onClick={() => { setPicked([]); setPair([]); setSide(null); }}>{t('qzReset')}</PixelButton>
      </div>
    </div>
  );
}
