/** Puts the posed parts together pixel by pixel: a turned part is sheared three times by whole pixels, so none of its pixels is lost, doubled or blended. */
import { type Placed, type Rig } from './rig';

export interface Pixels { width: number; height: number; data: Uint8ClampedArray; /** origin of a trimmed part on the original canvas */ left?: number; top?: number }

/** clear room around the rig's canvas, for tails that swing past it and for his leaps */
export const padOf = (rig: Rig) => Math.round(rig.canvas[0] / 4);

/** Where the pixel (u, v) from the pivot goes when turned: sideways, then down, then sideways again, each row or column as a whole. One pixel to one pixel. */
export function sheared(u: number, v: number, deg: number): [number, number] {
  const r = (deg * Math.PI) / 180;
  return shear(u, v, -Math.tan(r / 2), Math.sin(r));
}

function shear(u: number, v: number, k: number, sin: number): [number, number] {
  const x = u + Math.round(k * v), y = v + Math.round(sin * x);
  return [x + Math.round(k * y), y];
}

export function raster(rig: Rig, placed: Placed[], images: Record<string, Pixels>, face = 'neutral', target?: Pixels): Pixels {
  const pad = padOf(rig), width = rig.canvas[0] + pad * 2, height = target?.height ?? rig.canvas[1] + pad * 2;
  if (target && target.width !== width) throw Error('Wrong rig canvas width');
  const data = target ? target.data.fill(0) : new Uint8ClampedArray(width * height * 4);
  for (const { part, x, y, angle, variant } of placed) {
    const src = images[`${part.id}@${variant ?? face}`] ?? images[part.id];
    if (!src) continue;
    const ax = part.pivot[0] - (src.left ?? 0), ay = part.pivot[1] - (src.top ?? 0);
    const r = angle * Math.PI / 180, k = -Math.tan(r / 2), sin = Math.sin(r);
    for (let sy = 0; sy < src.height; sy++) {
      for (let sx = 0; sx < src.width; sx++) {
        const s = (sy * src.width + sx) * 4;
        if (src.data[s + 3] < 128) continue;
        let dx = sx - ax, dy = sy - ay;
        if (angle) [dx, dy] = shear(dx, dy, k, sin);
        dx += x + pad; dy += y + pad;
        if (dx < 0 || dy < 0 || dx >= width || dy >= height) continue;
        const d = (dy * width + dx) * 4;
        data[d] = src.data[s]; data[d + 1] = src.data[s + 1]; data[d + 2] = src.data[s + 2]; data[d + 3] = 255;
      }
    }
  }
  return target ?? { width, height, data };
}
