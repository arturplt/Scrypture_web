import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { actions, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { DrumAudio } from '../audio/drums';
import { RhythmGame, type Mode } from '../rhythm/engine';
import { ReflexGame, type Cue, type Outcome, type ReflexEnv } from '../rhythm/reflex';
import { grooveById, grooveBpm, gridStep, patternNamed, patternSet } from '../rhythm/patterns';
import { barFromOnsets } from '../rhythm/bars';
import { BLOCK_TRIALS, MAX_LEVEL, holdSoundMid, levelOf, reflexWindowMs, stopShape, tempoName } from '../rhythm/levels';
import { calibrate } from '../rhythm/scoring';
import { PixelButton } from '../ui/PixelButton';
import { PixelFrame } from '../ui/PixelFrame';
import { PixelSlider } from '../ui/PixelSlider';
import { RhythmView, PAD, STONE, getLaneW } from './RhythmView';
import { RhythmCourse } from './RhythmCourse';
import { RhythmTrain } from './RhythmTrain';
import { GroovePicker, InfoButton, Stepper, useInfo } from './RhythmUi';
import { rhythmUnitsPassed } from '../domain';
import './rhythm.css';

type RMode = Mode | 'reflex' | 'course' | 'train';
const OUT_COLORS: Record<Outcome, string> = { hit: '#8fd17a', hold: '#6aa7ff', miss: '#b0b0b0', tappedHold: '#e07a5f', guess: '#f2d04a' };

/** Recent tap errors (ms, newest last), kept across games so the menu's Auto-calibrate can use them. */
let recentErrs: number[] = [];
/** Rhythm & Reflex: three timing drills. The menu picks one (and holds the latency and cue settings); `Play` runs it. */
export function Rhythm() {
  const { t } = useI18n();
  const save = useAppState(s => s.rhythm);
  const [mode, setMode] = useState<RMode | null>(null);
  const [groove, setGroove] = useState('rock');
  const [info, toggleInfo] = useInfo();
  const [showLat, setShowLat] = useState(false);
  const coursePassed = useAppState(s => rhythmUnitsPassed(s.quiz));
  if (mode === 'course') return <RhythmCourse onExit={() => setMode(null)} />;
  if (mode === 'train') return <RhythmTrain onExit={() => setMode(null)} />;
  if (mode) return <Play mode={mode} groove={groove} onExit={() => setMode(null)} />;
  const rows: [RMode, 'rhRounds' | 'rhSurvival' | 'rhReflex' | 'rhPractice' | 'rhOnce' | 'rhCourse' | 'rhTrain', 'rhRoundsHint' | 'rhSurvivalHint' | 'rhReflexHint' | 'rhPracticeHint' | 'rhOnceHint' | 'rhCourseHint' | 'rhTrainHint', string][] = [
    ['rounds', 'rhRounds', 'rhRoundsHint', `${t('rhLevel', { n: save.rounds })}${save.best[groove] ? ` · ${save.best[groove]}%` : ''}`],
    ['practice', 'rhPractice', 'rhPracticeHint', ''],
    ['memory', 'rhOnce', 'rhOnceHint', save.bestRepeats ? `${t('rhBest')} ${save.bestRepeats}` : ''],
    ['survival', 'rhSurvival', 'rhSurvivalHint', save.bestPairs ? `${t('rhBest')} ${save.bestPairs}` : ''],
    ['course', 'rhCourse', 'rhCourseHint', t('rhCourseN', { n: coursePassed })],
    ['train', 'rhTrain', 'rhTrainHint', ''],
    ['reflex', 'rhReflex', 'rhReflexHint', `${t('rhLevel', { n: save.reflex })}${save.bestReflexMs ? ` · ${save.bestReflexMs} ms` : ''}`],
  ];
  const autoCal = () => { if (recentErrs.length) { actions.setRhythmPrefs({ offsetMs: calibrate(save.offsetMs, recentErrs) }); recentErrs = []; } };
  return (
    <div className="screen rh">
      <div className="rh-top"><PixelButton scale={1} size="compact" variant="red" onClick={() => navigate('/apps')}>{t('back')}</PixelButton><h1 className="title">{t('rhythm')}</h1><InfoButton info={info} toggle={toggleInfo} /></div>
      {info && <div className="muted small">{t('rhythmHint')} {t('rhKeys')}</div>}
      <div className="rh-menucols">
        <PixelFrame theme={STONE} scale={1} className="card rh-menu">
          <GroovePicker value={groove} onChange={setGroove} label={t('rhGroove')} />
          {rows.map(([m, name, hint, best]) => (
            <div key={m} className="rh-mode">
              <div className="rh-modehead"><h2 className="subtitle">{t(name)}</h2><PixelButton scale={1} size="compact" onClick={() => setMode(m)}>{t('rhStart')}</PixelButton></div>
              {best && <div className="rh-best small">{best}</div>}
              {info && <div className="muted small">{t(hint)}</div>}
            </div>
          ))}
        </PixelFrame>
        <div className="rh-latcol">
          <PixelButton scale={1} variant={showLat ? 'red' : 'green'} aria-pressed={showLat} onClick={() => setShowLat(v => !v)}>{t('rhLatencyName')}</PixelButton>
          {showLat && (
            <PixelFrame theme={STONE} scale={1} className="card rh-menu">
              <div className="small">{t('rhLatency', { ms: save.offsetMs })}</div>
              <PixelSlider value={save.offsetMs} onChange={v => actions.setRhythmPrefs({ offsetMs: v })} label={t('rhLatency', { ms: save.offsetMs })} min={-200} max={200} step={5} />
              <div className="rh-cues">{(['see', 'hear', 'both'] as Cue[]).map(c => <button key={c} className={`seg ${save.cue === c ? 'on' : ''}`} onClick={() => actions.setRhythmPrefs({ cue: c })}>{t(c === 'see' ? 'rhCueSee' : c === 'hear' ? 'rhCueHear' : 'rhCueBoth')}</button>)}</div>
              <PixelButton scale={1} size="compact" onClick={autoCal}>{t('rhCalibrate')}</PixelButton>
            </PixelFrame>
          )}
        </div>
      </div>
    </div>
  );
}

function Play({ mode, groove, onExit }: { mode: Exclude<RMode, 'course' | 'train'>; groove: string; onExit: () => void }) {
  const { t } = useI18n();
  const save = useAppState(s => s.rhythm);
  const volume = useAppState(s => s.settings.volume);
  const [, bump] = useState(0);
  const rerender = useCallback(() => bump(n => n + 1), []);
  const [muted, setMuted] = useState(false);
  const [info, toggleInfo] = useInfo();
  const offset = save.offsetMs, cue: Cue = save.cue;
  const [label, setLabel] = useState('idle');
  const [signal, setSignal] = useState<{ kind: 'go' | 'stop'; level: number } | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const audio = useRef<DrumAudio | null>(null);
  const game = useRef<RhythmGame | null>(null);
  const reflex = useRef<ReflexGame | null>(null);
  const line = useRef<SVGLineElement>(null);
  const cueRef = useRef(cue); cueRef.current = cue;
  const gr = useMemo(() => grooveById(groove), [groove]);
  const [pBpm, setPBpm] = useState(() => grooveBpm(grooveById(groove), levelOf(save.rounds).bpm));
  const [pLevel, setPLevel] = useState(save.rounds);
  const [pType, setPType] = useState<string>('R');
  const [notation, setNotation] = useState(() => { try { return localStorage.getItem('rhythmNotation') === '1'; } catch { return false; } });
  const toggleNotation = () => setNotation(v => { try { localStorage.setItem('rhythmNotation', v ? '0' : '1'); } catch { /* private mode */ } return !v; });
  const pRef = useRef({ bpm: pBpm, level: pLevel, pattern: pType }); pRef.current = { bpm: pBpm, level: pLevel, pattern: pType };
  useEffect(() => { if (game.current) game.current.practice = { bpm: pBpm, level: pLevel, pattern: pType }; }, [pBpm, pLevel, pType]);
  useEffect(() => { if (pType !== 'R' && !patternNamed(gr, pLevel, pType)) setPType('R'); }, [gr, pLevel, pType]);
  const [previewing, setPreviewing] = useState(false);
  /** tap tempo: tap the ring in time; the tempo follows the average gap of the last taps (a pause of 2 s starts over) */
  const taps = useRef<number[]>([]);
  const tapTempo = (ts: number) => {
    const a = taps.current;
    if (a.length && ts - a[a.length - 1] > 2000) a.length = 0;
    a.push(ts); if (a.length > 6) a.shift();
    if (a.length >= 2) setPBpm(Math.max(40, Math.min(200, Math.round((60000 * (a.length - 1)) / (a[a.length - 1] - a[0])))));
  };
  const avail = patternSet(gr, pLevel);
  const chosen = pType !== 'R' && (mode === 'practice' || mode === 'memory') ? patternNamed(gr, pLevel, pType) : null;
  const previewNotes = chosen && !running0() ? chosen.notes : null;
  function running0() { return !!game.current?.running; }
  /** hear the chosen pattern once, with the backing beat, at the chosen tempo */
  const preview = () => {
    const a = getAudio();
    if (!a.ctx || !previewNotes || running0()) return;
    const stepDur = 60 / pBpm / gr.ppulse, t0 = a.now() + 0.15;
    for (let s = 0; s < gr.steps; s++) {
      if (gr.kick[s] === 'x') a.voice('kick', t0 + s * stepDur, 0.45);
      if (gr.snare[s] === 'x') a.voice('snare', t0 + s * stepDur, 0.35);
      if (gr.hat[s] === 'x') a.voice('hat', t0 + s * stepDur, 0.25);
    }
    for (const s of previewNotes) a.voice('note', t0 + s * stepDur, 1);
    setPreviewing(true); window.setTimeout(() => setPreviewing(false), gr.steps * stepDur * 1000 + 200);
  };

  const getAudio = () => { if (!audio.current) { audio.current = new DrumAudio(); } const a = audio.current; a.ensure(); a.offsetMs = offset; a.setVolume(volume); a.setMuted(muted); return a; };
  useEffect(() => { audio.current?.setVolume(volume); audio.current?.setMuted(muted); if (audio.current) audio.current.offsetMs = offset; }, [volume, muted, offset]);

  const stopAll = useCallback(() => {
    if (game.current) { recentErrs = [...recentErrs, ...game.current.errors].slice(-40); game.current.stop(); game.current = null; }
    reflex.current?.stop(); reflex.current = null; setSignal(null); setLabel('idle');
  }, []);

  const begin = () => {
    const a = getAudio();
    if (!a.ctx) return;
    if (mode === 'reflex') {
      if (reflex.current && reflex.current.phase === 'summary') { reflex.current.cue = cueRef.current; reflex.current.start(); return; }
      if (reflex.current?.running) return;
      const env: ReflexEnv = {
        now: () => performance.now(),
        setTimer: (fn, ms) => window.setTimeout(fn, ms), clearTimer: id => window.clearTimeout(id),
        signal: (kind, level, onset) => {
          const c = cueRef.current;
          if (c !== 'see') { const at = a.now() + 0.02; a.voice(kind === 'go' ? 'go' : holdSoundMid(level) ? 'holdMid' : 'holdLow', at, 1); if (c === 'hear') { onset(a.audioToPage(at)); return; } }
          flushSync(() => setSignal({ kind, level }));
          requestAnimationFrame(ts => onset(ts));
        },
        clearSignal: () => setSignal(null),
        feedback: o => { const rt = reflex.current?.lastRt ?? 0; a.voice(o === 'hit' ? (rt < 250 ? 'tapPerfect' : rt < 400 ? 'tapGreat' : 'tapGood') : o === 'hold' ? 'tapGood' : o === 'miss' ? 'miss' : 'bad', a.now(), 0.8); },
        rng: Math.random,
      };
      const g = new ReflexGame(env, save.reflex, cueRef.current);
      g.onChange = rerender; g.onResult = b => { actions.finishRhythm(b); setHistory(h => [...h.slice(-7), b.accuracyPct]); };
      reflex.current = g; g.start(); return;
    }
    if (game.current?.running) return;
    if (game.current && !game.current.canStart()) return;
    const g = new RhythmGame(a, mode, gr, save.rounds);
    g.practice = { ...pRef.current };
    audio.current?.stopAll(); setPreviewing(false);
    g.onChange = rerender; g.onRound = r => setHistory(h => [...h.slice(-7), r.accuracyPct]);
    g.onResult = r => { actions.finishRhythm(r); if (r.mode === 'rounds') setHistory(h => [...h.slice(-7), r.accuracyPct]); };
    game.current?.stop(); game.current = g; g.start();
  };

  const tap = (ts: number) => {
    if (mode === 'reflex') { const g = reflex.current; if (g?.running) g.tap(ts); else if (!g || g.phase === 'summary') begin(); return; }
    const g = game.current;
    if (g?.running) g.tap(ts);
    else if (!g || g.phase === 'out' || g.phase === 'idle') begin();
  };

  // the frame loop: the engine's clock, the playhead
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const g = game.current;
      if (g) {
        g.tick();
        const h = g.playhead(), cur = g.current();
        setLabel(h.phase === 'count' ? `count${Math.floor(h.pos) + 1}` : h.phase);
        const ln = line.current;
        if (ln) { const x = h.phase === 'listen' || h.phase === 'play' ? PAD + h.pos * (getLaneW() - 2 * PAD) : -10; ln.setAttribute('x1', String(x)); ln.setAttribute('x2', String(x)); void cur; }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // keys (only while this drill is open), and: leaving the tab, mode or screen stops everything and closes the audio
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'SELECT' || el.tagName === 'INPUT' && el.getAttribute('type') !== 'range')) return;
      if (e.code === 'Space' || e.code === 'KeyF' || e.code === 'KeyJ') { if (e.code === 'Space' && el?.tagName === 'BUTTON') return; e.preventDefault(); tap(e.timeStamp); }
      else if (e.code === 'Escape') stopAll();
      else if (e.code === 'KeyM') setMuted(m => !m);
    };
    const hide = () => { if (document.hidden) stopAll(); };
    window.addEventListener('keydown', down); document.addEventListener('visibilitychange', hide);
    return () => { window.removeEventListener('keydown', down); document.removeEventListener('visibilitychange', hide); };
  });
  useEffect(() => () => { game.current?.stop(); reflex.current?.stop(); audio.current?.close(); audio.current = null; }, []);

  const g = game.current, rf = reflex.current;
  const running = mode === 'reflex' ? !!rf?.running : !!g?.running;
  return (
    <div className="screen rh">
      <div className="rh-top">
        <PixelButton scale={1} size="compact" variant="red" onClick={() => { stopAll(); onExit(); }}>{t('back')}</PixelButton>
        <h1 className="title">{t(mode === 'rounds' ? 'rhRounds' : mode === 'survival' ? 'rhSurvival' : mode === 'practice' ? 'rhPractice' : mode === 'memory' ? 'rhOnce' : 'rhReflex')}</h1>
        {mode !== 'reflex' && <PixelButton scale={1} size="compact" variant={notation ? 'red' : 'green'} aria-label={t('rhNotation')} title={t('rhNotation')} aria-pressed={notation} onClick={toggleNotation}><svg viewBox="0 0 10 10" width="1em" height="1em" aria-hidden><ellipse cx="3.5" cy="7.5" rx="2.3" ry="1.7" fill="currentColor" transform="rotate(-20 3.5 7.5)" /><line x1="5.6" y1="7" x2="5.6" y2="1" stroke="currentColor" strokeWidth="1.2" /><path d="M5.6 1 q2.6 1 2 3.4" stroke="currentColor" strokeWidth="1.2" fill="none" /></svg></PixelButton>}
        <PixelButton scale={1} size="compact" variant={muted ? 'red' : 'green'} aria-label={t('rhMute')} aria-pressed={muted} onClick={() => setMuted(m => !m)}>{muted ? '♪ ✕' : '♪'}</PixelButton><InfoButton info={info} toggle={toggleInfo} />
      </div>
      {info && <div className="muted small">{t(mode === 'rounds' ? 'rhRoundsHint' : mode === 'survival' ? 'rhSurvivalHint' : mode === 'practice' ? 'rhPracticeHint' : mode === 'memory' ? 'rhOnceHint' : 'rhReflexHint')} {t('rhKeys')}</div>}
      <div className="rh-cols">
        {mode === 'reflex' ? <ReflexView g={rf} signal={signal} tap={tap} /> : <RhythmView g={g} label={label} line={line} tap={tap} preview={previewNotes ? { notes: previewNotes, steps: gr.steps, playing: previewing, name: `${pType} · ${chosen?.name}`, bar: barFromOnsets(previewNotes, gr.steps, gridStep(levelOf(pLevel), gr.ppulse)) } : null} groove={gr} notation={notation} />}
        <Stats mode={mode} g={g} rf={rf} history={history} best={save} gr={gr.id} />
      </div>
      {(mode === 'practice' || mode === 'memory') && (
        <div className="rh-practice rh-steppers">
          <div className="rh-stepper">
            <span className="small">{t('rhLevel', { n: pLevel })}</span>
            <div className="rh-stepbtns"><Stepper label="-" onStep={() => setPLevel(l => Math.max(1, l - 1))} /><Stepper label="+" onStep={() => setPLevel(l => Math.min(MAX_LEVEL, l + 1))} /></div>
          </div>
          <div className="rh-stepper">
            <span className="small rh-tempo">{tempoName(pBpm)}</span>
            <div className="rh-stepbtns"><Stepper label="-" onStep={() => setPBpm(b => Math.max(40, b - 1))} /><PixelButton scale={1} size="compact" aria-label={t('rhTapTempo')} title={t('rhTapTempo')} onPointerDown={e => tapTempo(e.timeStamp)}><svg viewBox="0 0 10 10" width="1em" height="1em" aria-hidden><circle cx="5" cy="5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg></PixelButton><Stepper label="+" onStep={() => setPBpm(b => Math.min(200, b + 1))} /></div>
            <span className="small">{t('rhBpm', { n: pBpm })}</span>
          </div>
        </div>
      )}
      {(mode === 'practice' || mode === 'memory') && (
        <div className="rh-practice">
          <div className="rh-cues">{['R', ...avail.map(p => p.type)].map(p => <button key={p} className={`seg ${pType === p ? 'on' : ''}`} aria-pressed={pType === p} aria-label={p === 'R' ? 'random' : `${p} ${patternNamed(gr, pLevel, p)?.name ?? ''}`} title={p === 'R' ? undefined : patternNamed(gr, pLevel, p)?.name} onClick={() => setPType(p)}>{p === 'R' ? '?' : p}</button>)}</div>
          <PixelButton scale={1} size="compact" variant="green" aria-label={t('rhPreview')} title={t('rhPreview')} onClick={preview}><svg viewBox="0 0 10 10" width="1em" height="1em" aria-hidden><path d="M2 1 L9 5 L2 9 Z" fill="currentColor" /></svg></PixelButton>
        </div>

      )}
      <div className="rh-ctl">
        {running ? <PixelButton scale={1} variant="red" onClick={stopAll}>{t('rhStop')}</PixelButton>
          : mode === 'reflex' && rf?.phase === 'summary' ? <PixelButton scale={1} onClick={begin}>{t('rhNextBlock')}</PixelButton>
          : <PixelButton scale={1} onClick={begin}>{t('rhStart')}</PixelButton>}
      </div>
    </div>
  );
}

