/**
 * The photo camera's screens. `frame`: the viewfinder, a 2:3 frame (the part of the view the photo will keep) with composition lines (thirds, diagonals, centre cross), a snap button and
 * a cancel button; the game goes on behind it. `developing`: the little picture fades in from white through blur like a print in the tray, with an animated label. `show`: the picture alone,
 * as big as the screen allows, sharp-edged pixels, no buttons and no text (a tap or Esc closes it), so a screenshot of it is just the photo. The capture itself is in WorldMap (it draws every
 * canvas of the view into a 64 px-short-side picture); `photoRect` is the crop it uses.
 */
import { useEffect, useRef, useState } from 'react';
import { PixelButton } from './PixelButton';
import type { Key } from '../i18n';

type T = (k: Key, p?: Record<string, string | number>) => string;
export const PHOTO_SHORT = 64;   // px: the short side of a saved photo; the long side is 1.5 times it
/** The 2:3 (or 3:2 on a wide screen) frame, the biggest one that fits the viewport, centred: x, y, w, h in CSS px. */
export function photoRect(vw: number, vh: number): { x: number; y: number; w: number; h: number } {
  const portrait = vw < vh, w = portrait ? Math.min(vw, (vh * 2) / 3) : Math.min(vw, (vh * 3) / 2), h = portrait ? (w * 3) / 2 : (w * 2) / 3;
  return { x: (vw - w) / 2, y: (vh - h) / 2, w, h };
}
export const photoSize = (vw: number, vh: number): [number, number] => (vw < vh ? [PHOTO_SHORT, PHOTO_SHORT * 1.5] : [PHOTO_SHORT * 1.5, PHOTO_SHORT]);

/** `url`: the small kept picture (64 px short side); `big`: the picture at the screen's full resolution, for the preview. */
/** Where the sun and the moon are in the viewfinder: screen place when in view, else which way to turn (`az`: radians to the left of the view's direction, `el`: radians above it), and the height of each over the horizon in degrees. */
export interface PhotoMark { x: number; y: number; on: boolean; az: number; el: number; alt: number }
export interface PhotoMarks { sun: PhotoMark | null; moon: PhotoMark | null; hour: number; note: string }
export type PhotoState = null | { phase: 'frame' | 'prep' } | { phase: 'developing' | 'show'; url: string; big?: string };

