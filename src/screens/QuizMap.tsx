import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n/useT';
import { CONTINENT_NAMES, nameOf } from '../quiz/geo';
import { distKm, wrapLon } from '../quiz/geomath';
import { REGIONS, WORLD, type MapData } from '../quiz/maps';
import type { Answer } from '../quiz/types';
import { PixelButton } from '../ui/PixelButton';

type Box = { x: number; y: number; w: number; h: number };
const boxOf = (deg: [number, number, number, number], s: number): Box => ({ x: (deg[0] + 180) * s, y: (90 - deg[3]) * s, w: (deg[2] - deg[0]) * s, h: (deg[3] - deg[1]) * s });

/** The outline of one country, big, for "which country has this shape?". */
export function ShapeView({ id, map, label }: { id: string; map: MapData; label: string }) {
  const b = map.bbox[id], d = map.paths[id];
  if (!b || !d) return null;
  const pad = Math.max(b[2] - b[0], b[3] - b[1]) * 0.08;
  return (
    <svg className="qz-shape" viewBox={`${b[0] - pad} ${b[1] - pad} ${b[2] - b[0] + 2 * pad} ${b[3] - b[1] + 2 * pad}`} role="img" aria-label={label}>
      <path d={d} fill="#5f9f4f" stroke="#e8f0d0" strokeWidth={Math.max(b[2] - b[0], b[3] - b[1]) / 120} strokeLinejoin="round" />
    </svg>
  );
}

type MapAnswer = Extract<Answer, { kind: 'country' | 'pin' }>;

/**
 * The map for "tap the country" and "put a pin on the capital". Pan by dragging or with the arrow keys, zoom with the buttons (or + and -).
 * Nothing is drag-only: countries can be reached with Tab and picked with Enter, and a pin can be moved with the arrow keys once placed.
 * After the answer the right place is shown too.
 */