function ReflexView({ g, signal, tap }: { g: ReflexGame | null; signal: { kind: 'go' | 'stop'; level: number } | null; tap: (ts: number) => void }) {
  const { t } = useI18n();
  const shape = signal?.kind === 'stop' ? stopShape(signal.level) : null;
  return (
    <PixelFrame theme={STONE} scale={1} className="card rh-game rh-tapzone" onPointerDown={e => { e.preventDefault(); tap(e.nativeEvent.timeStamp); }}>
      <div className="rh-arenawrap"><div className="rh-arena" aria-label={t('rhReflex')}>
        {signal && signal.kind === 'go' && <div className="rh-shape" style={{ background: '#8fd17a', borderRadius: '50%' }} />}
        {signal && signal.kind === 'stop' && <div className="rh-shape" style={{ background: shape === 'red' ? '#e07a5f' : '#6aa7ff', borderRadius: shape === 'cross' ? '50%' : 0 }}>{shape === 'cross' ? <span className="rh-x">✕</span> : null}</div>}
        {!signal && g?.lastOutcome === 'hit' && <div className="rh-rt">{g.lastRt} ms</div>}
        {!signal && g?.lastOutcome === 'guess' && <div className="rh-rt">{g.lastRt} ms ?</div>}
        {!signal && g?.lastOutcome === 'hold' && <div className="rh-rt">OK</div>}
        {!signal && g?.lastOutcome === 'miss' && <div className="rh-rt">—</div>}
        {!signal && g?.lastOutcome === 'tappedHold' && <div className="rh-rt">✕</div>}
        {!signal && !g?.lastOutcome && <div className="rh-wait">{g?.running ? t('rhWait') : t('rhTapToStart')}</div>}
      </div></div>
      <div className="rh-squares">{Array.from({ length: BLOCK_TRIALS }, (_, i) => <span key={i} style={{ background: g?.outcomes[i] ? OUT_COLORS[g.outcomes[i]] : '#fff2' }} />)}</div>
      {g?.phase === 'summary' && <div className="rh-fb">{t('rhBlockDone')}: {g.lastBlock?.accuracyPct}% · {g.lastBlock?.medianRtMs} ms</div>}
    </PixelFrame>
  );
}

