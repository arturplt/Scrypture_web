import { useEffect, useRef, useState, type RefObject } from 'react';
import { useT } from '../i18n/useT';
import { createActors, OUTFITS } from './arthurActors';
import type { ArthurLayer } from './arthurLayer';
import { savedOutfit, saveOutfit } from './outfit';
import { buzz } from '../audio/haptics';
import { uiPlay } from '../audio/uiSound';

/** A button on the pen that opens the wardrobe: every outfit, shown on Arthur. */
export function ArthurWardrobe({ arthur }: { arthur: RefObject<ArthurLayer | null> }) {
  const t = useT(), [open, setOpen] = useState(false), [worn, setWorn] = useState(savedOutfit), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const { drawArthur, wear } = createActors(3);
    box.current?.querySelectorAll('canvas').forEach((cv, i) => { wear(OUTFITS[i]); drawArthur(cv, 80, .55, -.35, 'Idle', 0, false, true, 1.05); });
    const away = (e: Event) => { if (!(e.target as Element).closest?.('.pen-wardrobe, .pen-wardrobe-mark')) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setOpen(false); } };
    addEventListener('pointerdown', away, true); addEventListener('keydown', esc, true);
    return () => { removeEventListener('pointerdown', away, true); removeEventListener('keydown', esc, true); };
  }, [open]);
  const pick = (name: string) => { saveOutfit(name); setWorn(name); arthur.current?.wear(name); uiPlay('bounce', .5); buzz('tap'); setOpen(false); };   // (shut, so he is seen in it)
  return (
    <>
      <button type="button" className="pen-full-mark pen-wardrobe-mark" aria-label={t('arthurWardrobe')} title={t('arthurWardrobe')} aria-expanded={open} onClick={e => { e.stopPropagation(); setOpen(v => !v); }}>
        <svg viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true"><path d="M3 1h2v1h2V1h2v1h2v2h1v2H9v5H3V6H0V4h1V2h2z" fill="currentColor" /></svg>
      </button>
      {open && (
        <div className="pen-moves pen-wardrobe" ref={box} role="menu" aria-label={t('arthurWardrobe')} onClick={e => e.stopPropagation()} onWheel={e => e.stopPropagation()}>
          {OUTFITS.map(name => (
            <button key={name} type="button" role="menuitemradio" aria-checked={name === worn} onClick={() => pick(name)}>
              <canvas width={80} height={80} aria-hidden="true" />
              <span>{t(`outfit.${name}` as Parameters<typeof t>[0])}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