export function PhotoCam({ state, onSnap, onCancel, onShow, onClose, progress, onAim, marks, onTime, canTime, t }: { state: PhotoState; onSnap: () => void; onCancel: () => void; onShow: () => void; onClose: () => void; progress: () => number; onAim: (dx: number, dy: number) => void; marks: () => PhotoMarks; onTime: (k: 'sunrise' | 'noon' | 'sunset' | 'night' | 'eclipse') => void; canTime: boolean; t: T }) {
  const [mk, setMk] = useState<PhotoMarks | null>(null), drag = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => { if (state?.phase !== 'frame') return; const id = setInterval(() => setMk({ ...marks() }), 120); return () => clearInterval(id); }, [state?.phase, marks]);
  const [pct, setPct] = useState(0);
  useEffect(() => { if (state?.phase !== 'prep') return; const id = setInterval(() => setPct(Math.round(progress() * 100)), 200); return () => clearInterval(id); }, [state?.phase, progress]);
  // the frame is laid out in the box it is drawn in (the game's own root), the same box the capture crops: not the window's size, which differs under a phone's bars
  const box = useRef<HTMLDivElement>(null), [vp, setVp] = useState<[number, number]>([window.innerWidth, window.innerHeight]);
  useEffect(() => {
    const el = box.current?.parentElement; if (!el) return; const on = () => { const r = el.getBoundingClientRect(); setVp(v => (v[0] === r.width && v[1] === r.height ? v : [r.width, r.height])); };
    on(); const ro = new ResizeObserver(on); ro.observe(el); window.addEventListener('resize', on); return () => { ro.disconnect(); window.removeEventListener('resize', on); };
  }, [state?.phase]);
  const phase = state?.phase, url = state && 'url' in state ? state.url : '', big = state && 'big' in state ? state.big : undefined;
  useEffect(() => { if (phase !== 'developing') return; const id = setTimeout(onShow, 3200); return () => clearTimeout(id); }, [phase, onShow]);
  useEffect(() => {
    if (!phase) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); if (phase === 'frame') onCancel(); else onClose(); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [phase, onCancel, onClose]);
  if (!state) return null;
  const r = photoRect(vp[0], vp[1]);
  const clock = (h: number) => `${String(Math.floor(((h % 24) + 24) % 24)).padStart(2, '0')}:${String(Math.floor((((h % 24) + 24) % 24) % 1 * 60)).padStart(2, '0')}`;
  const dot = (m: PhotoMark | null, label: string, cls: string) => {
    if (!m) return null; const R = Math.min(vp[0], vp[1]) / 2 - 34, txt = `${label} ${m.alt >= 0 ? '+' : ''}${m.alt}°`;
    if (m.on) return <div key={cls} className={`photo-mk ${cls}`} style={{ left: m.x, top: m.y }}><i /><span>{txt}</span></div>;
    const dx = -m.az, dy = -m.el, l = Math.hypot(dx, dy) || 1, x = vp[0] / 2 + (dx / l) * R * (vp[0] / Math.min(vp[0], vp[1])), y = vp[1] / 2 + (dy / l) * R * (vp[1] / Math.min(vp[0], vp[1]));
    return <div key={cls} className={`photo-mk off ${cls}`} style={{ left: Math.max(30, Math.min(vp[0] - 30, x)), top: Math.max(30, Math.min(vp[1] - 30, y)) }}><i style={{ transform: `rotate(${Math.atan2(dy, dx) * 180 / Math.PI}deg)` }} /><span>{txt}</span></div>;
  };
  if (state.phase === 'frame') return (
    <div ref={box} className="photo-frame" role="dialog" aria-label={t('photoTip')}>
      <div className="photo-aim" onPointerDown={e => { drag.current = { x: e.clientX, y: e.clientY }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* gone */ } }}
        onPointerMove={e => { const d = drag.current; if (!d) return; onAim(e.clientX - d.x, e.clientY - d.y); drag.current = { x: e.clientX, y: e.clientY }; }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
      <div className="photo-crop" aria-hidden="true">
        <i className="pl pv" style={{ left: '33.333%' }} /><i className="pl pv" style={{ left: '66.667%' }} /><i className="pl ph" style={{ top: '33.333%' }} /><i className="pl ph" style={{ top: '66.667%' }} />
        <svg className="pdiag" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 0L100 100M100 0L0 100" /></svg>
        <i className="pcross" />
        <b className="photo-keep" style={{ left: r.x, top: r.y, width: r.w, height: r.h }} />
      </div>
      {mk && dot(mk.sun, t('photoSun'), 'sun')}{mk && dot(mk.moon, t('photoMoon'), 'moon')}
      {mk && <div className="photo-info">{canTime ? `${clock(mk.hour)} ` : ''}{mk.note ? t('photoNoEclipse') : t('photoAimHint')}</div>}
      <div className="photo-bar">
        {canTime && <div className="photo-times">
          {(['sunrise', 'noon', 'sunset', 'night', 'eclipse'] as const).map(k => <PixelButton key={k} size="compact" scale={1} onClick={() => onTime(k)}>{t(`photoT_${k}` as Key)}</PixelButton>)}
        </div>}
        <div className="photo-btns"><PixelButton size="compact" scale={1} onClick={onCancel}>{t('close')}</PixelButton><PixelButton size="compact" scale={1} variant="green" onClick={onSnap}>{t('photoSnap')}</PixelButton></div>
      </div>
    </div>
  );
  if (state.phase === 'prep') return (   // the view is being built, in full, before the picture is taken: the print is still blank
    <div className="photo-dev" role="status" aria-live="polite" aria-label={t('photoDeveloping')} onPointerDown={onClose}>
      <div className="photo-print"><div className="photo-blank" style={{ width: Math.round(Math.min(vp[0] * 0.62, vp[1] * 0.5 * (vp[0] < vp[1] ? 2 / 3 : 3 / 2), 320)), aspectRatio: vp[0] < vp[1] ? '2 / 3' : '3 / 2' }} /><span className="photo-swirl photo-swirl-loop" aria-hidden="true" /></div>
      <div className="photo-label">{t('photoDeveloping')} {pct}%<span className="photo-dots" aria-hidden="true" /></div>
    </div>
  );
  if (state.phase === 'developing') return (
    <div className="photo-dev" role="status" aria-live="polite" aria-label={t('photoDeveloping')}>
      <div className="photo-print"><img src={url} alt="" draggable={false} style={{ width: Math.round(Math.min(vp[0] * 0.62, vp[1] * 0.5 * (vp[0] < vp[1] ? 2 / 3 : 3 / 2), 320)), aspectRatio: vp[0] < vp[1] ? '2 / 3' : '3 / 2' }} /><span className="photo-swirl" aria-hidden="true" /></div>
      <div className="photo-label">{t('photoDeveloping')}<span className="photo-dots" aria-hidden="true" /></div>
    </div>
  );
  return <div className="photo-show" onPointerDown={onClose} role="img" aria-label={t('photoTip')}><img src={big || url} alt="" draggable={false} data-big={big ? 'true' : undefined} /></div>;
}