export function QuizMapInput({ a, map, disabled, given, onSubmit }: { a: MapAnswer; map: MapData; disabled: boolean; given: string; onSubmit: (input: string) => void }) {
  const { t } = useI18n();
  const S = map.s, home = boxOf(REGIONS[a.region] ?? WORLD, S);
  const [view, setView] = useState<Box>(home);
  const [region, setRegion] = useState(-1);   // the region button goes through the regions one by one
  const [pick, setPick] = useState<string | null>(null), [pin, setPin] = useState<[number, number] | null>(null);
  const svg = useRef<SVGSVGElement>(null), drag = useRef<{ x: number; y: number; v: Box; moved: boolean } | null>(null);

  /** Zoom in or out: round the pin when one is placed (so it can be set exactly), else round the middle of the view. */
  const zoom = (f: number) => setView(v => {
    const w = Math.min(3600, Math.max(150, v.w * f)), h = (w / v.w) * v.h;
    const cx = pin ? (pin[1] + 180) * S : v.x + v.w / 2, cy = pin ? (90 - pin[0]) * S : v.y + v.h / 2;
    return { x: cx - w / 2, y: Math.min(1800 - h, Math.max(0, cy - h / 2)), w, h };
  });
  const pan = (dx: number, dy: number) => setView(v => ({ ...v, x: v.x + dx * v.w, y: Math.min(1800 - v.h, Math.max(0, v.y + dy * v.h)) }));
  const ready = a.kind === 'country' ? pick !== null : pin !== null;
  const send = () => { if (disabled || !ready) return; onSubmit(a.kind === 'country' ? String(pick) : `${pin![0].toFixed(3)},${pin![1].toFixed(3)}`); };

  const toPlate = (e: { clientX: number; clientY: number }): [number, number] | null => {
    const el = svg.current, m = el?.getScreenCTM();
    if (!el || !m) return null;
    const p = el.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    const q = p.matrixTransform(m.inverse());
    return [q.x, q.y];
  };
  const placePin = (x: number, y: number) => setPin([Math.max(-90, Math.min(90, 90 - y / S)), wrapLon(x / S - 180)]);

  const onDown = (e: React.PointerEvent) => { drag.current = { x: e.clientX, y: e.clientY, v: view, moved: false }; };
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current, el = svg.current;
    if (!d || !el) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    const k = d.v.w / el.getBoundingClientRect().width;
    cancelAnimationFrame(frame.current);   // (a phone sends far more moves than it can draw: only the last one of a frame is drawn)
    frame.current = requestAnimationFrame(() => setView({ ...d.v, x: d.v.x - dx * k, y: Math.min(1800 - d.v.h, Math.max(0, d.v.y - dy * k)) }));
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null;
    if (!d || d.moved || disabled) return;   // a drag only moves the map; a tap picks
    if (a.kind === 'pin') { const p = toPlate(e); if (p) placePin(p[0], p[1]); }
    else { const id = (e.target as Element).closest?.('[data-id]')?.getAttribute('data-id'); if (id) setPick(id); }
  };

  // keys: arrows pan the map (or nudge a placed pin), + and - zoom, Enter checks
  const key = useRef((e: KeyboardEvent) => { void e; });
  key.current = (e: KeyboardEvent) => {
    if (disabled || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return;
    const arrow: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrow[e.key]) {
      e.preventDefault();
      const [dx, dy] = arrow[e.key];
      if (a.kind === 'pin' && pin) { const step = (e.shiftKey ? 4 : 1) * view.w / S / 60; setPin(p => (p ? [Math.max(-90, Math.min(90, p[0] - dy * step)), wrapLon(p[1] + dx * step)] : p)); }
      else pan(dx * 0.15, dy * 0.15);
    } else if (e.key === '+' || e.key === '=') zoom(0.7);
    else if (e.key === '-') zoom(1.4);
    else if (e.key === 'Enter' && ready && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); send(); }
  };
  useEffect(() => { const h = (e: KeyboardEvent) => key.current(e); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);

  const near = (id: string) => { const b = map.bbox[id]; return b && b[2] > home.x - 200 && b[0] < home.x + home.w + 200 && b[3] > home.y - 200 && b[1] < home.y + home.h + 200; };
  const sw = (n: number) => String(n);   // (strokes keep their pixel width however far the map is zoomed)
  const r = view.w / 70, truth: [number, number] | null = a.kind === 'pin' ? [(a.lon + 180) * S, (90 - a.lat) * S] : null;
  const givenPin = a.kind === 'pin' && given ? given.split(',').map(Number) : null;
  const missKm = givenPin && givenPin.length === 2 && givenPin.every(Number.isFinite) && a.kind === 'pin' ? Math.round(distKm(givenPin[0], givenPin[1], a.lat, a.lon)) : null;
  // after the answer: zoom out so both the pin and the right place are in view, centred between them
  useEffect(() => {
    if (!disabled || a.kind !== 'pin' || !givenPin || missKm === null) return;
    const x1 = (givenPin[1] + 180) * S, y1 = (90 - givenPin[0]) * S, x2 = (a.lon + 180) * S, y2 = (90 - a.lat) * S, ratio = home.w / home.h;
    const w = Math.min(3600, Math.max(300, Math.abs(x1 - x2) * 1.8, Math.abs(y1 - y2) * 1.8 * ratio)), h = w / ratio;
    setView({ x: (x1 + x2) / 2 - w / 2, y: Math.min(1800 - h, Math.max(0, (y1 + y2) / 2 - h / 2)), w, h });
  }, [disabled]);   // eslint-disable-line react-hooks/exhaustive-deps

  // the outlines only change when a pick or the answer does, not on every pan (a phone repaints them from scratch otherwise)
  const countries = useMemo(() => (
    Object.entries(map.paths).map(([id, d]) => {
          const isTarget = a.kind === 'country' && id === a.target, shown = disabled && isTarget, chosen = a.kind === 'country' && (disabled ? id === given : id === pick);
          return (
            <path key={id} d={d} data-id={id} fill={shown ? '#7fcf6a' : chosen ? '#d9ad3c' : '#4f7f4a'} stroke={shown ? '#ffffff' : chosen ? '#fff2b0' : '#1c2b1c'} strokeWidth={sw(shown || chosen ? 3 : 1)} strokeDasharray={disabled && chosen && !isTarget ? '6 4' : undefined} vectorEffect="non-scaling-stroke"
              {...(a.kind === 'country' && !disabled && near(id) ? { role: 'button', tabIndex: 0, 'aria-label': nameOf(id) ?? id, 'aria-pressed': id === pick, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === ' ') { e.preventDefault(); setPick(id); } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); setPick(id); } } } : {})} />
          );
        })
  ), [map, a, disabled, given, pick, home.x, home.y, home.w, home.h]);   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="qz-map">
      <svg ref={svg} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} style={{ aspectRatio: `${home.w} / ${home.h}` }} role="group" aria-label={t('qzMapLabel')} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; }}>
        <rect x={0} y={0} width={3600} height={1800} fill="#1b3350" data-sea />
        {countries}
        {a.kind === 'pin' && (pin || givenPin) && (() => { const p = disabled && givenPin ? givenPin : pin!; const x = (p[1] + 180) * S, y = (90 - p[0]) * S; return (
          <g stroke="#ffffff" strokeWidth={2} vectorEffect="non-scaling-stroke" fill="#e0453a"><circle cx={x} cy={y} r={r} vectorEffect="non-scaling-stroke" /><path d={`M${x - r * 2} ${y}h${r * 4}M${x} ${y - r * 2}v${r * 4}`} fill="none" vectorEffect="non-scaling-stroke" /></g>
        ); })()}
        {disabled && truth && (
          <g stroke="#ffffff" strokeWidth={2} fill="#7fcf6a" vectorEffect="non-scaling-stroke">
            {givenPin && <line x1={(givenPin[1] + 180) * S} y1={(90 - givenPin[0]) * S} x2={truth[0]} y2={truth[1]} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />}
            <path d={`M${truth[0]} ${truth[1] - r * 1.6}l${r * 1.6} ${r * 1.6}l${-r * 1.6} ${r * 1.6}l${-r * 1.6} ${-r * 1.6}z`} vectorEffect="non-scaling-stroke" />
          </g>
        )}
        {disabled && truth && givenPin && missKm !== null && (
          <text x={((givenPin[1] + 180) * S + truth[0]) / 2} y={((90 - givenPin[0]) * S + truth[1]) / 2 - r * 2.5} fontSize={view.w / 26} fill="#ffffff" stroke="#000000" strokeWidth={view.w / 150} paintOrder="stroke" textAnchor="middle" fontFamily="inherit">{`${missKm.toLocaleString('en')} km`}</text>
        )}
      </svg>
      <div className="row qz-mapbar">
        <PixelButton scale={1} size="compact" onClick={() => zoom(0.7)} aria-label={t('qzMapIn')}>+</PixelButton>
        <PixelButton scale={1} size="compact" onClick={() => zoom(1.4)} aria-label={t('qzMapOut')}>-</PixelButton>
        <PixelButton scale={1} size="compact" onClick={() => { const keys = Object.keys(REGIONS), n = (region + 1) % keys.length; setRegion(n); setView(boxOf(REGIONS[keys[n]], S)); }}>{region >= 0 ? CONTINENT_NAMES[Object.keys(REGIONS)[region]] ?? t('qzMapHome') : t('qzMapHome')}</PixelButton>   {/* (it goes through every region, so it gives nothing away) */}
        <PixelButton scale={1} size="compact" onClick={() => setView(boxOf(WORLD, S))}>{t('qzMapWorld')}</PixelButton>
        {a.kind === 'country' && <span className="small">{disabled ? '' : pick ? t('qzMapPicked') : t('qzMapTap')}</span>}
        {a.kind === 'pin' && <span className="small">{disabled ? '' : pin ? t('qzMapPinned') : t('qzMapTapPin')}</span>}
      </div>
      <p className="small qz-bobr">{t(a.kind === 'country' ? 'qzMapHintCountry' : 'qzMapHintPin')}</p>
      <div className="row"><PixelButton scale={1} disabled={disabled || !ready} onClick={send}>{t('qzCheck')}</PixelButton></div>
    </div>
  );
}

/** If the map ever fails to draw, only the map is lost: the question can be skipped, and the game (and the page) carries on. */
export class MapGuard extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.error('Quiz map failed', error); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
