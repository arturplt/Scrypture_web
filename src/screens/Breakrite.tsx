import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { actions, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { navigate } from '../router';
import { PixelFrame } from '../ui/PixelFrame';
import { PixelButton } from '../ui/PixelButton';
import { PixelSlider } from '../ui/PixelSlider';
import { Icon, Modal } from '../ui/misc';
import { uiPlay } from '../audio/uiSound';
import { buzz } from '../audio/haptics';
import { boardCode, movePaddle, newGame, step } from '../breakrite/engine';
import { draw, feed, newFx, tickFx } from '../breakrite/draw';
import { LEVELS } from '../breakrite/levels';
import { POWERS } from '../breakrite/powerups';
import { DT, H, W, type Game, type GameEvent } from '../breakrite/types';
import './breakrite.css';

interface Hud { score: number; lives: number; level: number; status: Game['status']; blaster: boolean }
const readHud = (g: Game): Hud => ({ score: g.score, lives: g.lives, level: g.level, status: g.status, blaster: g.effects.tool?.kind === 'blaster' });
const sameHud = (a: Hud, b: Hud) => (Object.keys(a) as (keyof Hud)[]).every(k => a[k] === b[k]);

type Start = Parameters<typeof newGame>[1] & { level: number };

/** One frame's sounds: each kind at most once, however many bricks went. */
function sounds(events: GameEvent[]) {
  const seen = new Set<string>();
  for (const e of events) {
    if (seen.has(e.type)) continue;
    seen.add(e.type);
    switch (e.type) {
      case 'paddle': uiPlay('bounce', 0.8); buzz('tap'); break;
      case 'wall': uiPlay('bounce', 0.2); break;
      case 'hit': uiPlay('brick', 0.2); break;
      case 'break': uiPlay('brick', Math.min(1, e.combo / 8)); break;
      case 'boom': uiPlay('land', 1); buzz('hit'); break;
      case 'shot': uiPlay('shot'); break;
      case 'pickup': if (POWERS[e.id].good) { uiPlay('ready'); buzz('hit'); } else { uiPlay('shot'); buzz('fail'); } break;
      case 'net': uiPlay('splash'); break;
      case 'lost': uiPlay('land', 0.8); buzz('fail'); break;
      case 'cleared': uiPlay('hoop', 1); buzz('level'); break;
    }
  }
}

export function Breakrite() {
  const { t } = useI18n();
  const save = useAppState(s => s.breakrite);
  const [start, setStart] = useState<(Start & { id: number }) | null>(null);
  const play = (s: Start) => setStart(p => ({ ...s, id: (p?.id ?? 0) + 1 }));

  if (start) return <Play key={start.id} start={start} onStart={play} onMenu={() => setStart(null)} />;
  const run = save.run;
  return (
    <div className="screen">
      <div className="row between">
        <PixelButton scale={1} variant="red" onClick={() => navigate('/apps')}>{t('back')}</PixelButton>
      </div>
      <h1 className="title">Breakrite</h1>
      <p className="muted small br-help">{t('brHelp')}</p>
      {run && <PixelButton scale={1} onClick={() => play({ level: run.level, score: run.score, lives: run.lives, lost: run.lost, hp: run.board, seed: Date.now() })}>
        {t('brContinue', { n: run.level, score: run.score })}
      </PixelButton>}
      <h2 className="subtitle">{t('brLevels')}</h2>
      <div className="br-levels">
        {LEVELS.map((l, i) => (
          <PixelButton key={l.name} scale={1} size="compact" disabled={i + 1 > save.unlocked} onClick={() => play({ level: i + 1, seed: Date.now() })}
            aria-label={`${t('level')} ${i + 1}: ${l.name}`}>{i + 1}</PixelButton>
        ))}
      </div>
      <p className="br-best">{t('brBest', { n: save.highScore })}</p>
      <div className="br-sense">
        <span className="small">{t('brSensitivity')} {save.sensitivity.toFixed(1)}</span>
        <PixelSlider value={save.sensitivity} min={0.6} max={3} step={0.2} onChange={v => actions.setBreakriteSensitivity(v)} label={t('brSensitivity')} valueText={save.sensitivity.toFixed(1)} />
      </div>
    </div>
  );
}

function Play({ start, onStart, onMenu }: { start: Start; onStart: (s: Start) => void; onMenu: () => void }) {
  const { t } = useI18n();
  const sensitivity = useAppState(s => s.breakrite.sensitivity);
  const calm = useAppState(s => !!s.settings.reduceMotion);
  const [best] = useState(() => actions.breakriteBest());
  const game = useRef<Game>(null as unknown as Game);
  if (!game.current) game.current = newGame(start.level, start);
  const fx = useRef(newFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const keys = useRef({ left: false, right: false, fire: false });
  const tap = useRef(false);
  const touch = useRef<{ id: number; x: number; moved: number; at: number } | null>(null);
  const reported = useRef(false);
  const [hud, setHud] = useState(() => readHud(game.current));
  const [paused, setPaused] = useState(false);

  const sync = useCallback(() => { const h = readHud(game.current); setHud(p => (sameHud(p, h) ? p : h)); }, []);
  const redraw = useCallback(() => {
    const c = canvas.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    ctx.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
    draw(ctx, game.current, fx.current);
  }, []);

  /** Keep the interrupted game, so that Continue can pick it up (balls and effects start over). */
  const keep = useCallback(() => {
    const g = game.current;
    if (g.status === 'playing') actions.breakriteRun({ level: g.level, score: g.score, lives: g.lives, lost: g.lost, board: boardCode(g) });
  }, []);
  const report = useCallback((end: 'cleared' | 'over' | 'left') => {
    const g = game.current;
    actions.breakriteReport({ level: g.level, score: g.score, end, lives: g.lives, lost: g.lost, maxChain: g.maxChain, maxBalls: g.maxBalls });
  }, []);
  const finish = useCallback((end: 'cleared' | 'over') => {
    if (reported.current) return;
    reported.current = true;
    const g = game.current, next = g.level + 1;
    actions.breakriteRun(end === 'cleared' && next <= LEVELS.length
      ? { level: next, score: g.score, lives: g.lives, lost: false, board: boardCode(newGame(next)) }
      : null);
    report(end);
  }, [report]);

  useEffect(() => {
    const el = area.current, c = canvas.current;
    if (!el || !c) return;
    const fit = () => {
      const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      c.width = Math.max(1, Math.round(r.width * dpr)); c.height = Math.max(1, Math.round(r.height * dpr));
      redraw();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [redraw]);

  // the loop: fixed 120 Hz steps, one drawing per frame
  useEffect(() => {
    if (paused || hud.status !== 'playing') { redraw(); return; }
    let raf = 0, last = performance.now(), acc = 0;
    const frame = (ts: number) => {
      const dt = Math.min(0.1, Math.max(0, (ts - last) / 1000)); last = ts; acc += dt;
      const g = game.current, k = keys.current;
      while (acc >= DT) {
        acc -= DT;
        step(g, { move: (k.right ? 1 : 0) - (k.left ? 1 : 0), fire: k.fire || tap.current });
        tap.current = false;
      }
      const events = g.events.splice(0);
      sounds(events);
      for (const e of events) feed(fx.current, e, calm);
      tickFx(fx.current, dt);
      redraw(); sync();
      if (g.status !== 'playing') { finish(g.status); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [paused, hud.status, calm, redraw, sync, finish]);

  const pause = useCallback((p: boolean) => {
    if (p) { if (game.current.status !== 'playing') return; keep(); }
    keys.current = { left: false, right: false, fire: false }; tap.current = false; touch.current = null;
    setPaused(p);
  }, [keep]);

  useEffect(() => {
    const onHide = () => { if (document.hidden) pause(true); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', keep);
    return () => {
      document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', keep);
    };
  }, [pause, keep]);
  // leaving the screen in the middle of a level keeps it
  useEffect(() => () => { if (game.current.status === 'playing') { keep(); report('left'); } }, [keep, report]);

  const restart = () => { reported.current = true; actions.breakriteRun(null); game.current.status = 'over'; onStart({ level: start.level, seed: Date.now() }); };

  useEffect(() => {
    const set = (e: KeyboardEvent, down: boolean) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') keys.current.left = down;
      else if (k === 'arrowright' || k === 'd') keys.current.right = down;
      else if (k === ' ') { keys.current.fire = down; if (down && !e.repeat) tap.current = true; }
      else if (down && !e.repeat && (k === 'p' || k === 'escape')) pause(true);
      else if (down && !e.repeat && k === 'r' && !e.ctrlKey && !e.metaKey) restart();
      else return;
      e.preventDefault();
    };
    const down = (e: KeyboardEvent) => { if (!paused && game.current.status === 'playing') set(e, true); };
    const up = (e: KeyboardEvent) => { if (!paused && game.current.status === 'playing') set(e, false); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  });

  /** Field x under a pointer. */
  const fieldX = (clientX: number) => { const r = canvas.current!.getBoundingClientRect(); return (clientX - r.left) * (W / r.width); };
  const nudge = (x: number) => { movePaddle(game.current, x); };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (paused || e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse') { nudge(fieldX(e.clientX)); tap.current = true; keys.current.fire = true; }
    else if (!touch.current) touch.current = { id: e.pointerId, x: e.clientX, moved: 0, at: performance.now() };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (paused) return;
    if (e.pointerType === 'mouse') { nudge(fieldX(e.clientX)); return; }
    const d = touch.current;
    if (!d || d.id !== e.pointerId) return;
    const r = canvas.current!.getBoundingClientRect(), dx = e.clientX - d.x;
    d.x = e.clientX; d.moved += Math.abs(dx);
    nudge(game.current.paddle.x + dx * (W / r.width) * sensitivity);   // the finger can be anywhere, away from the paddle
  };
  const onUp = (cancelled: boolean) => (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') { keys.current.fire = false; return; }
    const d = touch.current;
    if (!d || d.id !== e.pointerId) return;
    touch.current = null;
    if (!cancelled && d.moved < 10 && performance.now() - d.at < 300) tap.current = true;
  };
  const fireButton = (held: boolean) => () => { keys.current.fire = held; if (held) tap.current = true; };

  const g = game.current, next = hud.level + 1, last = next > LEVELS.length;
  return (
    <div className="screen br">
      <div className="br-top">
        <PixelFrame theme="app" scale={1} className="br-hud" aria-live="off">
          <div><span className="muted small">{t('score').toUpperCase()}</span><b>{hud.score}</b></div>
          <div><span className="muted small">{t('level').toUpperCase()}</span><b>{hud.level}</b></div>
          <div><span className="muted small">{t('brLives').toUpperCase()}</span><b>{hud.lives}</b></div>
        </PixelFrame>
        <PixelButton scale={1} onClick={() => pause(true)} aria-label={t('pause')} disabled={hud.status !== 'playing'}><Icon name="pause" size={16} alt="" /></PixelButton>
      </div>

      <div className="br-area" ref={area} role="application" aria-label={t('brFieldLabel')}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp(false)} onPointerCancel={onUp(true)} onContextMenu={e => e.preventDefault()}>
        <canvas ref={canvas} />
      </div>

      <PixelButton scale={1} variant={hud.blaster ? 'red' : undefined} className="br-fire"
        onPointerDown={fireButton(true)} onPointerUp={fireButton(false)} onPointerLeave={fireButton(false)} onPointerCancel={fireButton(false)}>
        {hud.blaster ? t('brFire') : t('brLaunch')}
      </PixelButton>

      <Modal open={paused && hud.status === 'playing'} onClose={() => pause(false)} title={t('paused')}>
        <div className="col-actions">
          <PixelButton scale={1} onClick={() => pause(false)}>{t('resume')}</PixelButton>
          <PixelButton scale={1} onClick={restart}>{t('restart')}</PixelButton>
          <PixelButton scale={1} variant="red" onClick={onMenu}>{t('quit')}</PixelButton>
        </div>
      </Modal>
      {/* Escape / outside tap do nothing here: an achievement popup can sit on top, and dismissing it must not also leave the results. */}
      <Modal open={hud.status !== 'playing'} onClose={() => {}} title={hud.status === 'cleared' ? t('levelComplete') : t('gameOver')}>
        <div className="rock-over">
          {g.score > best && <p className="rock-new-high" role="status">{t('newHighScore')}</p>}
          <div className="rock-score">{hud.score}</div>
          {hud.status === 'cleared' && last && <p>{t('brCampaignDone')}</p>}
          <div className="col-actions">
            {hud.status === 'cleared' && !last
              ? <PixelButton scale={1} onClick={() => onStart({ level: next, score: g.score, lives: g.lives, seed: Date.now() })}>{t('brNext')}</PixelButton>
              : <PixelButton scale={1} onClick={() => onStart({ level: start.level, seed: Date.now() })}>{t('playAgain')}</PixelButton>}
            <PixelButton scale={1} variant="red" onClick={onMenu}>{t('back')}</PixelButton>
          </div>
        </div>
      </Modal>
    </div>
  );
}
