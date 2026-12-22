/**
 * How a sprite takes light that comes from its left or its right: a number for each of its pixels, highest where it is turned full to the light. From its
 * normal map if it has one; else guessed from its own shading, whose painted lights and darks follow the shape. Made once for each sprite.
 */
export type Side = -1 | 1;
type Source = HTMLImageElement | HTMLCanvasElement;

/** the grey of a face turned (nx, ny, nz), y up, lit from that side and a little from the front: 0..1, in eighths */
export const taken = (nx: number, nz: number, side: Side) => Math.round((.5 + .5 * Math.max(-.6, Math.min(1, 1.5 * (.8 * side * nx + .6 * nz)))) * 8) / 8;

/** x and z of a face, for each pixel, from how the picture (RGBA, w × h) is shaded: brighter counts as nearer */
export function guess(a: Uint8ClampedArray, w: number, h: number): Float32Array {
  const up = new Float32Array((w + 1) * (h + 1)), R = 2, n = new Float32Array(w * h * 2);
  for (let y = 0; y < h; y++) for (let x = 0, sum = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    sum += a[i + 3] < 128 ? 0 : 90 + a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11;
    up[(y + 1) * (w + 1) + x + 1] = up[y * (w + 1) + x + 1] + sum;
  }
  const box = (x: number, y: number) => {
    const l = Math.max(0, Math.min(w, x - R)), r = Math.max(0, Math.min(w, x + R + 1)), t = Math.max(0, y - R), b = Math.min(h, y + R + 1);
    return (up[b * (w + 1) + r] - up[t * (w + 1) + r] - up[b * (w + 1) + l] + up[t * (w + 1) + l]) / 25;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const slope = (box(x - 3, y) - box(x + 3, y)) / 90, z = 1 / Math.sqrt(1 + slope * slope);
    n[(y * w + x) * 2] = slope * z; n[(y * w + x) * 2 + 1] = z;
  }
  return n;
}

/** a sprite's cut-out: how much of the light each pixel takes from its left and from its right (0: there is nothing of it there) */
export interface Cut { w: number; h: number; left: Uint8Array; right: Uint8Array }

/** the cut-out of the pixels `a` (RGBA, w × h), by its normal map or by a guess */
export function cutOf(a: Uint8ClampedArray, n: Uint8ClampedArray | null, w: number, h: number): Cut {
  const own = n ? null : guess(a, w, h), left = new Uint8Array(w * h), right = new Uint8Array(w * h);
  for (let i = 0, j = 0; j < w * h; i += 4, j++) {
    if (a[i + 3] < 128) continue;
    const nx = own ? own[j * 2] : n![i + 3] ? n![i] / 127.5 - 1 : 0, nz = own ? own[j * 2 + 1] : n![i + 3] ? n![i + 2] / 127.5 - 1 : 1;
    left[j] = Math.max(1, 255 * taken(nx, nz, -1)); right[j] = Math.max(1, 255 * taken(nx, nz, 1));
  }
  return { w, h, left, right };
}

const kept = new Map<string, Cut | null>();
let made = 0;
/** A few new cut-outs at a time, so walking into new country does not stall a frame: call it before a round. */
export const freshCuts = () => { made = 0; };
/** the cut-out of the sprite at `rect` of `img`, made once; null if its pixels cannot be read, or it has to wait for the next round. `key` names it. */
export function reliefOf(key: string, img: Source, normal: Source | null, rect: readonly number[]): Cut | null {
  const had = kept.get(key);
  if (had !== undefined) return had;
  if (made >= 6) return null;
  made++;
  const [x, y, w, h] = rect;
  const read = (s: Source) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(s, x, y, w, h, 0, 0, w, h);
    return g.getImageData(0, 0, w, h).data;
  };
  let cut: Cut | null = null;
  try { cut = cutOf(read(img), normal && read(normal), w, h); } catch { /* (a picture from elsewhere: it is taken for ground) */ }
  if (kept.size > 500) kept.clear();
  kept.set(key, cut);
  return cut;
}
