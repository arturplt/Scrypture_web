import { useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/useT';
import type { RhythmGame } from '../rhythm/engine';
import { barFromOnsets } from '../rhythm/bars';
import { layoutBar } from '../rhythm/notation';
import { gridStep, type Groove } from '../rhythm/patterns';
import { levelOf } from '../rhythm/levels';
import type { Rating } from '../rhythm/scoring';
import { PixelFrame } from '../ui/PixelFrame';
import { notationNodes } from './NotationView';

export const STONE = 'grey_stone_chiseld';
export const COLORS: Record<Rating, string> = { perfect: '#6aa7ff', great: '#f2d04a', good: '#b0b0b0', extra: '#e07a5f' };
export const PAD = 14;
/** the drawn width of the lanes, so the frame loop can place the playhead (the lanes are drawn in real pixels and fill the card) */
let laneW = 400;
export const getLaneW = () => laneW;

export function RhythmView({ g, label, line, tap, preview, groove, notation }: { g: RhythmGame | null; label: string; line: React.RefObject<SVGLineElement>; tap: (ts: number) => void; preview: { notes: number[]; steps: number; playing: boolean; name: string; bar?: string } | null; groove: Groove; notation?: boolean }) {
  const { t } = useI18n();
  const svg = useRef<SVGSVGElement>(null);
  const [dim, setDim] = useState({ w: 400, h: 200 });
  useLayoutEffect(() => {
    const el = svg.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); laneW = r.width; setDim({ w: Math.max(50, r.width), h: Math.max(50, r.height) }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { w: W, h: H } = dim;
  const cur = g?.current() ?? g?.pairs[g.pairs.length - 1] ?? null;
  const steps = cur?.steps ?? preview?.steps ?? 16, cell = (W - 2 * PAD) / steps, x = (s: number) => PAD + (s + 0.5) * cell;
  const yTop = H * 0.28, yBot = H * 0.72, r = Math.max(6, Math.min(H * 0.13, cell * 0.46));
  const showPattern = !!cur && (label === 'listen' || (label === 'play' && (cur.shown || g?.mode === 'practice')) || (label === 'idle' && g?.phase === 'scored'));
  const shownBar = cur ? (cur.bar || barFromOnsets(cur.notes, cur.steps, gridStep(levelOf(cur.level), groove.ppulse))) : preview?.bar ?? '';
  const nb = notation && shownBar ? layoutBar(shownBar, { steps: shownBar.length, ppulse: groove.ppulse, sig: groove.sig }) : null;
  const rN = Math.max(5, Math.min(H * 0.075, cell * 0.38));
  const head = label.startsWith('count') ? `${t('rhGetReady')} ${label.slice(5)}` : label === 'listen' ? t('rhListen') : label === 'play' ? t('rhYourTurn') : g?.phase === 'out' ? t('rhOut') : (preview && !g?.running ? preview.name : '');
  return (
    <PixelFrame theme={STONE} scale={1} className="card rh-game rh-tapzone" onPointerDown={e => { e.preventDefault(); tap(e.nativeEvent.timeStamp); }}>
      <div className="rh-head">{head || '\u00a0'}{g && g.phase !== 'idle' && cur ? <div className="muted small">{t('rhLevel', { n: cur.level })} · {t('rhBpm', { n: cur.bpm })}</div> : null}</div>
      <svg ref={svg} className="rh-svg" role="img" aria-label="rhythm lanes">
        <line x1={PAD} x2={W - PAD} y1={yTop} y2={yTop} stroke="#fff3" /><line x1={PAD} x2={W - PAD} y1={yBot} y2={yBot} stroke="#fff3" />
        {Array.from({ length: steps }, (_, s) => <line key={s} x1={x(s)} x2={x(s)} y1={s % 4 === 0 ? H * 0.08 : H * 0.2} y2={s % 4 === 0 ? H * 0.92 : H * 0.8} stroke="#fff1" />)}
        {nb && ((preview && !g?.running) || showPattern) && notationNodes(nb, x, cell, yTop, rN)}
        {!nb && preview && !g?.running && preview.notes.map(s => <circle key={`p${s}`} cx={x(s)} cy={yTop} r={r} fill="#f2d04a" />)}
        {!nb && !preview && showPattern && cur?.notes.map(s => <circle key={s} cx={x(s)} cy={yTop} r={r} fill="#f2d04a" />)}
        {!showPattern && cur && !preview && <text x={W / 2} y={yTop + r * 0.6} textAnchor="middle" fill="#fff6" fontSize={r * 1.8}>?</text>}
        {cur?.marks.map((m, i) => <circle key={i} cx={PAD + Math.max(0, Math.min(1, m.x)) * (W - 2 * PAD)} cy={yBot} r={r * 0.9} fill={COLORS[m.rating]} />)}
        <line ref={line} x1={-10} x2={-10} y1={2} y2={H - 2} stroke="#fff" strokeWidth={2} />
      </svg>
      <div className="rh-pad" aria-label={t('rhTap')}>{g?.running ? t('rhTap') : t('rhTapToStart')}</div>
      {g?.phase === 'out' && <div className="rh-fb">{t(g.lastRun?.endReason === 'extra' ? 'rhOutExtra' : 'rhOutMiss')}</div>}
    </PixelFrame>
  );
}

