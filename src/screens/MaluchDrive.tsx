/** What both ways of playing share: the canvas, the camera, the keys and touch buttons, and the loop. */
import { eventHeld } from '../ui/eventHold';
import { memo, useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { store, useAppState } from '../data/hooks';
import { useI18n } from '../i18n/useT';
import { PixelButton } from '../ui/PixelButton';
import { penView } from '../ui/penView';
import { isCoarse } from '../ui/usePhone';
import { enterFullscreen, exitFullscreen, isFullscreen, useFullscreen } from '../ui/fullscreen';
import { draw, heightAt, loadArt, type Art, type Scene } from '../maluch/draw';
import type { Controls } from '../maluch/game';
import { carDef } from '../maluch/cars';
import { audible, currentMixer } from '../audio/mixer';
import { createMotor, type Motor } from '../maluch/sound';
import type { Trick } from '../maluch/tricks';
import { uiPlay } from '../audio/uiSound';
import { buzz } from '../audio/haptics';
import { DT } from '../maluch/tuning';
import { FramePacing, RunMonitor, displaySettings } from '../maluch/performance';
import './maluchrite.css';

const TRICK_KEYS = { air: 'mlAir', backflip: 'mlBackflip', frontflip: 'mlFrontflip', wheelie: 'mlWheelie', turn: 'mlAirTurn' } as const;
type Pad = 'gas' | 'brake' | 'back' | 'fore' | 'boost';
const KEYS: Record<string, Pad> = { arrowup: 'gas', w: 'gas', arrowdown: 'brake', s: 'brake', arrowleft: 'back', a: 'back', arrowright: 'fore', d: 'fore', shift: 'boost', x: 'boost' };
const cameraAt = (s: Scene, pen?: boolean) => ({ x: s.car.chassis.x, y: pen ? heightAt(s.level.ground, s.car.chassis.x) : s.car.chassis.y });

export interface Drive {
  /** the run on screen */
  scene: () => Scene;
  /** the car on screen, when it is not the one chosen in the garage (the campaign is for the Maluch) */
  car?: string;
  ghost?: () => Scene | undefined;
  /** one physics step with what is pressed */
  step: (c: Controls) => void;
  /** once a frame, after the steps */
  frame: () => void;
  restart: () => void;
  /** Enter: what the screen's main button does now */
  enter: () => void;
  onMenu: () => void;
  /** a finished run: the keys no longer drive */
  over: boolean;
  /** driven inside Bóbr's pen; `hold` while he is still running to his place */
  pen?: { hold: boolean };
}

const toggleFull = () => void (isFullscreen() ? exitFullscreen() : enterFullscreen());

export function useDrive(drive: Drive) {
  const now = useRef(drive); now.current = drive;
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const cam = useRef(cameraAt(drive.scene(), !!drive.pen));
  const held = useRef(new Set<string>());   // 'gas:key', 'gas:touch': a key and a finger do not release each other
  const turning = useRef(false);
  const art = useRef<Art | null>(null);
  const motor = useRef<Motor | null>(null);
  const meter = useRef<HTMLOutputElement>(null);
  const monitor = useRef<RunMonitor | null>(null);
  const [pacing] = useState(() => new FramePacing());
  const [lite] = useState(isCoarse);

  const redraw = useCallback(() => {
    const ctx = canvas.current?.getContext('2d', { alpha: !!now.current.pen });
    if (ctx && art.current) draw(ctx, now.current.scene(), cam.current, art.current, now.current.ghost?.(), lite ? 'lite' : 'live');
  }, [lite]);
  const restart = useCallback(() => {
    monitor.current?.save();
    monitor.current = art.current?.settings.monitor ? new RunMonitor() : null;
    if (meter.current) meter.current.textContent = '';
    now.current.restart(); cam.current = cameraAt(now.current.scene(), !!now.current.pen);
    turning.current = false; pacing.reset(); redraw();
  }, [redraw, pacing]);
  const flip = useCallback(() => { turning.current = true; }, []);   // taken by the next step, so a recording has it

  useEffect(() => {
    // The next animation frame picks up newly loaded sprites. Redrawing on every image load
    // used to paint dozens of frames at once and leave a listener per run on the shared atlas.
    const save = store.getState().maluch;
    art.current = loadArt(null, save.wheel, !!now.current.pen, now.current.car ?? save.car, lite);
    const loaded = art.current;
    monitor.current = loaded.settings.monitor ? new RunMonitor() : null;
    const el = area.current!, c = canvas.current!;
    const fit = () => {
      const r = el.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, pw = r.width * dpr, ph = r.height * dpr;
      const chosen = displaySettings().resolution, scale = chosen || Math.max(1, Math.min(2, Math.round(dpr)));   // device pixels per sprite pixel: 2 on dense (phone) screens, 1 on ordinary ones
      const width = Math.max(1, Math.ceil(pw / scale)), height = Math.max(1, Math.ceil(ph / scale));
      if (c.width !== width) c.width = width;
      if (c.height !== height) c.height = height;
      c.style.width = `${c.width * scale / dpr}px`; c.style.height = `${c.height * scale / dpr}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => {
      monitor.current?.save();
      loaded.gpu?.dispose();
      ro.disconnect();
    };
  }, [lite]);

  useEffect(() => {
    let raf = 0, last = performance.now(), acc = 0, measuring = false;
    const on = (p: Pad) => held.current.has(`${p}:key`) || held.current.has(`${p}:touch`);
    const frame = (ts: number) => {
      const elapsed = ts - last, dt = Math.min(0.1, Math.max(0, elapsed / 1000)); last = ts;
      const paused = document.hidden || now.current.pen?.hold || eventHeld();   // (an achievement or level-up on the screen holds the drive)
      const active = !paused && !now.current.over;
      const sample = active && measuring;
      measuring = active;
      if (sample) pacing.sample(elapsed);
      if (art.current) art.current.detail = pacing.detail;
      const perf = monitor.current, start = perf ? performance.now() : 0;
      acc = paused ? 0 : acc + dt;
      const input: Controls = { boost: on('boost'), gas: on('gas') || on('boost'), brake: on('brake'), tilt: ((on('fore') ? 1 : 0) - (on('back') ? 1 : 0)) as Controls['tilt'] };
      while (acc >= DT) { acc -= DT; now.current.step(turning.current ? { ...input, turn: true } : input); turning.current = false; }
      const stepped = perf ? performance.now() : 0;
      // the camera looks ahead of where the car is going
      const k = 1 - Math.exp(-4 * dt), m = cam.current, c = now.current.scene().car;
      m.x += (c.chassis.x + c.dir * 1.2 + c.chassis.vx * 0.2 - m.x) * k;
      // in the pen the sky stands still, so up and down the camera only drifts after the ground, never after the car's hops
      if (now.current.pen) m.y += (heightAt(now.current.scene().level.ground, c.chassis.x) - m.y) * (1 - Math.exp(-2 * dt));
      else m.y += (c.chassis.y - m.y) * k;
      if (now.current.pen) penView.bare = true;   // the pen's sky stays put: sliding it meant redrawing it every frame
      now.current.frame();
      const effects = art.current?.effects;
      if (effects) effects.gas = input.gas;
      const drawStart = perf ? performance.now() : 0;
      redraw();
      if (perf && sample) {
        const line = perf.record(elapsed, stepped - start, performance.now() - drawStart, pacing.detail);
        if (line && meter.current) meter.current.textContent = line;
      }
      const running = active && !c.crashed && now.current.scene().fuel !== 0 && audible('games');
      if (running && currentMixer()) motor.current ??= createMotor(carDef(now.current.car ?? store.getState().maluch.car).engine);
      motor.current?.set(Math.abs(c.wheels[c.dir === 1 ? 0 : 1].w) / c.spec.spin, input.gas, running ? 1 : 0,
        c.touching[0] || c.touching[1] ? effects?.surface : undefined, Math.abs(c.chassis.vx), effects?.slip);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const hush = () => {
      measuring = false; last = performance.now(); acc = 0; pacing.reset();
      if (document.hidden) { held.current.clear(); motor.current?.set(0, false, 0); }
    };
    document.addEventListener('visibilitychange', hush);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', hush); motor.current?.dispose(); motor.current = null; penView.bare = false; };
  }, [redraw, pacing]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase(), p = KEYS[k], d = now.current;
      if (k === 'r') { if (!e.repeat) restart(); }
      else if (k === 'escape') d.onMenu();
      else if (k === 'f') { if (!e.repeat) toggleFull(); }
      else if (k === 'enter') { if (!e.repeat) d.enter(); }
      else if (d.over) return;
      else if (p) held.current.add(`${p}:key`);
      else if (k === ' ') { if (!e.repeat) flip(); }
      else return;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => { const p = KEYS[e.key.toLowerCase()]; if (p) held.current.delete(`${p}:key`); };
    const drop = () => held.current.clear();
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', drop);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', drop); };
  }, [flip, restart]);

  return { canvas, area, held, flip, restart, meter };
}

/** Name the tricks just landed, for a couple of seconds. */
export function useTrickNotice() {
  const { t } = useI18n();
  const [notice, setNotice] = useState('');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const show = (tricks: Trick[]) => {
    if (!tricks.length) return;
    uiPlay('hoop', 0.5); buzz('hit');
    const combo = tricks[tricks.length - 1].combo;
    setNotice((combo ? `${t('mlCombo', { n: Math.min(5, combo) })} · ` : '') + tricks.map(k => `${t(TRICK_KEYS[k.kind])}${k.kind === 'air' || k.kind === 'wheelie' ? ` ${(k.n / 10).toFixed(1)} s` : k.n > 1 ? ` ×${k.n}` : ''} +${k.coins}`).join(' · '));
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNotice(''), 2200);
  };
  return { notice, show, clear: () => setNotice('') };
}

export function DriveScreen({ drive, hud, message, notice, children }: { drive: Drive & ReturnType<typeof useDrive>; hud: ReactNode; message?: string; notice?: string; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className={`screen ml${drive.pen ? ' ml-pen' : ''}${drive.pen?.hold ? ' ml-held' : ''}`} onContextMenu={e => e.preventDefault()}>
      <DriveTop pen={!!drive.pen} onMenu={drive.onMenu} flip={drive.flip} restart={drive.restart} />
      <div className="ml-hud small">{hud}</div>
      <div className="ml-area" ref={drive.area}>
        <canvas ref={drive.canvas} role="img" aria-label={t('maluchrite')} />
        <output className="ml-meter" aria-live="off" ref={drive.meter} />
        {message && <p className="ml-crash" role="status">{message}</p>}
        {notice && !message && <p className="ml-crash" role="status">{notice}</p>}
      </div>
      {!drive.pen && <p className="ml-help muted small">{t('mlKeys')}</p>}
      <DrivePads held={drive.held} flip={drive.flip} />
      {children}
    </div>
  );
}

// Distance, fuel and height can change every frame. Keep the themed buttons out of those renders.
const DriveTop = memo(function DriveTop(drive: Pick<ReturnType<typeof useDrive>, 'flip' | 'restart'> & { pen: boolean; onMenu: () => void }) {
  const { t } = useI18n();
  const full = useFullscreen();
  return (
    <div className="ml-top">
      <PixelButton scale={1} variant="red" size={drive.pen ? 'compact' : undefined} onClick={drive.onMenu}>{t('back')}</PixelButton>
      <PixelButton scale={1} className="ml-turn-top" onClick={drive.flip}>{t('mlTurn')}</PixelButton>
      <PixelButton scale={1} size={drive.pen ? 'compact' : undefined} onClick={drive.restart}>{t('restart')}</PixelButton>
      {full.supported && !drive.pen && <PixelButton scale={1} onClick={toggleFull} aria-label={t(full.active ? 'fullscreenExit' : 'fullscreenEnter')} aria-pressed={full.active}>
        {/* four corners: the pixel font has no glyph for this */}
        <svg viewBox="0 0 8 8" width="16" height="16" fill="currentColor" shapeRendering="crispEdges" aria-hidden><path d="M0 0h3v1H1v2H0zM5 0h3v3H7V1H5zM0 5h1v2h2v1H0zM7 5h1v3H5V7h2z" /></svg>
      </PixelButton>}
    </div>
  );
});

const DrivePads = memo(function DrivePads(drive: Pick<ReturnType<typeof useDrive>, 'held' | 'flip'>) {
  const { t } = useI18n();
  const boost = useAppState(s => s.maluch.build.boost) > 0;
  // Each finger holds the pad it is on. It can slide straight to another; sliding off them all keeps hold of the last.
  const fingers = useRef(new Map<number, Pad | 'turn'>());
  const settle = () => {
    const pressed = [...fingers.current.values()];
    for (const p of ['gas', 'brake', 'back', 'fore', 'boost'] as const) {
      if (pressed.includes(p)) drive.held.current.add(`${p}:touch`); else drive.held.current.delete(`${p}:touch`);
    }
  };
  const put = (id: number, p: Pad | 'turn') => {
    if (fingers.current.get(id) === p) return;
    fingers.current.set(id, p);
    if (p === 'turn') drive.flip();   // on arriving, not on a click: a second finger makes no click while another is held
    settle();
  };
  const lift = (e: PointerEvent) => { if (fingers.current.delete(e.pointerId)) settle(); };
  const touch = (p: Pad | 'turn') => ({
    'data-pad': p,
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => { e.currentTarget.setPointerCapture?.(e.pointerId); put(e.pointerId, p); },
    onPointerMove: (e: PointerEvent) => {
      if (!fingers.current.has(e.pointerId)) return;
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-pad]')?.dataset.pad as Pad | 'turn' | undefined;
      if (over) put(e.pointerId, over);
    },
    onPointerUp: lift, onPointerCancel: lift, onLostPointerCapture: lift,
  });
  const pad = (p: Pad, label: string, name: string) => <PixelButton scale={1} className={`ml-pad ml-${p}`} aria-label={name} {...touch(p)}>{label}</PixelButton>;
  return (
    <div className="ml-pads" data-no-click>
      <div className="ml-thumb">
        <PixelButton scale={1} className="ml-pad ml-wide" {...touch('turn')} onClick={e => { if (e.detail === 0) drive.flip(); }}>{t('mlTurn')}</PixelButton>
        {pad('back', '↺', t('mlLeanBack'))}
        {pad('fore', '↻', t('mlLeanFore'))}
      </div>
      <div className="ml-thumb">
        {boost && <div className="ml-wide">{pad('boost', t('mlBoost'), t('mlBoost'))}</div>}
        {pad('brake', t('mlBrake'), t('mlBrake'))}
        {pad('gas', t('mlGas'), t('mlGas'))}
      </div>
    </div>
  );
});
