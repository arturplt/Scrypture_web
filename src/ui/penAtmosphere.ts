/**
 * The pen's sky, from the shared atmosphere (src/atmosphere). This file is the only place that knows the pen: where the horizon is, how big a
 * source pixel is, how far Bóbr has walked, what the pen's clock says. It owns two canvases (clouds, and rain or snow over the meadow), no React
 * state, and its own timer: the sky moves a few times a second and is drawn only then.
 */
import { acquireAtmosphere, setCurrentAtmosphere } from '../atmosphere/shared';
import type { Atmosphere } from '../atmosphere/atmosphere';
import { CloudGL } from '../atmosphere/renderer';
import { Cloud2D } from '../atmosphere/renderer2d';
import { InstanceBuffer, type CloudDrawer } from '../atmosphere/instances';
import { buildSideInstances, DEFAULT_SIDE, sideLayerViews, type SideConfig, type SideFrame } from '../atmosphere/sideScene';
import { PrecipFx } from '../atmosphere/precipFx';
import { noise2 } from '../atmosphere/rng';
import { bodyAt, moonLit as moonLitOf, moonPhase, nightness, type Body } from '../domain/skybodies';
import { warmthOf } from '../domain/penSeason';
import { setRainSource, setSnowSource } from '../domain/penWeather';
import { loadCloudAtlas } from '../atmosphere/atlas';
import { debug, drawerView, wantsDebug } from '../atmosphere/cloudDebug';

export const PEN_SEED = 1618;
/** How many pen units (1/1080 of the scene's width) one source pixel of a cloud takes. The art is drawn at a whole number of device pixels per source pixel. */
export const PEN_PIXEL_U = 2.6;
/** Real wind is slow against a pixel: the pen speeds the drift up this much (it only moves the picture; weather patterns still move at the true wind). */
export const PEN_WIND_GAIN = 8;
const PEN_CONFIG: SideConfig = { ...DEFAULT_SIDE, parallaxScale: 0.1 };
/** Rain in the pen means rain under any cloud on screen: about half the widest view, in metres. */
export const SCREEN_REACH = 5000;
export const PEN_EPOCH_MS = Date.UTC(2026, 0, 1);
/** The atmosphere both pens share: one seed, one weather. `hourNow` is updated by whoever is drawing (the pen's clock may be real, fixed or fast). */
export function penAtmosphereInit(hourNow: { hour: number; t: number }) {
  return {
    seed: PEN_SEED, season: warmthOf(new Date().getMonth()), windGain: PEN_WIND_GAIN, quality: 'high' as const, auto: { slowMs: 6, fastMs: 2.5 },   // (judged on the sky's own cost: the pen has its own governor for the rest)
    hourAt: (t: number) => (((hourNow.hour + (t - hourNow.t) / 3600) % 24) + 24) % 24,
    // the far ranges of the valley are mountains where this noise is high: wind across them lifts lenticular clouds
    ridge: (x: number, y: number) => { const v = noise2(x / 30000 + 3.1, y / 30000 - 1.7, 91); return v > 0.58 ? Math.min(1, (v - 0.58) * 5) : 0; },
    biome: (x: number, y: number) => (noise2(x / 30000 + 3.1, y / 30000 - 1.7, 91) > 0.62 ? 'mountain' as const : 'meadow' as const),
    water: (x: number, y: number) => (noise2(x / 12000, y / 12000, 17) > 0.7 ? 0.8 : 0),
  };
}

export interface PenSkyHost {
  clouds: HTMLCanvasElement; precip: HTMLCanvasElement;
  /** the pen's clock (real, fixed or fast) */ clock(): Date;
  /** Bóbr's place in pen widths, and a pen width in CSS pixels */ pos(): number; width(): number;
  /** reduced motion */ still(): boolean; /** a game has the pen: draw less often */ hold(): boolean;
  /** 0..1 night as the pen sees it (eclipse included) */ night(): number;
  /** the height of the ground line as a share of the scene's height (where rain ends) */ ground(): number;
}

