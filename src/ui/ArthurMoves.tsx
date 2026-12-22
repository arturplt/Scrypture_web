import { useEffect, useRef, useState, type RefObject } from 'react';
import { together, type ArthurAct, type Move, type TorchAct } from '../domain/arthur';
import { useT } from '../i18n/useT';
import { createActors } from './arthurActors';
import type { ArthurLayer } from './arthurLayer';
import { savedOutfit } from './outfit';

/** each movement, and the pose and moment that best shows it */
const MOVES: [Move, ArthurAct | TorchAct, number][] = [
  ['Torch', 'Hold torch', 0], ['Torch sweep', 'Torch sweep', .25], ['Torch inspect', 'Torch inspect', .5],
  ['Point', 'Point', .5], ['Beckon', 'Beckon', .4], ['Shield eyes', 'Shield eyes', .5], ['Shiver', 'Shiver', .3],
  ['Chop', 'Chop', .3], ['Mine', 'Mine', .3], ['Dig', 'Dig', .45], ['Plant', 'Plant', .5], ['Water', 'Water', .5], ['Fish', 'Fish', .6], ['Eat', 'Eat', .5], ['Drink', 'Drink', .5],
  ['Wave', 'Wave', .45], ['Bow', 'Bow', .5], ['Celebrate', 'Celebrate', .4], ['Pet Bóbr', 'Pet Bóbr', .5], ['Hug Bóbr', 'Hug Bóbr', .5],
  ['Crouch', 'Crouch', 0], ['Roll', 'Roll', .4], ['Push', 'Push', .2], ['Pull', 'Pull', .2], ['Drag', 'Drag', .2],
  ['Rest', 'Sit', 0], ['Nap', 'Sleep', 0], ['Stretch', 'Stretch', .5], ['Yawn', 'Yawn', .5], ['Think', 'Think', .5],
  ['Surprised', 'Surprised', .4], ['Sad', 'Sad', .5], ['Examine', 'Examine', .5], ['Look around', 'Look around', .3], ['Look up', 'Look up', .5],
  ['Look down', 'Look down', .5], ['Foot tap', 'Foot tap', .3], ['Blink', 'Blink', .5],
  ['Pick low', 'Pick low', .5], ['Pick middle', 'Pick middle', .5], ['Pick high', 'Pick high', .5], ['Open door', 'Open door', .5],
  ['Climb', 'Climb', .3], ['Hang', 'Hang', .3], ['Vault', 'Vault', .5], ['Fall', 'Fall', .5], ['Ladder up', 'Ladder up', .3], ['Ladder down', 'Ladder down', .7],
];
const NEEDS_CRATE: Move[] = ['Push', 'Pull', 'Drag'];

/** A button on the pen that opens everything Arthur can do, each shown by Arthur doing it. */
export function ArthurMoves({ arthur }: { arthur: RefObject<ArthurLayer | null> }) {
  const t = useT(), [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  const state = open ? arthur.current?.state : undefined;
  useEffect(() => {
    if (!open) return;
    const { drawArthur, wear } = createActors(3);
    wear(savedOutfit());
    box.current?.querySelectorAll('canvas').forEach((cv, i) => {
      const [, act, at] = MOVES[i];
      drawArthur(cv, 80, together(act) ? .55 : .85, -.35, act, at, false, true, together(act) ? .9 : 1.05);
    });
    const away = (e: Event) => { if (!(e.target as Element).closest?.('.pen-moves, .pen-moves-mark')) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setOpen(false); } };
    addEventListener('pointerdown', away, true); addEventListener('keydown', esc, true);
    return () => { removeEventListener('pointerdown', away, true); removeEventListener('keydown', esc, true); };
  }, [open]);
  const name = (m: Move) => m === 'Crouch' && state?.low ? t('arthurRise') : m === 'Torch' && state?.torch ? t('arthurTorchAway') : t(`arthur.${m}`);
  return (
    <>
      <button type="button" className="pen-full-mark pen-moves-mark" aria-label={t('arthurMoves')} title={t('arthurMoves')} aria-expanded={open} onClick={e => { e.stopPropagation(); setOpen(v => !v); }}>
        <svg viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true"><path d="M5 0h2v2h-2zM1 1h1v2h-1zM10 1h1v2h-1zM2 3h8v1h-8zM4 4h4v3h-4zM3 7h2v3h-2zM7 7h2v3h-2zM2 10h2v2h-2zM8 10h2v2h-2z" fill="currentColor" /></svg>
      </button>
      {open && (
        <div className="pen-moves" ref={box} role="menu" aria-label={t('arthurMoves')} onClick={e => e.stopPropagation()} onWheel={e => e.stopPropagation()}>
          {MOVES.map(([move]) => (
            <button key={move} type="button" role="menuitem" disabled={!state || state.holding || (NEEDS_CRATE.includes(move) && !state.crate)} onClick={() => { arthur.current?.perform(move); setOpen(false); }}>
              <canvas width={80} height={80} aria-hidden="true" />
              <span>{name(move)}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
