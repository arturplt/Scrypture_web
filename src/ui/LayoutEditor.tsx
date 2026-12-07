/**
 * The HUD layout editor: while it is open the controls stop doing what they do and can be dragged (they snap to 4 px and stay on the screen); a tap selects one, the bar at the bottom hides
 * or shows it, puts it back, switches the preset being edited and closes the editor. The edits are the active preset's, for the screen's orientation (domain/hudlayout.ts).
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { PRESET_IDS, clampOffset, hideItem, isHidden, isHoriz, turnItem, moveItem, offsetOf, orientOf, resetItem, resetPreset, setActive, type Ctx, type HudId, type LayoutPrefs, type PresetId } from '../domain/hudlayout';
import { PixelButton } from './PixelButton';
import type { Key } from '../i18n';

type T = (k: Key, p?: Record<string, string | number>) => string;
const snap = (v: number) => Math.round(v / 4) * 4;
export const PRESET_KEY: Record<PresetId, Key> = { classic: 'layClassic', acro: 'layAcro', hoops: 'layHoops', space: 'laySpace' };

export function LayoutEditor({ root, layout, setLayout, onClose, ctx, hideUi, onHideUi, t }: { ctx: Ctx; hideUi: boolean; onHideUi: () => void; root: RefObject<HTMLElement | null>; layout: LayoutPrefs; setLayout: (f: (l: LayoutPrefs) => LayoutPrefs) => void; onClose: () => void; t: T }) {
  const [sel, setSel] = useState<HudId | null>(null), [top, setTop] = useState(ctx === 'foot' || ctx === 'hide'), lay = useRef(layout); lay.current = layout;   /* (walking and the hidden view keep their controls at the bottom: the bar starts at the top) */
  useEffect(() => {
    const r = root.current; if (!r) return;
    r.classList.add('editlay');
    type Drag = { id: HudId; px: number; py: number; cur: [number, number]; rect: { x: number; y: number; w: number; h: number }; els: HTMLElement[]; off: [number, number]; moved: boolean };
    let drag: Drag | null = null;
    const inBar = (e: Event) => !!(e.target as HTMLElement | null)?.closest?.('.lay-bar');
    const down = (e: PointerEvent) => {
      if (inBar(e)) return;
      e.preventDefault(); e.stopPropagation();
      const tg = (e.target as HTMLElement).closest<HTMLElement>('[data-lay]'); if (!tg) { setSel(null); return; }
      const id = tg.dataset.lay as HudId; setSel(id);
      const vw = window.innerWidth, vh = window.innerHeight, o = orientOf(vw, vh, ctx), els = [...r.querySelectorAll<HTMLElement>(`[data-lay="${id}"]`)], cur = offsetOf(lay.current, id, o, vw, vh);
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; els.forEach(el => { const b = el.getBoundingClientRect(); x0 = Math.min(x0, b.left); y0 = Math.min(y0, b.top); x1 = Math.max(x1, b.right); y1 = Math.max(y1, b.bottom); });
      drag = { id, px: e.clientX, py: e.clientY, cur, rect: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, els, off: cur, moved: false };
      try { tg.setPointerCapture(e.pointerId); } catch { /* gone */ }
    };
    const move = (e: PointerEvent) => {
      if (!drag) return; const d = drag, dx = e.clientX - d.px, dy = e.clientY - d.py;
      if (!d.moved && Math.hypot(dx, dy) < 4) return; d.moved = true;
      d.off = clampOffset(d.rect, d.cur, [snap(d.cur[0] + dx), snap(d.cur[1] + dy)], window.innerWidth, window.innerHeight, 2);
      d.els.forEach(el => { el.style.translate = `${d.off[0]}px ${d.off[1]}px`; });
    };
    /** Buttons may not lie over one another: where the dragged one was dropped on another, it goes to the nearest place that is free (found on rings round the drop, 4 px apart). */
    const clear = (d: Drag): [number, number] => {
      const vw = window.innerWidth, vh = window.innerHeight, lay = r.querySelectorAll<HTMLElement>('[data-lay]');
      const others: DOMRect[] = []; lay.forEach(el => { if (el.dataset.lay === d.id || el.hasAttribute('data-lay-off') || !el.offsetWidth || d.els.some(m => m.contains(el) || el.contains(m))) return; others.push(el.getBoundingClientRect()); });
      const hit = (o: [number, number]) => { const x = d.rect.x + o[0] - d.cur[0] + 1, y = d.rect.y + o[1] - d.cur[1] + 1, w = d.rect.w - 2, h = d.rect.h - 2; return others.some(b => x < b.right - 1 && x + w > b.left + 1 && y < b.bottom - 1 && y + h > b.top + 1); };
      if (!hit(d.off)) return d.off;
      let best: [number, number] | null = null, bd = 1e9;
      for (let rad = 4; rad <= 320 && !best; rad += 4) for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2, c = clampOffset(d.rect, d.cur, [snap(d.off[0] + Math.cos(a) * rad), snap(d.off[1] + Math.sin(a) * rad)], vw, vh, 2);
        if (!hit(c)) { const dist = Math.hypot(c[0] - d.off[0], c[1] - d.off[1]); if (dist < bd) { bd = dist; best = c; } }
      }
      return best ?? d.cur;   // (nowhere free in reach: it stays where it was)
    };
    const up = () => { const d = drag; drag = null; if (d?.moved) { const vw = window.innerWidth, vh = window.innerHeight; d.off = clear(d); d.els.forEach(el => { el.style.translate = `${d.off[0]}px ${d.off[1]}px`; }); setLayout(l => moveItem(l, d.id, orientOf(vw, vh, ctx), d.off[0], d.off[1], vw, vh)); } };
    const block = (e: Event) => { if (!inBar(e)) { e.stopPropagation(); e.preventDefault(); } };
    r.addEventListener('pointerdown', down, true); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    (['click', 'dblclick', 'contextmenu'] as const).forEach(n => r.addEventListener(n, block, true));
    return () => {
      r.classList.remove('editlay'); r.querySelectorAll('.lay-sel').forEach(el => el.classList.remove('lay-sel'));
      r.removeEventListener('pointerdown', down, true); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      (['click', 'dblclick', 'contextmenu'] as const).forEach(n => r.removeEventListener(n, block, true));
    };
  }, [root, setLayout, ctx]);
  useEffect(() => {   // the bar steps out of the way: a control picked (or dropped) under it sends the bar to the other edge
    const r = root.current, bar = r?.querySelector('.lay-bar'); if (!r || !bar || !sel) return;
    const bb = bar.getBoundingClientRect(); let under = false;
    r.querySelectorAll<HTMLElement>(`[data-lay="${sel}"]`).forEach(el => { const b = el.getBoundingClientRect(); if (b.width && b.bottom > bb.top && b.top < bb.bottom && b.right > bb.left && b.left < bb.right) under = true; });
    if (under) setTop(v => !v);
  }, [sel, root, layout]);
  useEffect(() => { const r = root.current; if (!r) return; r.querySelectorAll('.lay-sel').forEach(el => el.classList.remove('lay-sel')); if (sel) r.querySelectorAll(`[data-lay="${sel}"]`).forEach(el => el.classList.add('lay-sel')); }, [sel, root, layout]);

  const o = orientOf(window.innerWidth, window.innerHeight, ctx), hidden = sel ? isHidden(layout, sel, o) : false;
  return (
    <div className={`lay-bar ${top ? 'top' : ''}`} role="toolbar" aria-label={t('layEdit')}>
      <div className="lay-row">{PRESET_IDS.map(id => <PixelButton key={id} size="compact" scale={1} variant={layout.active === id ? 'green' : 'red'} aria-pressed={layout.active === id} onClick={() => { setSel(null); setLayout(l => setActive(l, id)); }}>{t(PRESET_KEY[id])}</PixelButton>)}</div>
      <div className="lay-info"><b>{t(`layCtx_${ctx}` as Key)}</b> · {sel ? `${t(`lay_${sel}` as Key)}${hidden ? ` (${t('layHidden')})` : ''}` : t('layHint')}</div>
      <div className="lay-row">
        <PixelButton size="compact" scale={1} disabled={!sel} onClick={() => sel && setLayout(l => hideItem(l, sel, o, !hidden))}>{hidden ? t('layShow') : t('layHide')}</PixelButton>
        {sel === 'altbar' && <PixelButton size="compact" scale={1} variant={isHoriz(layout, 'altbar', o) ? 'green' : 'red'} onClick={() => setLayout(l => turnItem(l, 'altbar', o, !isHoriz(l, 'altbar', o)))}>{t('layTurn')}</PixelButton>}
        <PixelButton size="compact" scale={1} disabled={!sel} onClick={() => sel && setLayout(l => resetItem(l, sel, o))}>{t('layResetItem')}</PixelButton>
        <PixelButton size="compact" scale={1} onClick={() => { setSel(null); setLayout(l => resetPreset(l, o)); }}>{t('layResetPreset')}</PixelButton>
        <PixelButton size="compact" scale={1} variant={hideUi ? 'green' : 'red'} aria-pressed={hideUi} onClick={() => { setSel(null); onHideUi(); }}>{t('layHideUi')}</PixelButton>
        <PixelButton size="compact" scale={1} onClick={() => setTop(v => !v)}>{top ? t('layBarBottom') : t('layBarTop')}</PixelButton>
        <PixelButton size="compact" scale={1} variant="green" onClick={onClose}>{t('layDone')}</PixelButton>
      </div>
    </div>
  );
}
