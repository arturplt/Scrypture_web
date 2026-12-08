import { useEffect, useRef, useState } from 'react';
import { FIELD_H, FIELD_W, bobrStage } from '../domain';
import { useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { BLOCK_TRIALS, MAX_LEVEL } from '../rhythm/levels';
import { patternNamed } from '../rhythm/patterns';
import type { Outcome } from '../rhythm/reflex';
import { PixelButton } from '../ui/PixelButton';
import { useRigged } from '../ui/rigSprites';
import { usePenPointer } from '../ui/usePenPointer';
import { newFx, tickFx } from '../ui/rockDraw';
import { drawLanes, drawReflex, loadRhythmSprites, LANE_BOT, LANE_X, type RhythmSprites } from '../ui/rhythmDraw';
import { Stepper } from './RhythmUi';
import { readGroove, useRhythmPlay, type PlayMode } from './useRhythmPlay';
import './rhythm.css';

const OUT_COLORS: Record<Outcome, string> = { hit: '#8fd17a', hold: '#6aa7ff', miss: '#b0b0b0', tappedHold: '#e07a5f', guess: '#f2d04a' };
const NAMES = { rounds: 'rhRounds', survival: 'rhSurvival', practice: 'rhPractice', memory: 'rhOnce', reflex: 'rhReflex' } as const;

/** Rhythm and Reflex played in Bóbr's pen: the same engines as the full screen, drawn in pixels over the meadow. Tap anywhere (or Space, F, J). */
export function PenRhythm({ mode, hold, onExit }: { mode: PlayMode; hold: boolean; onExit: () => void }) {
  const { t } = useI18n();
  const stage = useAppState(s => bobrStage(s.stats.level)), rigged = useRigged();
  const [groove] = useState(readGroove);
  const r = useRhythmPlay(mode, groove);
  const [sprites, setSprites] = useState<RhythmSprites | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fx = useRef(newFx());
  const hop = useRef(0), marks = useRef(0), rt = useRef('');
  useEffect(() => { let live = true; loadRhythmSprites(stage, rigged).then(s => live && setSprites(s), () => {}); return () => { live = false; }; }, [stage, rigged]);

  const paint = useRef<(dt: number) => void>(() => {});
  paint.current = dt => {
    const c = canvas.current, ctx = c?.getContext('2d');
    if (!c || !ctx || !sprites) return;
    const box = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(box.width * dpr)), h = Math.max(1, Math.round(box.height * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    ctx.setTransform(c.width / FIELD_W, 0, 0, c.height / FIELD_H, 0, 0);
    hop.current = Math.max(0, hop.current - dt * 4);
    tickFx(fx.current, dt);
    if (mode === 'reflex') {
      const g = r.reflex.current;
      const out = g?.lastOutcome ?? null;
      const said = !g?.lastOutcome ? '' : out === 'hit' ? `${g.lastRt} ms` : out === 'guess' ? `${g.lastRt} ms ?` : out === 'hold' ? 'OK' : out === 'miss' ? '-' : 'X';
      if (said && said !== rt.current) { hop.current = 1; if (out === 'hit') for (let i = 0; i < 16; i++) fx.current.particles.push({ x: FIELD_W / 2, y: 520, vx: Math.cos(i * 0.39) * 500, vy: Math.sin(i * 0.39) * 500, size: 18, age: 0 }); }
      rt.current = said;
      drawReflex(ctx, sprites, fx.current, {
        signal: r.signal, hop: hop.current,
        head: g?.phase === 'summary' ? t('rhBlockDone') : g?.running ? '' : t('rhTapToStart'),
        sub: r.signal ? '' : g?.phase === 'summary' ? `${g.lastBlock?.accuracyPct}% · ${g.lastBlock?.medianRtMs} ms` : said || (g?.running ? t('rhWait') : ''),
        squares: Array.from({ length: BLOCK_TRIALS }, (_, i) => (g?.outcomes[i] ? OUT_COLORS[g.outcomes[i]] : null)),
      });
      return;
    }
    const g = r.game.current, label = r.label;
    const cur = g?.current() ?? g?.pairs[g.pairs.length - 1] ?? null;
    const n = cur?.marks.length ?? 0;
    if (n > marks.current && cur) {
      const m = cur.marks[n - 1], x = LANE_X + Math.max(0, Math.min(1, m.x)) * (FIELD_W - 2 * LANE_X);
      hop.current = 1;
      fx.current.popups.push({ x, y: LANE_BOT - 90, text: m.rating === 'extra' ? 'X' : '*'.repeat(m.rating === 'perfect' ? 3 : m.rating === 'great' ? 2 : 1), age: 0, big: m.rating === 'extra' });
      if (m.rating !== 'extra') for (let i = 0; i < 8; i++) fx.current.particles.push({ x, y: LANE_BOT, vx: Math.cos(i * 0.79) * 260, vy: Math.sin(i * 0.79) * 260 - 150, size: 12, age: 0 });
    }
    marks.current = n;
    const head = label.startsWith('count') ? `${t('rhGetReady')} ${label.slice(5)}` : label === 'listen' ? t('rhListen') : label === 'play' ? t('rhYourTurn') : g?.phase === 'out' ? t('rhOut') : g?.phase === 'scored' ? `${g.lastRound?.accuracyPct ?? 0}%` : t('rhTapToStart');
    const sub = g?.phase === 'out' ? t(g.lastRun?.endReason === 'extra' ? 'rhOutExtra' : 'rhOutMiss') : !g?.running && r.chosen ? `${r.pType} · ${r.chosen.name}` : '';
    drawLanes(ctx, sprites, fx.current, { g, label, head, sub, preview: !g?.running ? r.previewNotes : null, previewSteps: r.gr.steps, hop: hop.current });
  };
  useEffect(() => {
    let raf = 0, last = performance.now();
    const frame = (ts: number) => { paint.current(Math.min(0.1, (ts - last) / 1000)); last = ts; raf = requestAnimationFrame(frame); };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  usePenPointer(canvas, !hold, { down: e => r.tap(e.timeStamp) });

  const g = r.game.current, rf = r.reflex.current;
  const level = mode === 'reflex' ? rf?.level ?? r.save.reflex : mode === 'practice' || mode === 'memory' ? r.pLevel : g?.level ?? r.save.rounds;
  const score = mode === 'survival' || mode === 'memory' ? `${g?.pairsDone ?? 0}` : mode === 'practice' && g?.session.rounds ? `${g.sessionPct}%` : '';
  const setup = mode === 'practice' || mode === 'memory';
  return (
    <div className="rock-embed pen-rhythm" style={{ opacity: hold ? 0 : 1 }}>
      <canvas ref={canvas} className="pen-rhythm-canvas" role="button" tabIndex={0} aria-label={t('rhTap')} />
      <div className="rock-mini">
        <span>{t(NAMES[mode])}</span>
        <span>{t('rhLevel', { n: level })}</span>
        {score && <span>{score}</span>}
        <PixelButton scale={1} size="compact" variant={r.muted ? 'red' : 'green'} aria-label={t('rhMute')} aria-pressed={r.muted} onClick={e => { e.currentTarget.blur(); r.setMuted(m => !m); }}>{r.muted ? '♪ ✕' : '♪'}</PixelButton>
        <PixelButton scale={1} size="compact" variant="red" className="pen-exit" aria-label={t('back')} onClick={() => { r.stopAll(); onExit(); }}>X</PixelButton>
      </div>
      {setup && !g?.running && (
        <div className="pen-rhythm-setup">
          <div className="rh-stepbtns"><Stepper label="-" onStep={() => r.setPLevel(l => Math.max(1, l - 1))} /><span className="small">{t('rhLevel', { n: r.pLevel })}</span><Stepper label="+" onStep={() => r.setPLevel(l => Math.min(MAX_LEVEL, l + 1))} /></div>
          <div className="rh-stepbtns"><Stepper label="-" onStep={() => r.setPBpm(b => Math.max(40, b - 5))} /><span className="small">{t('rhBpm', { n: r.pBpm })}</span><Stepper label="+" onStep={() => r.setPBpm(b => Math.min(200, b + 5))} /></div>
          <div className="rh-cues">{['R', ...r.avail.map(p => p.type)].map(p => <button type="button" key={p} className={`seg ${r.pType === p ? 'on' : ''}`} aria-pressed={r.pType === p} title={patternNamed(r.gr, r.pLevel, p)?.name} onClick={() => r.setPType(p)}>{p === 'R' ? '?' : p}</button>)}</div>
        </div>
      )}
    </div>
  );
}