/** A tiny histogram: where the taps (or reactions) landed. */
function Spread({ values, lo, hi, bins }: { values: number[]; lo: number; hi: number; bins: number }) {
  const counts = Array.from({ length: bins }, () => 0);
  for (const v of values) { const i = Math.floor(((Math.max(lo, Math.min(hi - 1e-9, v)) - lo) / (hi - lo)) * bins); counts[i]++; }
  const top = Math.max(1, ...counts);
  return (
    <svg viewBox={`0 0 ${bins * 10} 40`} className="rh-spread" aria-hidden>
      {counts.map((c, i) => <rect key={i} x={i * 10 + 1} y={40 - (c / top) * 38} width={8} height={(c / top) * 38} fill="#f2d04a" />)}
    </svg>
  );
}

function Stats({ mode, g, rf, history, best, gr }: { mode: Exclude<RMode, 'course' | 'train'>; g: RhythmGame | null; rf: ReflexGame | null; history: number[]; best: ReturnType<typeof useRhythmSave>; gr: string }) {
  const { t } = useI18n();
  const r = g?.lastRound;
  return (
    <PixelFrame theme={STONE} scale={1} className="card rh-stats">
      {mode === 'practice' && <>
        <div>{t('rhSession')}: {g && g.session.rounds ? `${g.sessionPct}%` : '–'}</div>
        <div>{t('rhRounds')}: {g?.session.rounds ?? 0}</div>
        <div>{t('rhAccuracy')}: {r ? `${r.accuracyPct}%` : '–'}</div>
        <div>{t('rhMeanError')}: {r ? `${r.meanErrorMs} ms` : '–'}</div>
        <div>{t('rhBias')}: {r ? `${Math.abs(r.biasMs)} ms ${r.biasMs < 0 ? t('rhEarly') : t('rhLate')}` : '–'}</div>
      </>}
      {mode === 'rounds' && <>
        <div>{t('rhAccuracy')}: {r ? `${r.accuracyPct}%` : '–'}</div>
        <div>{t('rhMeanError')}: {r ? `${r.meanErrorMs} ms` : '–'}</div>
        <div>{t('rhBias')}: {r ? `${Math.abs(r.biasMs)} ms ${r.biasMs < 0 ? t('rhEarly') : t('rhLate')}` : '–'}</div>
        <div className="muted small">{t('rhBest')}: {best.best[gr] ?? 0}%</div>
      </>}
      {mode === 'memory' && <>
        <div>{t('rhRepeats')}: {g?.pairsDone ?? 0}</div>
        <div>{t('rhNotes')}: {g?.notesHit ?? 0}</div>
        <div className="muted small">{t('rhBest')}: {best.bestRepeats}</div>
      </>}
      {mode === 'survival' && <>
        <div>{t('rhPairs')}: {g?.pairsDone ?? 0}</div>
        <div>{t('rhNotes')}: {g?.notesHit ?? 0}</div>
        <div>{t('rhPeakBpm')}: {(g?.lastRun && 'peakBpm' in g.lastRun ? g.lastRun.peakBpm : undefined) ?? Math.max(0, ...(g?.pairs.map(p => p.bpm) ?? []))}</div>
        <div className="muted small">{t('rhBest')}: {best.bestPairs}</div>
      </>}
      {mode === 'reflex' && <>
        <div>{t('rhTrials')}: {rf?.outcomes.length ?? 0}/{BLOCK_TRIALS}</div>
        <div>{t('rhPoints')}: {rf?.points ?? 0}</div>
        <div>{t('rhMedian')}: {rf?.lastBlock ? `${rf.lastBlock.medianRtMs} ms` : '–'}</div>
        <div>{t('rhSpread')}: {rf?.lastBlock ? `${rf.lastBlock.sdRtMs} ms` : '–'}</div>
        <div className="muted small">{t('rhLevel', { n: rf?.level ?? best.reflex })} · {reflexWindowMs(rf?.level ?? best.reflex)} ms</div>
      </>}
      {mode === 'reflex' ? <Spread values={rf?.rts ?? []} lo={100} hi={700} bins={12} /> : <Spread values={g?.errors ?? []} lo={-120} hi={120} bins={12} />}
      {history.length > 0 && <div className="rh-trace">{history.map((h, i) => <span key={i} style={{ height: `${Math.max(4, h)}%` }} title={`${h}%`} />)}</div>}
    </PixelFrame>
  );
}
function useRhythmSave() { return useAppState(s => s.rhythm); }
