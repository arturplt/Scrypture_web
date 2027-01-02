/**
 * Paperplane's sky, from the shared atmosphere (src/atmosphere). The plane's world is in tiles; the atmosphere's is in metres. This file is
 * the only place that knows both: a tile is `TILE_M` metres across, a sprite's altitude becomes a height in tiles, and the simulation's sprites
 * are handed out as billboards (the same call the old drifting bands made) so the world's own renderer draws them with its own fog and night.
 *
 * What differs from the pen: the sprites are perspective-scaled billboards sampled with nearest filtering, tinted per sprite (the light's colour
 * and the cloud's density), not lit per pixel by the normal map. The reveal is a smooth alpha rather than a dither.
 */
import { acquireAtmosphere } from '../atmosphere/shared';
import type { Atmosphere } from '../atmosphere/atmosphere';
import { FAMILIES, FAMILY_IDS } from '../atmosphere/defs';
import { flatTint, type Vec3 } from '../atmosphere/lighting';
import { bodyAt, nightness } from '../domain/skybodies';
import { atlasFrameCells, CLOUD_W } from './cloudsprites';

/** metres of the real sky one tile of the plane's world stands for */
export const TILE_M = 60;
/** the sky runs this much faster than the clock (seconds of weather per second played), and drifts this much faster than the true wind */
export const SKY_SPEED = 3, SKY_WIND_GAIN = 10;
/** the reach of the sky round the plane, in tiles */
export const SKY_REACH = 360;
/** altitude (m) to height (tiles): low cumulus at about 75 tiles, clear of the hills (they stand some 45), cirrus at about 310 */
export const altToTiles = (alt: number) => 60 + 300 * Math.pow(Math.min(1.2, Math.max(0, alt / 10000)), 1.3);

export interface PlaneSky {
  /** the atmosphere, once it has loaded (null before) */ readonly atmosphere: Atmosphere | null;
  /** advance the weather and emit the sky's billboards: x, y, z (tiles), width (tiles), sprite cell, tint, alpha */
  frame(dt: number, anim: number, px: number, py: number, hour: number, emit: PlaneEmit): boolean;
  /** rain under the plane, 0..1 */ rain(px: number, py: number): number;
  /** every shower in the sky: where (tiles), how wide, how hard (0..1) and the height of its cloud */
  showers(emit: (x: number, y: number, r: number, k: number, top: number, i: number) => void): void;
  dispose(): void;
}
export type PlaneEmit = (x: number, y: number, z: number, w: number, cell: number, r: number, g: number, b: number, alpha: number) => void;

export function createPlaneSky(seed: number): PlaneSky {
  let atmo: Atmosphere | null = null, disposed = false, hourNow = 12;
  const acq = acquireAtmosphere(`world:${seed}`, () => ({
    seed: (seed ^ 0x5bd1e995) >>> 0, season: 1, windGain: SKY_WIND_GAIN, quality: 'medium' as const, hourAt: () => hourNow,
  }));
  acq.promise.then(a => { if (!disposed) atmo = a; }).catch(e => console.warn('[world] cloud atlas unavailable:', e));
  const tint: Vec3 = [1, 1, 1];
  const api: PlaneSky = {
    get atmosphere() { return atmo; },
    frame(dt, anim, px, py, hour, emit) {
      const a = atmo; if (!a || !atlasFrameCells) return false;
      hourNow = hour;
      const sun = bodyAt(hour, 12), moon = bodyAt(hour, 0), night = nightness(sun);
      const sw: [number, number, number] = [(sun.x - 0.5) * 1.8, -0.35, Math.max(0.02, sun.up)], l = Math.hypot(sw[0], sw[1], sw[2]); sw[0] /= l; sw[1] /= l; sw[2] /= l;
      a.setSky({ sun, moon, moonLit: 0.5, night, sunWorld: sw, hostDims: true });
      const cx = px * TILE_M, cy = py * TILE_M, R = SKY_REACH * TILE_M;
      a.focus.x = cx; a.focus.y = cy; a.setView({ x0: cx - R, y0: cy - R, x1: cx + R, y1: cy + R });
      const t = 40_000 + anim * SKY_SPEED;
      if (a.sim.t === 0 || Math.abs(a.sim.t - t) > 30) a.sim.seek(t);
      const now = performance.now(); a.update(Math.min(0.25, dt) * SKY_SPEED, now, 0);
      const sim = a.sim, Rc = sim.records, alpha = sim.interpolation(now);
      for (let k = 0; k < sim.drawN; k++) {
        const i = sim.draw[k], fr = Rc.frame[i], pm = FAMILIES[FAMILY_IDS[Rc.fam[i]]].pixelMetres;
        const wx = Rc.px[i] + (Rc.x[i] - Rc.px[i]) * alpha, wy = Rc.py[i] + (Rc.y[i] - Rc.py[i]) * alpha;
        const x = wx / TILE_M, y = wy / TILE_M, d = Math.hypot(x - px, y - py);
        if (d > SKY_REACH) continue;
        const rim = 1 - Math.min(1, Math.max(0, (d - SKY_REACH * 0.8) / (SKY_REACH * 0.2)));   // (fades in at the rim of the sky instead of popping)
        const rev = Rc.reveal[i], al = rev * rev * (3 - 2 * rev) * rim;
        if (al < 0.01) continue;
        flatTint(a.light, Rc.density[i], tint);
        const dark = (a.sim.formationOf(Rc.form[i])?.precip ?? 0) > 0.02 ? 0.78 : 1;
        emit(x, y, altToTiles(Rc.alt[i]), CLOUD_W * pm / TILE_M, fr, tint[0] * dark, tint[1] * dark, tint[2] * dark, al * (0.55 + 0.4 * Math.min(1, Rc.density[i])));
      }
      return true;
    },
    rain(px, py) { return atmo && !atmo.isSnowing(px * TILE_M, py * TILE_M) ? atmo.getPrecipitation(px * TILE_M, py * TILE_M) : 0; },
    showers(emit) {
      if (!atmo) return;
      const sim = atmo.sim;
      for (let i = 0; i < sim.precipN; i++) { const c = sim.precip[i]; if (!c.snow) emit(c.x / TILE_M, c.y / TILE_M, c.r / TILE_M, c.intensity, altToTiles(FAMILIES[c.family].altitude?.[0] ?? 1000), i); }
    },
    dispose() { disposed = true; acq.release(); },
  };
  return api;
}
