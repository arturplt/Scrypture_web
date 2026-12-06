/**
 * Lets a floating window (the manoeuvre planner, the sky overview) be moved: drag its title bar. The window keeps its CSS place and is shifted by an offset (a transform), which is
 * clamped so the title bar stays inside the screen, and remembered per window in localStorage (a private window or a blocked store just forgets it).
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { usePhoneLayout, type PhoneLayout } from './usePhone';

type Off = { x: number; y: number };
const read = (key: string): Off => { try { const v = JSON.parse(localStorage.getItem(`scrypture:win:${key}`) ?? 'null'); if (v && Number.isFinite(v.x) && Number.isFinite(v.y)) return v; } catch { /* no storage */ } return { x: 0, y: 0 }; };

export function useDragWindow(key: string) {
  const [off, setOff] = useState<Off>(() => read(key)), ref = useRef<HTMLElement | null>(null), drag = useRef<{ px: number; py: number; ox: number; oy: number; minX: number; maxX: number; minY: number; maxY: number } | null>(null);
  useEffect(() => { try { localStorage.setItem(`scrypture:win:${key}`, JSON.stringify(off)); } catch { /* no storage */ } }, [key, off]);
  const down = useCallback((e: RPointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;   // (the close button is still a button)
    const el = ref.current, par = el?.offsetParent as HTMLElement | null; if (!el || !par) return;
    const r = el.getBoundingClientRect(), p = par.getBoundingClientRect(), bx = r.left - off.x, by = r.top - off.y;   // (where the window would be with no offset)
    drag.current = { px: e.clientX, py: e.clientY, ox: off.x, oy: off.y, minX: p.left - bx, maxX: p.right - bx - 60, minY: p.top - by, maxY: p.bottom - by - 24 };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ }
  }, [off]);
  const move = useCallback((e: RPointerEvent<HTMLElement>) => {
    const d = drag.current; if (!d) return;
    setOff({ x: Math.max(d.minX, Math.min(d.maxX, d.ox + e.clientX - d.px)), y: Math.max(d.minY, Math.min(d.maxY, d.oy + e.clientY - d.py)) });
  }, []);
  const up = useCallback(() => { drag.current = null; }, []);
  const style: CSSProperties = off.x || off.y ? { transform: `translate(${Math.round(off.x)}px, ${Math.round(off.y)}px)` } : {};
  return { ref, style, head: { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up, className: 'eco-head eco-drag', title: '' }, reset: () => setOff({ x: 0, y: 0 }) };
}

/**
 * The window a floating panel lives in, whatever the screen: a draggable window on a big screen (`useDragWindow`), a bottom sheet on a portrait phone (the handle at its top drags
 * its height) and a panel at the right edge on a phone on its side. `className` goes on the frame, `style` on the frame, `head` on the title bar and `handle` on the sheet's grip (null when
 * there is none).
 */
export function useFloatingWindow(key: string) {
  const layout: PhoneLayout = usePhoneLayout(), drag = useDragWindow(key);
  const [h, setH] = useState<number>(() => { try { const v = Number(localStorage.getItem('scrypture:win:sheet')); if (v >= 30 && v <= 88) return v; } catch { /* no storage */ } return 58; });
  useEffect(() => { try { localStorage.setItem('scrypture:win:sheet', String(Math.round(h))); } catch { /* no storage */ } }, [h]);
  const grip = useRef<{ y: number; h: number; box: number } | null>(null);
  const handle = {
    onPointerDown: (e: RPointerEvent<HTMLElement>) => { const par = (drag.ref.current?.offsetParent as HTMLElement | null) ?? null; grip.current = { y: e.clientY, h, box: par?.getBoundingClientRect().height || window.innerHeight }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* gone */ } },
    onPointerMove: (e: RPointerEvent<HTMLElement>) => { const g = grip.current; if (g) setH(Math.max(30, Math.min(88, g.h + ((g.y - e.clientY) / g.box) * 100))); },
    onPointerUp: () => { grip.current = null; }, onPointerCancel: () => { grip.current = null; },
  };
  if (layout === 'float') return { ...drag, layout, className: '', handle: null as null | typeof handle };
  return { ref: drag.ref, layout, className: `np-sheet np-sheet-${layout}`, style: (layout === 'bottom' ? { '--sheet-h': `${h}%` } : {}) as CSSProperties, head: { className: 'eco-head', title: '' }, handle: layout === 'bottom' ? handle : null, reset: () => undefined };
}
