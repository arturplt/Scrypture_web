import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DrumAudio } from '../audio/drums';
import { useI18n } from '../i18n/useT';
import { RhythmGame } from '../rhythm/engine';
import type { Drill } from '../rhythm/course';
import { PASS_PCT } from '../rhythm/course';
import { twoHands } from '../rhythm/ear';
import { grooveById } from '../rhythm/patterns';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { COLORS, STONE } from './RhythmView';

const W = 640, H = 200, PAD = 14, ROWS = [62, 140] as const;
/** Two hands: the groove's kick on the left, its snare on the right, the hi-hat plays for you. Tap the left or the right half of the card (or F and J). */
export function TwoDrill({ groove, bpm, audio, bars = 3 }: { groove: string; bpm: number; audio: () => DrumAudio; bars?: number }) {
  const { t } = useI18n();
  const gr = grooveById(groove), hands = twoHands(gr);
  const drill: Drill | null = useMemo(() => (hands ? { bars: Array(bars).fill(hands.left), lane2: Array(bars).fill(hands.right), listen: true, parts: ['hat'] } : null), [hands?.left, hands?.right, bars]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [, bump] = useState(0);
  const rerender = useCallback(() => bump(n => n + 1), []);
  const [label, setLabel] = useState('idle');
  const game = useRef<RhythmGame | null>(null);
  const line = useRef<SVGLineElement>(null);

  const stop = useCallback(() => { game.current?.stop(); game.current = null; setLabel('idle'); }, []);
  const start = () => {
    const a = audio();
    if (!a.ctx || !drill) return;
    game.current?.stop();
    const g = new RhythmGame(a, 'script', gr, 1);
    g.script = { ...drill }; g.practice = { bpm, level: 1, pattern: 'R' }; g.onChange = rerender;
    game.current = g; g.start();
  };
  const tap = (ts: number, lane: number) => { const g = game.current; if (g?.running) g.tap(ts, lane); else if (!g || g.phase === 'idle') start(); };
  useEffect(() => { stop(); }, [groove, bpm, drill, stop]);
  const latest = useRef({ tap, stop }); latest.current = { tap, stop };
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const g = game.current;
      if (g) {
        g.tick();
        const h = g.playhead();
        setLabel(h.phase === 'count' ? `count${Math.floor(h.pos) + 1}` : h.phase);
        const ln = line.current;
        if (ln) { const x = h.phase === 'listen' || h.phase === 'play' ? PAD + h.pos * (W - 2 * PAD) : -10; ln.setAttribute('x1', String(x)); ln.setAttribute('x2', String(x)); }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const key = (e: KeyboardEvent) => { if (e.repeat) return; if (e.code === 'KeyF') latest.current.tap(e.timeStamp, 0); else if (e.code === 'KeyJ') latest.current.tap(e.timeStamp, 1); else if (e.code === 'Escape') latest.current.stop(); };
    const hide = () => { if (document.hidden) latest.current.stop(); };
    window.addEventListener('keydown', key); document.addEventListener('visibilitychange', hide);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', key); document.removeEventListener('visibilitychange', hide); game.current?.stop(); game.current = null; };
  }, []);

  if (!hands) return <div className="muted small">{gr.name}: no kick and snare to play</div>;
  const g = game.current, running = !!g?.running, res = g?.lastScript;
  const cur = g?.current() ?? g?.pairs[g.pairs.length - 1] ?? null;
  const steps = cur?.steps ?? gr.steps, cell = (W - 2 * PAD) / steps, x = (s: number) => PAD + (s + 0.5) * cell;
  const head = label.startsWith('count') ? `${t('rhGetReady')} ${label.slice(5)}` : label === 'listen' ? t('rhListen') : label === 'play' ? t('rhYourTurn') : '';
  return (
    <div className="rhd">
      <PixelFrame theme={STONE} scale={1} className="card rh-game rh-two">
        <div className="rh-head">{head || ' '}</div>
        <svg viewBox={`0 0 ${W} ${H}`} className="rh-svg" role="img" aria-label="two hands">
          {ROWS.map((y, i) => <line key={y} x1={PAD} x2={W - PAD} y1={y} y2={y} stroke={i ? '#6aa7ff55' : '#f2d04a55'} />)}
          {Array.from({ length: steps }, (_, s) => <line key={s} x1={x(s)} x2={x(s)} y1={s % gr.ppulse === 0 ? 20 : 40} y2={s % gr.ppulse === 0 ? 180 : 160} stroke="#fff1" />)}
          {(cur?.notes ?? []).map(s => <circle key={`a${s}`} cx={x(s)} cy={ROWS[0]} r={13} fill="#f2d04a" />)}
          {(cur?.notes2 ?? []).map(s => <circle key={`b${s}`} cx={x(s)} cy={ROWS[1]} r={13} fill="#6aa7ff" />)}
          {cur?.marks.map((m, i) => <circle key={`ma${i}`} cx={PAD + Math.max(0, Math.min(1, m.x)) * (W - 2 * PAD)} cy={ROWS[0] + 24} r={7} fill={COLORS[m.rating]} />)}
          {cur?.marksB.map((m, i) => <circle key={`mb${i}`} cx={PAD + Math.max(0, Math.min(1, m.x)) * (W - 2 * PAD)} cy={ROWS[1] + 24} r={7} fill={COLORS[m.rating]} />)}
          <line ref={line} x1={-10} x2={-10} y1={4} y2={H - 4} stroke="#fff" strokeWidth={2} />
        </svg>
        <div className="rh-twopads">
          <div className="rh-pad rh-padL" onPointerDown={e => { e.preventDefault(); tap(e.nativeEvent.timeStamp, 0); }}>L</div>
          <div className="rh-pad rh-padR" onPointerDown={e => { e.preventDefault(); tap(e.nativeEvent.timeStamp, 1); }}>R</div>
        </div>
      </PixelFrame>
      <div className="rhd-bar">
        {res && <span className={`small ${res.pct >= PASS_PCT ? 'rhd-ok' : 'rhd-no'}`}>{t('rhScore', { pct: res.pct })} · {res.bars.join(' / ')}</span>}
        {running ? <PixelButton scale={1} size="compact" variant="red" onClick={stop}>{t('rhStop')}</PixelButton> : <PixelButton scale={1} size="compact" onClick={start}>{res ? t('rhTryAgain') : t('rhStart')}</PixelButton>}
      </div>
    </div>
  );
}
