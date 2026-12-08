/** Puts the posed parts together pixel by pixel: nearest sampling and no blending, so edges stay hard however a part is turned. */
import { turn, type Placed, type Rig } from './rig';

export interface Pixels { width: number; height: number; data: Uint8ClampedArray }

/** clear room around the rig's canvas, for tails that swing past it and for his leaps */
export const padOf = (rig: Rig) => Math.round(rig.canvas[0] / 5);

export function raster(rig: Rig, placed: Placed[], images: Record<string, Pixels>): Pixels {
  const pad = padOf(rig), width = rig.canvas[0] + pad * 2, height = rig.canvas[1] + pad * 2;
  const data = new Uint8ClampedArray(width * height * 4);
  for (const { part, x, y, angle } of placed) {
    const src = images[part.id];
    if (!src) continue;
    const [ax, ay] = part.pivot;
    const corners = [[0, 0], [src.width, 0], [0, src.height], [src.width, src.height]].map(([cx, cy]) => turn(cx - ax, cy - ay, angle));
    const xs = corners.map(c => c[0] + x + pad), ys = corners.map(c => c[1] + y + pad);
    const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(width, Math.ceil(Math.max(...xs)));
    const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(height, Math.ceil(Math.max(...ys)));
    for (let dy = y0; dy < y1; dy++) {
      for (let dx = x0; dx < x1; dx++) {
        // the middle of this pixel, turned back into the part
        const [bx, by] = turn(dx + 0.5 - pad - x, dy + 0.5 - pad - y, -angle);
        const sx = Math.floor(bx + ax), sy = Math.floor(by + ay);
        if (sx < 0 || sy < 0 || sx >= src.width || sy >= src.height) continue;
        const s = (sy * src.width + sx) * 4;
        if (src.data[s + 3] < 128) continue;
        const d = (dy * width + dx) * 4;
        data[d] = src.data[s]; data[d + 1] = src.data[s + 1]; data[d + 2] = src.data[s + 2]; data[d + 3] = 255;
      }
    }
  }
  return { width, height, data };
}
