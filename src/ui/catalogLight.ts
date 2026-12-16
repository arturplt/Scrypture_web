/**
 * Catalog sprites lit by the pen's light (penLight.ts: where the sun or the moon is, and how warm it is). The studio's and the Tales' sprites
 * come with normal maps (domain/catalog.ts `normals`); each pixel is shaded by how much it faces the light, as the pen's oaks are in their
 * shader (penShaders.ts), in sixteen steps so the pixel art stays flat-shaded. Done here on a small canvas per sprite, so the same picture
 * serves the GL pen, its worker and the plain-canvas pen alike; a lit sprite is kept until the light moves (it moves in 1/24 steps, slowly).
 *
 * The maps: tangent space, X right, Y up, Z towards the viewer, RGB × 2 − 1; a mirrored sprite has its X turned round. A flat surface facing the
 * viewer keeps its own colour (gain 1 at the day light), so the lighting painted into the sprites stays as it was drawn.
 */
import type { CatalogEntry } from '../domain/catalog';
import type { PenLight } from './penLight';

/** the light's gain on a face: `sun` = how much it faces the light (0..1) */
const gainOf = (sun: number) => 0.62 + 0.64 * sun;
const FLAT = gainOf(0.6);   // (a face turned to the viewer, under the day light: drawn as it is)

export interface Lighter {
  /** the entry's sprite lit by `light` (mirrored if `flip`), or null while its pictures are not in (draw it unlit meanwhile) */
  lit(e: CatalogEntry, albedo: HTMLImageElement, normal: HTMLImageElement, light: PenLight, flip: boolean): HTMLCanvasElement | null;
  clear(): void;
}

/** the pixels of one rectangle of a picture */
function cut(img: HTMLImageElement, rect: readonly number[]): ImageData | null {
  const [x, y, w, h] = rect, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(img, x, y, w, h, 0, 0, w, h);
  try { return g.getImageData(0, 0, w, h); } catch { return null; }   // (a picture from elsewhere cannot be read: it is drawn unlit)
}

/** shades the RGBA pixels `a` (w × h) by the normal map `n` under `light` into new pixels (mirrored if `flip`) */
export function shade(a: Uint8ClampedArray, n: Uint8ClampedArray, w: number, h: number, light: PenLight, flip: boolean): Uint8ClampedArray<ArrayBuffer> {
  const o = new Uint8ClampedArray(w * h * 4);
  const [lx, ly, lz, warm] = light, kr = 0.13 * warm, kb = -0.16 * warm;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, j = (y * w + (flip ? w - 1 - x : x)) * 4;   // (out pixel i, from the sprite's pixel j)
    const al = a[j + 3];
    if (!al) continue;
    let g = FLAT;
    if (n[j + 3] && (n[j] | n[j + 1] | n[j + 2])) {
      let nx = n[j] / 127.5 - 1, ny = n[j + 1] / 127.5 - 1, nz = n[j + 2] / 127.5 - 1;
      if (flip) nx = -nx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      g = gainOf(Math.max(0, nx * lx - ny * ly + nz * lz));   // (the light's y points down the screen, the map's up)
    }
    g = Math.round((g / FLAT) * 16) / 16;
    o[i] = Math.min(255, a[j] * (g + kr));
    o[i + 1] = Math.min(255, a[j + 1] * g);
    o[i + 2] = Math.min(255, a[j + 2] * (g + kb));
    o[i + 3] = al;
  }
  return o;
}

export function createLighter(max = 400): Lighter {
  const src = new Map<string, { a: ImageData; n: ImageData } | null>();
  const done = new Map<string, { light: PenLight; c: HTMLCanvasElement }>();
  return {
    lit(e, albedo, normal, light, flip) {
      let s = src.get(e.id);
      if (s === undefined) {
        const a = cut(albedo, e.rect), n = cut(normal, e.rect);
        s = a && n ? { a, n } : null;
        if (src.size >= max) src.clear();
        src.set(e.id, s);
      }
      if (!s) return null;
      const key = `${e.id}|${flip ? 1 : 0}`, had = done.get(key);
      if (had && had.light === light) return had.c;
      const c = had?.c ?? document.createElement('canvas');
      c.width = s.a.width; c.height = s.a.height;
      c.getContext('2d')?.putImageData(new ImageData(shade(s.a.data, s.n.data, s.a.width, s.a.height, light, flip), s.a.width, s.a.height), 0, 0);
      if (done.size >= max) done.clear();
      done.set(key, { light, c });
      return c;
    },
    clear() { src.clear(); done.clear(); },
  };
}
