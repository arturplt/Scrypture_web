/**
 * Side-view sky: turns the simulation's sprites into screen instances for a scene that looks at the sky from the side (the pen). The scene
 * says where the horizon is and how big a source pixel is; the layers, parallax, haze and lighting come from here.
 *
 * Mapping: a sprite's screen x is its world offset from the focus divided by its family's metres-per-pixel (so the thin high families move less
 * for the same wind, like things farther away), plus a small slice of the camera's own travel (the layer's parallax). Its screen y is its altitude on
 * a compressed scale above the horizon. Everything is snapped to whole device pixels last; the simulation keeps its floats.
 */
import { FAMILIES, FAMILY_IDS, LAYERS, layerOf, type LayerDef } from './defs';
import { InstanceBuffer, FLAG_PRECIP, type DrawParams } from './instances';
import { flatTint, skyHaze, type Vec3 } from './lighting';
import type { Atmosphere } from './atmosphere';

export interface SideConfig {
  /** how far the layers follow the camera (1 = the ground's pace): defaults scale the six `LAYERS` parallax values */ parallaxScale: number;
  /** altitude (m) that reaches the top of the sky */ topAlt: number;
  /** a small shift for depth (m of world y per source pixel, the rest clamps), 0 to ignore depth */ depthPx: number;
  /** how deep a slice of the sky is looked through, m either way (8000 if left out): a thinner one holds fewer clouds */ depth?: number;
  /** the families that rain are drawn with their highest at this altitude (m), so rain never falls from a cloud above the picture; left out: where they are */ rainAlt?: number;
  layers?: readonly LayerDef[];
}
export const DEFAULT_SIDE: SideConfig = { parallaxScale: 0.1, topAlt: 16000, depthPx: 10 };

export interface SideFrame {
  /** canvas size in device pixels, and the horizon's y (device px from the top) */ width: number; height: number; horizon: number;
  /** how far above the horizon `topAlt` is, in device px (the horizon's own y if left out): more than the canvas shows when its top is out of the picture */ band?: number;
  /** device pixels per source pixel (an integer) */ pxScale: number;
  /** the camera's travel in device pixels (the scene's own scrolling): each layer slides by its own share of it */ camPx: number;
  /** world point at the middle of the screen when the camera has not moved */ focusX: number; focusY: number;
}

/** metres per source pixel the layers' parallax values are quoted at */
export const REF_PM = 14;
const T: Vec3 = [1, 1, 1];
const HAZE: Vec3 = [0, 0, 0];
const alt01 = (alt: number, top: number) => Math.pow(Math.min(1, Math.max(0, alt / top)), 0.55);

/** The world x at the middle of the screen for a layer: it follows the camera at the layer's own share (so a far layer barely moves). */
export const layerFocus = (f: SideFrame, cfg: SideConfig, layer: number) => f.focusX + f.camPx * (cfg.layers ?? LAYERS)[layer].parallax * cfg.parallaxScale * REF_PM / f.pxScale;

/** Builds one frame of instances. `alpha` interpolates between movement steps. Returns the number drawn (the rest were off screen). */
export function buildSideInstances(a: Atmosphere, f: SideFrame, cfg: SideConfig, buf: InstanceBuffer, alpha: number, view = 0): DrawParams {
  const sim = a.sim, R = sim.records, m = sim.manifest, light = a.light, layers = cfg.layers ?? LAYERS, skyH = f.band ?? f.horizon;
  buf.clear(); let seen = 0;
  const q = a.quality, px = f.pxScale;
  for (let k = 0; k < sim.drawN; k++) {
    const i = sim.draw[k], fr = m.frames[R.frame[i]], fam = R.fam[i], pm = FAMILIES[FAMILY_IDS[fam]].pixelMetres, L = layers[Math.min(R.layer[i], layers.length - 1)];
    const wx = R.px[i] + (R.x[i] - R.px[i]) * alpha, wy = R.py[i] + (R.y[i] - R.py[i]) * alpha;
    const sx = f.width / 2 + ((wx - layerFocus(f, cfg, R.layer[i])) / pm) * px;
    const w = fr.w * px;
    if (sx + w < 0 || sx - w > f.width) continue;
    const dy = cfg.depthPx ? Math.max(-1, Math.min(1, (wy - f.focusY) / (pm * 60))) * cfg.depthPx * px : 0;
    const def = FAMILIES[FAMILY_IDS[fam]], [a0, a1] = def.altitude, alt = cfg.rainAlt && def.precipitation > 0.5 ? Math.min(R.alt[i], a0 + (R.alt[i] - a0) * (cfg.rainAlt - a0) / (a1 - a0)) : R.alt[i];
    const sy = f.horizon - alt01(alt, cfg.topAlt) * skyH + dy;   // (the sprite's own altitude; the formation's layer gives parallax, haze and opacity)
    if (sy + fr.h * px < 0 || sy - fr.h * px > f.height) continue;
    flatTint(light, R.density[i], T); skyHaze(light, HAZE);
    const precipitating = a.sim.formationOf(R.form[i])?.precip ?? 0;
    const dark = precipitating > 0.02 ? 1 - 0.28 * precipitating : 1;
    buf.push(Math.round(sx), Math.round(sy), R.flip[i] ? -1 : 1, R.reveal[i], fr.rect[0], fr.rect[1], fr.rect[2], fr.rect[3], fr.pivot[0], fr.pivot[1],
      L.opacity, fam, T[0] * dark, T[1] * dark, T[2] * dark, R.density[i], L.haze, R.seed[i] & 15, q.normals ? 1 : 0, precipitating > 0.02 ? FLAG_PRECIP : 0);
    buf.rec[buf.count - 1] = i; seen++;
  }
  skyHaze(light, HAZE);
  return { width: f.width, height: f.height, pxScale: px, light, haze: [HAZE[0], HAZE[1], HAZE[2]], normals: q.normals, height3d: q.height, view };
}

/** At fewer layers, neighbouring ones share their haze and opacity: the first of each group stands for it. */
export const mergeRep = (layer: number, count: number) => Math.floor(Math.floor(layer * count / LAYERS.length) * LAYERS.length / count + 1e-9);

/** per layer, the metres a pixel of the widest family that can be in it covers */
const LAYER_PM = LAYERS.map((_, l) => Math.max(...FAMILY_IDS.map(id => FAMILIES[id]).filter(d => layerOf(d.altitude[1]) <= l && layerOf(d.altitude[0]) >= l).map(d => d.pixelMetres)));

/** The world rectangle (m) each layer needs simulated: the reach of the widest family that lives in it, either way of the layer's own focus, and a band of depth. Give it to `sim.setLayerViews`. */
export function sideLayerViews(f: SideFrame, cfg: SideConfig, out: { x0: number; y0: number; x1: number; y1: number }[] = [], margin = 1.25) {
  const depth = cfg.depth ?? 8000, halfPx = (f.width / f.pxScale / 2) * margin + 160;
  for (let l = 0; l < LAYERS.length; l++) {
    const fx = layerFocus(f, cfg, l), pm = LAYER_PM[l], o = out[l] ?? (out[l] = { x0: 0, y0: 0, x1: 0, y1: 0 });
    o.x0 = fx - halfPx * pm; o.x1 = fx + halfPx * pm; o.y0 = f.focusY - depth; o.y1 = f.focusY + depth;
  }
  return out;
}
