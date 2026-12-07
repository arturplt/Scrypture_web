import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { actions, useAppState } from '../data/hooks';
import { DrumAudio } from '../audio/drums';
import { RhythmGame, type Mode, type Phase } from '../rhythm/engine';
import { ReflexGame, type Cue, type ReflexEnv } from '../rhythm/reflex';
import { grooveById, grooveBpm, patternNamed, patternSet } from '../rhythm/patterns';
import { holdSoundMid, levelOf } from '../rhythm/levels';

/** Recent tap errors (ms, newest last), kept across games so the menu's Auto-calibrate can use them. */
let recentErrs: number[] = [];
export const takeRecentErrs = () => { const e = recentErrs; recentErrs = []; return e; };

export const readGroove = () => { try { return localStorage.getItem('rhythmGroove') ?? 'rock'; } catch { return 'rock'; } };

export type PlayMode = Exclude<Mode, 'script'> | 'reflex';

/** One running drill: audio, engines, the frame loop, keys and cleanup. Used by the full screen and by the pen. `onFrame` places the playhead. */
export function useRhythmPlay(mode: PlayMode, groove: string, onFrame?: (h: { phase: Phase; pos: number }) => void) {
  const frameRef = useRef(onFrame); frameRef.current = onFrame;
  const save = useAppState(s => s.rhythm);
  const volume = useAppState(s => s.settings.volume);
  const [, bump] = useState(0);
  const rerender = useCallback(() => bump(n => n + 1), []);
  const [muted, setMuted] = useState(false);
  const offset = save.offsetMs, cue: Cue = save.cue;
  const [label, setLabel] = useState('idle');
  const [signal, setSignal] = useState<{ kind: 'go' | 'stop'; level: number } | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const audio = useRef<DrumAudio | null>(null);
  const game = useRef<RhythmGame | null>(null);
  const reflex = useRef<ReflexGame | null>(null);
  const cueRef = useRef(cue); cueRef.current = cue;
  const gr = useMemo(() => grooveById(groove), [groove]);
  const [pBpm, setPBpm] = useState(() => grooveBpm(grooveById(groove), levelOf(save.rounds).bpm));
  const [pLevel, setPLevel] = useState(save.rounds);
  const [pType, setPType] = useState<string>('R');
  const pRef = useRef({ bpm: pBpm, level: pLevel, pattern: pType }); pRef.current = { bpm: pBpm, level: pLevel, pattern: pType };
  useEffect(() => { if (game.current) game.current.practice = { bpm: pBpm, level: pLevel, pattern: pType }; }, [pBpm, pLevel, pType]);
  useEffect(() => { if (pType !== 'R' && !patternNamed(gr, pLevel, pType)) setPType('R'); }, [gr, pLevel, pType]);
  const [previewing, setPreviewing] = useState(false);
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
        const h = g.playhead();
        setLabel(h.phase === 'count' ? `count${Math.floor(h.pos) + 1}` : h.phase);
        frameRef.current?.(h);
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

  return { save, muted, setMuted, label, signal, history, game, reflex, gr, pBpm, setPBpm, pLevel, setPLevel, pType, setPType, previewing, avail, chosen, previewNotes, preview, stopAll, begin, tap };
}
