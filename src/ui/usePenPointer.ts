import { useEffect, useRef, type RefObject } from 'react';

interface Handlers { down: (e: PointerEvent) => void; move?: (e: PointerEvent) => void; up?: (e: PointerEvent) => void; cancel?: (e: PointerEvent) => void }

/** The whole pen takes the game's taps and drags, not only its field; buttons, settings and dialogs keep their own. `inside`: any element of the game. */
export function usePenPointer(inside: RefObject<HTMLElement>, on: boolean, h: Handlers) {
  const handlers = useRef(h); handlers.current = h;
  useEffect(() => {
    const layer = on ? inside.current?.closest<HTMLElement>('.pen-game') : null;
    if (!layer) return;
    const mine = (e: Event) => !(e.target as Element).closest('button, input, [role="dialog"], .modal, .pen-rhythm-setup');
    const down = (e: PointerEvent) => { if (!mine(e) || e.button > 0) return; e.preventDefault(); layer.setPointerCapture?.(e.pointerId); handlers.current.down(e); };
    const move = (e: PointerEvent) => handlers.current.move?.(e);
    const up = (e: PointerEvent) => handlers.current.up?.(e);
    const cancel = (e: PointerEvent) => handlers.current.cancel?.(e);
    layer.style.touchAction = 'none';
    layer.addEventListener('pointerdown', down); layer.addEventListener('pointermove', move); layer.addEventListener('pointerup', up); layer.addEventListener('pointercancel', cancel);
    return () => { layer.style.touchAction = ''; layer.removeEventListener('pointerdown', down); layer.removeEventListener('pointermove', move); layer.removeEventListener('pointerup', up); layer.removeEventListener('pointercancel', cancel); };
  }, [inside, on]);
}