/** Starts the pen's sky. Returns a stop function. Never throws: if anything about it cannot work the page keeps its old clouds (`onFail` is called). */
export function startPenAtmosphere(h: PenSkyHost, onFail: () => void): () => void {
  let stopped = false, timer = 0, uninstall: (() => void) | null = null, drawer: CloudDrawer | null = null, fx: PrecipFx | null = null, atmo: Atmosphere | null = null;
  const hourNow = { hour: 12, t: 0 };
  const acq = acquireAtmosphere('pen', () => penAtmosphereInit(hourNow));
  const buf = new InstanceBuffer(192);
  let last = performance.now(), frameMs = 0, sizeKey = '', frame: SideFrame = { width: 1, height: 1, horizon: 1, pxScale: 1, camPx: 0, focusX: 0, focusY: 0 };
  const views: { x0: number; y0: number; x1: number; y1: number }[] = [];

  const fail = () => { if (stopped) return; stop(); onFail(); };
  acq.promise.then(async a => {
    if (stopped) return;
    atmo = a; setCurrentAtmosphere(a);
    if (import.meta.env.DEV) (window as unknown as { __atmo?: Atmosphere }).__atmo = a;   // (for scripts and the console)
    try {
      try { drawer = new CloudGL(h.clouds, a.atlas); } catch { drawer = new Cloud2D(h.clouds, a.atlas); }
      if (a.quality.normals && !a.atlas.normal) { const up = await loadCloudAtlas({ lighting: true }); if (drawer instanceof CloudGL) drawer.upgrade(up); }
      fx = new PrecipFx(h.precip);
    } catch (e) { console.warn('[pen] cloud sky unavailable:', e); fail(); return; }
    if (import.meta.env.DEV && wantsDebug()) void import('../atmosphere/cloudInspector').then(m => { if (!stopped) uninstall = m.installCloudInspector(() => atmo); });
    setRainSource(t => (atmo && Math.abs(t - Date.now()) < 3600_000 ? atmo.getPrecipitation(0, 0, SCREEN_REACH) : null));
    setSnowSource(() => (atmo ? atmo.isSnowing(0, 0, SCREEN_REACH) : null));
    const tick = () => {
      if (stopped) return;
      const now = performance.now(), dt = Math.min(5, (now - last) / 1000); last = now;
      if (!document.hidden) { try { step(dt, now); } catch (e) { console.warn('[pen] cloud sky failed:', e); fail(); return; } }
      timer = window.setTimeout(tick, h.hold() ? 100 : 50);   // (20 Hz: the sky is slow, and pixel art moves in steps)
    };
    tick();
  }).catch(e => { console.warn('[pen] cloud atlas unavailable:', e); fail(); });

  function step(dt: number, now: number) {
    const a = atmo!, cv = h.clouds, cw = cv.clientWidth, ch = cv.clientHeight;
    if (cw < 8 || ch < 8) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = Math.round(cw * dpr), H = Math.round(ch * dpr);
    const px = Math.max(1, Math.round((cw / 1080) * PEN_PIXEL_U * dpr));
    const k = `${W}x${H}`; if (k !== sizeKey) { sizeKey = k; drawer!.resize(W, H); fx!.resize(W, H); }
    const date = h.clock(), hour = debug.hour ?? (date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600), t = (Date.now() - PEN_EPOCH_MS) / 1000;
    hourNow.hour = hour; hourNow.t = t;
    const sun: Body = bodyAt(hour, 12), moon: Body = bodyAt(hour, 12 + moonPhase(date) * 24);
    const night = Math.max(nightness(sun), h.night());
    const sw: [number, number, number] = [(sun.x - 0.5) * 1.8, -0.35, Math.max(0.02, sun.up)], l = Math.hypot(...sw); sw[0] /= l; sw[1] /= l; sw[2] /= l;
    a.setSky({ sun, moon, moonLit: moonLitOf(moonPhase(date)), night, sunWorld: sw, hostDims: true });
    frame = { width: W, height: H, horizon: Math.round(H * 0.92), pxScale: px, camPx: h.still() ? 0 : h.pos() * h.width() * dpr, focusX: 0, focusY: 0 };
    a.sim.setLayerViews(sideLayerViews(frame, PEN_CONFIG, views));
    a.focus.x = 0; a.focus.y = 0;
    if (a.sim.t === 0 || Math.abs(a.sim.t - t) > 30) a.sim.seek(t);   // (the sky follows the real clock; the first call, or a long sleep, jumps)
    a.update(h.still() ? 0 : dt, now, frameMs);
    const alpha = a.sim.interpolation(now);
    const params = buildSideInstances(a, frame, PEN_CONFIG, buf, alpha, drawerView(debug.view));
    const t0 = performance.now(); drawer!.draw(buf, params); debug.renderMs = performance.now() - t0; frameMs = debug.renderMs + a.timers.sim + a.timers.shadow;
    if (debug.on) debug.host = { atmosphere: a, buf, params, drawer: drawer!, overlay: h.clouds, alpha };
    // rain or snow where a precipitating cloud is overhead: its own canvas over the meadow
    const rain = a.getPrecipitation(0, 0, SCREEN_REACH);
    fx!.draw({ width: W, height: H, px, rain, snow: a.isSnowing(0, 0, SCREEN_REACH), wind: a.getWindAtAltitude(300).x > 0 ? 1 : -1, t: now / 1000, night, ground: 0 });
  }

  function stop() {
    if (stopped) return; stopped = true; clearTimeout(timer);
    setRainSource(null); setSnowSource(null); setCurrentAtmosphere(null); uninstall?.(); uninstall = null;
    drawer?.destroy(); drawer = null; acq.release();
  }
  return stop;
}
