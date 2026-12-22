/**
 * The native pen's clouds. The native pen draws its whole world into one low-resolution canvas where a source pixel is a canvas pixel, so the
 * sky is drawn here at exactly that scale (1x, whole pixels) into an off-screen canvas and copied in. Rain and snow are the pen's own (they follow
 * `rainAt`, which the atmosphere now drives); this adds the clouds, the storm's grey over the sky, and lightning.
 */
import { acquireAtmosphere, setCurrentAtmosphere } from '../atmosphere/shared';
import type { Atmosphere } from '../atmosphere/atmosphere';
import { CloudGL } from '../atmosphere/renderer';
import { Cloud2D } from '../atmosphere/renderer2d';
import { InstanceBuffer, type CloudDrawer } from '../atmosphere/instances';
import { buildSideInstances, DEFAULT_SIDE, sideLayerViews, type SideConfig, type SideFrame } from '../atmosphere/sideScene';
import { bodyAt, moonLit as moonLitOf, moonPhase } from '../domain/skybodies';
import { setRainSource, setSnowSource } from '../domain/penWeather';
import { debug, drawerView, wantsDebug } from '../atmosphere/cloudDebug';
import { loadCloudAtlas } from '../atmosphere/atlas';
import { penAtmosphereInit, PEN_EPOCH_MS, SCREEN_REACH } from './penAtmosphere';

const CONFIG: SideConfig = { ...DEFAULT_SIDE, parallaxScale: 0.25, depthPx: 6 };

export interface NativeSky {
  /** the pen's clock moment and how dark it is (call a few times a second) */ setTime(date: Date, night: number): void;
  /** Draws the clouds into `g` (which is `W` wide); `skyH` is the height of the sky band, `scroll` how far the pen's view has walked, in canvas pixels. Returns false while the sky is not ready (the caller draws its old cloud). */
  draw(g: CanvasRenderingContext2D, W: number, skyH: number, scroll: number, still: boolean): boolean;
  dispose(): void;
}

export function createNativeSky(canvasHost: HTMLElement): NativeSky {
  const hourNow = { hour: 12, t: 0 };
  let atmo: Atmosphere | null = null, drawer: CloudDrawer | null = null, dead = false, uninstall: (() => void) | null = null, failed = false;
  let date = new Date(), night = 0, last = performance.now(), lastStep = 0, size = '', frameMs = 0, hasFrame = false;
  const cv = document.createElement('canvas'), buf = new InstanceBuffer(192), views: { x0: number; y0: number; x1: number; y1: number }[] = [];
  // The clouds as last drawn, on a plain canvas: copying straight from the WebGL one makes Firefox read it back from the graphics card, several milliseconds each time.
  const copy = document.createElement('canvas'), cg = copy.getContext('2d')!;
  let drawnAt = NaN;
  const acq = acquireAtmosphere('pen', () => penAtmosphereInit(hourNow));
  acq.promise.then(async a => {
    if (dead) return;
    atmo = a; setCurrentAtmosphere(a);
    if (import.meta.env.DEV) (window as unknown as { __atmo?: Atmosphere }).__atmo = a;
    try {
      try { drawer = new CloudGL(cv, a.atlas); } catch { drawer = new Cloud2D(cv, a.atlas); }
      if (a.quality.normals && !a.atlas.normal) { const up = await loadCloudAtlas({ lighting: true }); if (drawer instanceof CloudGL) drawer.upgrade(up); }
    } catch (e) { console.warn('[pen] cloud sky unavailable:', e); failed = true; return; }
    setRainSource(t => (atmo && Math.abs(t - Date.now()) < 3600_000 ? atmo.getPrecipitation(0, 0, SCREEN_REACH) : null));
    setSnowSource(() => (atmo ? atmo.isSnowing(0, 0, SCREEN_REACH) : null));
    if (import.meta.env.DEV && wantsDebug()) void import('../atmosphere/cloudInspector').then(m => { if (!dead) uninstall = m.installCloudInspector(() => atmo); });
  }).catch(e => { console.warn('[pen] cloud atlas unavailable:', e); failed = true; });
  void canvasHost;

  return {
    setTime(d, n) { date = d; night = n; },
    draw(g, W, skyH, scroll, still) {
      if (failed || !atmo || !drawer || skyH < 8 || W < 8) return false;
      const a = atmo, now = performance.now();
      if (!hasFrame || now - lastStep >= (drawnAt === scroll || still ? 120 : 90)) {   // (the sky is slow, and pixel art moves in steps: some 8 times a second, a little oftener while the view moves; each time the whole sky is copied off the graphics card)
        drawnAt = scroll;
        const dt = Math.min(5, (now - last) / 1000); last = now; lastStep = now;
        const sz = `${W}x${skyH}`; if (sz !== size) { size = sz; drawer.resize(W, skyH); copy.width = W; copy.height = skyH; }
        const hour = debug.hour ?? (date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600), t = (Date.now() - PEN_EPOCH_MS) / 1000;
        hourNow.hour = hour; hourNow.t = t;
        const sun = bodyAt(hour, 12), moon = bodyAt(hour, 12 + moonPhase(date) * 24);
        const sw: [number, number, number] = [(sun.x - 0.5) * 1.8, -0.35, Math.max(0.02, sun.up)], l = Math.hypot(...sw); sw[0] /= l; sw[1] /= l; sw[2] /= l;
        a.setSky({ sun, moon, moonLit: moonLitOf(moonPhase(date)), night, sunWorld: sw, hostDims: true });   // (the pen darkens the whole canvas at night itself)
        const frame: SideFrame = { width: W, height: skyH, horizon: skyH, pxScale: 1, camPx: still ? 0 : scroll, focusX: 0, focusY: 0 };
        a.sim.setLayerViews(sideLayerViews(frame, CONFIG, views));
        if (a.sim.t === 0 || Math.abs(a.sim.t - t) > 30) a.sim.seek(t);
        a.update(still ? 0 : dt, now, frameMs);
        const params = buildSideInstances(a, frame, CONFIG, buf, a.sim.interpolation(now), drawerView(debug.view));
        const t0 = performance.now(); drawer.draw(buf, params); debug.renderMs = performance.now() - t0; frameMs = debug.renderMs + a.timers.sim + a.timers.shadow;
        if (debug.on) debug.host = { atmosphere: a, buf, params, drawer, overlay: g.canvas, alpha: 0 };
        cg.clearRect(0, 0, W, skyH); cg.drawImage(cv, 0, 0);
        hasFrame = true;
      }
      // the storm's grey over the sky behind the clouds, then the clouds, then a lightning flash over all
      const storm = a.light.storm;
      if (storm > 0.02) { g.fillStyle = `rgba(62,70,86,${(storm * 0.5).toFixed(2)})`; g.fillRect(0, 0, W, skyH); }
      g.drawImage(copy, 0, 0);
      if (a.flash > 0.03) { g.fillStyle = `rgba(232,238,255,${(a.flash * 0.45).toFixed(2)})`; g.fillRect(0, 0, W, skyH); }
      return true;
    },
    dispose() { dead = true; setRainSource(null); setSnowSource(null); setCurrentAtmosphere(null); uninstall?.(); drawer?.destroy(); drawer = null; acq.release(); },
  };
}
