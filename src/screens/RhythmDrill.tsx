import { useCallback, useEffect, useRef, useState } from 'react';
import type { DrumAudio } from '../audio/drums';
import { useI18n } from '../i18n/useT';
import { RhythmGame } from '../rhythm/engine';
import type { Drill } from '../rhythm/course';
import { PASS_PCT } from '../rhythm/course';
import { grooveById } from '../rhythm/patterns';
import { PixelButton } from '../ui/PixelButton';
import { PAD, RhythmView, getLaneW } from './RhythmView';

/**
 * A scripted drill (a few given bars) for a lesson or a unit Check. Tap anywhere on the card; `onDone` gets the mean score of the bars.
 * The audio belongs to the parent (one context for the whole screen).
 */
export function RhythmDrill({ groove, bpm, drill, graded, audio, onDone, notation }: { groove: string; bpm: number; drill: Drill; graded: boolean; audio: () => DrumAudio; onDone?: (pct: number) => void; notation?: boolean }) {
  const { t } = useI18n();
  const [, bump] = useState(0);
  const rerender = useCallback(() => bump(n => n + 1), []);
  const [label, setLabel] = useState('idle');
  const game = useRef<RhythmGame | null>(null);
  const line = useRef<SVGLineElement>(null);
  const done = useRef(onDone); done.current = onDone;
  const gr = grooveById(groove);

  const stop = useCallback(() => { game.current?.stop(); game.current = null; setLabel('idle'); }, []);
  const start = () => {
    const a = audio();
    if (!a.ctx) return;
    game.current?.stop();
    const g = new RhythmGame(a, 'script', gr, 1);
    g.script = { ...drill };
    g.practice = { bpm, level: 1, pattern: 'R' };
    g.onChange = rerender; g.onScript = r => done.current?.(r.pct);
    game.current = g; g.start();
  };
  const tap = (ts: number) => {
    const g = game.current;
    if (g?.running) g.tap(ts); else if (!g || g.phase === 'idle') start();
  };

  useEffect(() => { stop(); }, [groove, bpm, drill, stop]);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const g = game.current;
      if (g) {
        g.tick();
        const h = g.playhead();
        setLabel(h.phase === 'count' ? `count${Math.floor(h.pos) + 1}` : h.phase);
        const ln = line.current;
        if (ln) { const x = h.phase === 'listen' || h.phase === 'play' ? PAD + h.pos * (getLaneW() - 2 * PAD) : -10; ln.setAttribute('x1', String(x)); ln.setAttribute('x2', String(x)); }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', hide);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', hide); game.current?.stop(); game.current = null; };
  }, [stop]);

  const g = game.current, running = !!g?.running, res = g?.lastScript;
  const idx = g ? Math.min(drill.bars.length, g.scriptScores.length + 1) : 0;
  return (
    <div className="rhd">
      <RhythmView g={g} label={label} line={line} tap={tap} preview={null} groove={gr} notation={notation} />
      <div className="rhd-bar">
        {running && <span className="small">{t('rhBarOf', { n: idx, total: drill.bars.length })}</span>}
        {res?.drift && (drill.silentFrom !== undefined || drill.ramp) && (() => { const d = res.drift.slice(drill.silentFrom ?? 0), m = d.length ? Math.round(d.reduce((a, b) => a + b, 0) / d.length) : 0; return <span className="small">{t('rhDrift')}: {Math.abs(m)} ms {m < 0 ? t('rhEarly') : t('rhLate')}</span>; })()}
        {res && <span className={`small ${graded ? (res.pct >= PASS_PCT ? 'rhd-ok' : 'rhd-no') : ''}`}>{t('rhScore', { pct: res.pct })} · {res.bars.join(' / ')}{graded ? ` · ${t(res.pct >= PASS_PCT ? 'rhPassedUnit' : 'rhNotYetUnit')}` : ''}</span>}
        {running ? <PixelButton scale={1} size="compact" variant="red" onClick={stop}>{t('rhStop')}</PixelButton>
          : <PixelButton scale={1} size="compact" onClick={start}>{res ? t('rhTryAgain') : t('rhStart')}</PixelButton>}
      </div>
    </div>
  );
}
