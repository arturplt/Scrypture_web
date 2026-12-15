import { useEventPause } from '../ui/eventHold';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { actions, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { PixelFrame } from '../ui/PixelFrame';
import { PixelButton } from '../ui/PixelButton';
import { Icon, Modal } from '../ui/misc';
import { usePenPointer } from '../ui/usePenPointer';
import { uiPlay } from '../audio/uiSound';
import { buzz } from '../audio/haptics';
import { BREAKRITE_BALLS, BREAKRITE_PADDLES, type BreakriteMode } from '../domain';
import { boardCode, movePaddle, newGame, step, type NewGame } from '../breakrite/engine';
import { draw, feed, newFx, tickFx, type Skin } from '../breakrite/draw';
import { generate } from '../breakrite/generator';
import { LEVELS } from '../breakrite/levels';
import { POWERS } from '../breakrite/powerups';
import { DT, H, W, type Game, type GameEvent, type Level } from '../breakrite/types';
import './breakrite.css';

/** What to play. `level` is the campaign number, or the depth in the generated modes. */
export interface Start { mode: BreakriteMode; level: number; seed: string; layout?: Level; resume?: NewGame }

export const newSeed = () => Date.now().toString(36);

function boardFor(s: Start): Level {
  if (s.mode === 'custom' && s.layout) return s.layout;
  if (s.mode === 'classic' || s.mode === 'precision') return LEVELS[s.level - 1] ?? LEVELS[0];
  return generate(s.seed, s.mode === 'daily' ? 6 : s.level);
}
const gameFor = (s: Start): Game => newGame(boardFor(s), { ...s.resume, mode: s.mode, level: s.level, seed: s.seed });

/** The parts of a pointer event the game reads (the field's own React events, or the pen's native ones). */
interface Touch { pointerId: number; pointerType: string; button: number; clientX: number }
/** Played inside Bóbr's pen on Home. `hold`: Bóbr is still running to his place, so nothing is shown or moves yet. */
export interface Embedded { hold: boolean; onExit: () => void }

interface Hud { score: number; lives: number; status: Game['status']; blaster: boolean; time: number | null; returns: number | null }
const readHud = (g: Game): Hud => ({ score: g.score, lives: g.lives, status: g.status, blaster: g.effects.tool?.kind === 'blaster', time: g.time === null ? null : Math.ceil(g.time), returns: g.returns });
const sameHud = (a: Hud, b: Hud) => (Object.keys(a) as (keyof Hud)[]).every(k => a[k] === b[k]);

/** One frame's sounds: each kind at most once, however many bricks went. */
function sounds(events: GameEvent[]) {
  const seen = new Set<string>();
  for (const e of events) {
    if (seen.has(e.type)) continue;
    seen.add(e.type);
    switch (e.type) {
      case 'paddle': uiPlay('bounce', 0.8); buzz('tap'); break;
      case 'wall': uiPlay('bounce', 0.2); break;
      case 'unlock': uiPlay('hoop', 0.3); break;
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

export function Play({ start, onStart, onMenu, embedded }: { start: Start; onStart: (s: Start) => void; onMenu: () => void; embedded?: Embedded }) {
  const hold = !!embedded?.hold, see = !!embedded;
  const { t } = useI18n();
  const save = useAppState(s => s.breakrite);
  const reduce = useAppState(s => !!s.settings.reduceMotion);
  const calm = reduce || save.lessFx;
  const skin: Skin = {
    paddle: (BREAKRITE_PADDLES.find(p => p.id === save.paddle) ?? BREAKRITE_PADDLES[0]).colors,
    ball: (BREAKRITE_BALLS.find(b => b.id === save.ball) ?? BREAKRITE_BALLS[0]).color,
    beaver: save.paddle === 'bobr',
  };
  const skinRef = useRef(skin); skinRef.current = skin;
  const [best] = useState(() => save.best[start.mode] ?? 0);
  const game = useRef<Game>(null as unknown as Game);
  if (!game.current) game.current = gameFor(start);
  const fx = useRef(newFx());
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const keys = useRef({ left: false, right: false, fire: false });
  const tap = useRef(false);
  const side = useRef(0);   // the pen's field is as wide as the pen (see Game.side)
  const touch = useRef<{ id: number; x: number; moved: number; at: number } | null>(null);
  const reported = useRef({ done: false, broken: game.current.broken });
  const [hud, setHud] = useState(() => readHud(game.current));
  const [paused, setPaused] = useState(false);

  const sync = useCallback(() => { const h = readHud(game.current); setHud(p => (sameHud(p, h) ? p : h)); }, []);
  const redraw = useCallback(() => {
    const c = canvas.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    game.current.side = side.current;
    ctx.setTransform(c.width / (W + 2 * side.current), 0, 0, c.height / H, 0, 0);
    draw(ctx, game.current, fx.current, skinRef.current, see);
  }, [see]);

  /** Keep the interrupted campaign or endless game, so that Continue can pick it up (balls and effects start over). */
  const keep = useCallback(() => {
    const g = game.current;
    if (g.status === 'playing' && (g.mode === 'classic' || g.mode === 'endless')) actions.breakriteRun({ mode: g.mode, level: g.level, score: g.score, lives: g.lives, lost: g.lost, board: boardCode(g), seed: start.seed });
  }, [start.seed]);
  const report = useCallback((end: 'cleared' | 'over' | 'left') => {
    const g = game.current, broken = g.broken - reported.current.broken;
    reported.current.broken = g.broken;
    actions.breakriteReport({ mode: g.mode, level: g.level, score: g.score, end, lives: g.lives, lost: g.lost, maxChain: g.maxChain, maxBalls: g.maxBalls, broken, day: g.mode === 'daily' ? start.seed : undefined });
  }, [start.seed]);
  const finish = useCallback((end: 'cleared' | 'over') => {
    if (reported.current.done) return;
    reported.current.done = true;
    const g = game.current, next = g.level + 1;
    if (g.mode === 'classic' || g.mode === 'endless') {
      const more = end === 'cleared' && (g.mode === 'endless' || next <= LEVELS.length);
      actions.breakriteRun(more ? { mode: g.mode, level: next, score: g.score, lives: g.lives, lost: false, board: boardCode(newGame(boardFor({ ...start, level: next }))), seed: start.seed } : null);
    }
    report(end);
  }, [report, start]);

  useEffect(() => {
    const el = area.current, c = canvas.current;
    if (!el || !c) return;
    const fit = () => {
      const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      c.width = Math.max(1, Math.round(r.width * dpr)); c.height = Math.max(1, Math.round(r.height * dpr));
      side.current = see && r.height ? Math.max(0, (H * r.width / r.height - W) / 2) : 0;
      game.current.side = side.current;
      movePaddle(game.current, game.current.paddle.x);
      redraw();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [redraw, see]);

  // the loop: fixed 120 Hz steps, one drawing per frame
  useEffect(() => {
    if (hold || paused || hud.status !== 'playing') { redraw(); return; }
    let raf = 0, last = performance.now(), acc = 0;
    const frame = (ts: number) => {
      const dt = Math.min(0.1, Math.max(0, (ts - last) / 1000)); last = ts; acc += dt * save.speed;
      const g = game.current, k = keys.current;
      while (acc >= DT) {
        acc -= DT;
        step(g, { move: (k.right ? 1 : 0) - (k.left ? 1 : 0), fire: k.fire || tap.current });
        tap.current = false;
      }
      const events = g.events.splice(0);
      sounds(events);
      for (const e of events) feed(fx.current, e, calm, save.shake);
      tickFx(fx.current, dt);
      redraw(); sync();
      if (g.status !== 'playing') {
        // Time Trial goes straight on to the next board while the clock runs
        if (g.mode === 'time' && g.status === 'cleared') {
          report('cleared');
          const level = g.level + 1;
          game.current = newGame(boardFor({ ...start, level }), { mode: 'time', level, seed: start.seed, score: g.score, time: g.time ?? 0, broken: g.broken });
          sync();
        } else { finish(g.status); return; }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [hold, paused, hud.status, calm, save.shake, save.speed, redraw, sync, finish, report, start]);

  const pause = useCallback((p: boolean) => {
    if (p) { if (game.current.status !== 'playing') return; keep(); }
    keys.current = { left: false, right: false, fire: false }; tap.current = false; touch.current = null;
    setPaused(p);
  }, [keep]);
  useEventPause(paused, pause, hud.status === 'playing');   // (an achievement or level-up on the screen holds the game)

  useEffect(() => {
    const onHide = () => { if (document.hidden) pause(true); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', keep);
    return () => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', keep); };
  }, [pause, keep]);
  // leaving the screen in the middle of a board keeps it
  useEffect(() => () => { if (game.current.status === 'playing') { keep(); report('left'); } }, [keep, report]);

  const again = () => onStart({ ...start, resume: undefined, level: start.mode === 'endless' || start.mode === 'zen' || start.mode === 'time' ? 1 : start.level, seed: start.mode === 'daily' ? start.seed : newSeed() });
  const restart = () => {
    reported.current.done = true;
    if (start.mode === 'classic' || start.mode === 'endless') actions.breakriteRun(null);
    game.current.status = 'over';
    again();
  };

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
    const down = (e: KeyboardEvent) => { if (!hold && !paused && game.current.status === 'playing') set(e, true); };
    const up = (e: KeyboardEvent) => { if (!paused && game.current.status === 'playing') set(e, false); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  });

  const reversed = () => game.current.effects.curse?.kind === 'reverse';
  /** Field x under a pointer (mirrored while the controls are reversed). */
  const fieldX = (clientX: number) => {
    const r = canvas.current!.getBoundingClientRect(), x = (clientX - r.left) * ((W + 2 * side.current) / r.width) - side.current;
    return reversed() ? W - x : x;
  };
  const press = (e: Touch) => {
    if (hold || paused || e.button > 0) return;
    if (e.pointerType === 'mouse') { movePaddle(game.current, fieldX(e.clientX)); tap.current = true; keys.current.fire = true; }
    else if (!touch.current) touch.current = { id: e.pointerId, x: e.clientX, moved: 0, at: performance.now() };
  };
  const onMove = (e: Touch) => {
    if (hold || paused) return;
    if (e.pointerType === 'mouse') { movePaddle(game.current, fieldX(e.clientX)); return; }
    const d = touch.current;
    if (!d || d.id !== e.pointerId) return;
    const r = canvas.current!.getBoundingClientRect(), dx = e.clientX - d.x;
    d.x = e.clientX; d.moved += Math.abs(dx);
    movePaddle(game.current, game.current.paddle.x + dx * ((W + 2 * side.current) / r.width) * save.sensitivity * (reversed() ? -1 : 1));   // the finger can be anywhere, away from the paddle
  };
  const onUp = (cancelled: boolean) => (e: Touch) => {
    if (e.pointerType === 'mouse') { keys.current.fire = false; return; }
    const d = touch.current;
    if (!d || d.id !== e.pointerId) return;
    touch.current = null;
    if (!cancelled && d.moved < 10 && performance.now() - d.at < 300) tap.current = true;
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (paused || e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press(e);
  };
  usePenPointer(area, see && !hold, { down: press, move: onMove, up: onUp(false), cancel: onUp(true) });   // the whole pen steers, not only the field
  const fireButton = (held: boolean) => () => { keys.current.fire = held; if (held) tap.current = true; };

  const g = game.current, next = start.level + 1;
  const goesOn = hud.status === 'cleared' && (start.mode === 'endless' || start.mode === 'zen' || ((start.mode === 'classic' || start.mode === 'precision') && next <= LEVELS.length));
  const title = hud.status === 'cleared' ? t('levelComplete') : start.mode === 'time' ? t('brRoundDone') : t('gameOver');
  const cell = (label: string, value: string | number) => <div><span className="muted small">{label.toUpperCase()}</span><b>{value}</b></div>;
  const board = start.mode === 'daily' || start.mode === 'custom' ? 1 : g.level;
  const boardName = start.mode === 'classic' || start.mode === 'precision' ? t('level') : t('brBoard');
  const modals = (<>
      <Modal open={paused && hud.status === 'playing'} onClose={() => pause(false)} title={t('paused')}>
        <div className="col-actions">
          <PixelButton scale={1} onClick={() => pause(false)}>{t('resume')}</PixelButton>
          <PixelButton scale={1} onClick={restart}>{t('restart')}</PixelButton>
          <PixelButton scale={1} variant="red" onClick={onMenu}>{t('quit')}</PixelButton>
        </div>
      </Modal>
      {/* Escape / outside tap do nothing here: an achievement popup can sit on top, and dismissing it must not also leave the results. */}
      <Modal open={hud.status !== 'playing'} onClose={() => {}} title={title}>
        <div className="rock-over">
          {g.score > best && start.mode !== 'zen' && start.mode !== 'custom' && <p className="rock-new-high" role="status">{t('newHighScore')}</p>}
          <div className="rock-score">{hud.score}</div>
          {hud.status === 'cleared' && start.mode === 'classic' && next > LEVELS.length && <p>{t('brCampaignDone')}</p>}
          <div className="col-actions">
            {goesOn
              ? <PixelButton scale={1} onClick={() => onStart({ ...start, level: next, resume: { score: g.score, lives: g.lives } })}>{t('brNext')}</PixelButton>
              : <PixelButton scale={1} onClick={again}>{t('playAgain')}</PixelButton>}
            <PixelButton scale={1} variant="red" onClick={onMenu}>{t(see ? 'quit' : 'back')}</PixelButton>
          </div>
        </div>
      </Modal>
  </>);
  const pauseButton = (small: boolean) => <PixelButton scale={1} size={small ? 'compact' : undefined} onClick={() => pause(true)} aria-label={t('pause')} disabled={hud.status !== 'playing'}><Icon name="pause" size={16} alt="" /></PixelButton>;
  const field = (
    <div className="br-area" ref={area} role="application" aria-label={t('brFieldLabel')} onContextMenu={e => e.preventDefault()}
      {...(see ? {} : { onPointerDown: onDown, onPointerMove: onMove, onPointerUp: onUp(false), onPointerCancel: onUp(true) })}>
      <canvas ref={canvas} />
    </div>
  );

  // in the pen one stone frame holds the score line and the field; its middle is left open, so the meadow shows through
  if (embedded) return (
    <div className="br-embed" style={{ opacity: hold ? 0 : 1 }}>
      <PixelFrame theme="grey_stone_chiseld" scale={1} className="br-frame">
        <div className="br-line" aria-live="off">
          <span>{hud.score}</span>
          <span>{boardName.toUpperCase()} {board}</span>
          <span>{t('brLives').toUpperCase()} {hud.lives}</span>
          {pauseButton(true)}
        </div>
        {/* the window onto the play: its pane tints the meadow behind, never the bricks and balls drawn over it */}
        <div className="br-window">{field}</div>
      </PixelFrame>
      {modals}
    </div>
  );
  return (
    <div className="screen br">
      <div className="br-top">
        <PixelFrame theme="app" scale={1} className="br-hud" aria-live="off">
          {cell(t('score'), hud.score)}
          {cell(boardName, board)}
          {hud.time !== null ? cell(t('brTime'), hud.time) : hud.returns !== null ? cell(t('brReturns'), hud.returns) : cell(t('brLives'), start.mode === 'zen' ? '∞' : hud.lives)}
        </PixelFrame>
        {pauseButton(false)}
      </div>

      {field}

      <PixelButton scale={1} variant={hud.blaster ? 'red' : undefined} className="br-fire"
        onPointerDown={fireButton(true)} onPointerUp={fireButton(false)} onPointerLeave={fireButton(false)} onPointerCancel={fireButton(false)}>
        {hud.blaster ? t('brFire') : t('brLaunch')}
      </PixelButton>

      {modals}
    </div>
  );
}
