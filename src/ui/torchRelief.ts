/**
 * How a sprite takes light that comes from its left or its right: a grey picture of it for each, white where it is turned full to the light. From its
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

const kept = new Map<string, readonly [HTMLCanvasElement, HTMLCanvasElement] | null>();
/** both pictures of the sprite at `rect` of `img` (left, right); null if its pixels cannot be read. `key` names it. */
export function reliefOf(key: string, img: Source, normal: Source | null, rect: readonly number[]): readonly [HTMLCanvasElement, HTMLCanvasElement] | null {
  const had = kept.get(key);
  if (had !== undefined) return had;
  const [x, y, w, h] = rect;
  const read = (s: Source) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(s, x, y, w, h, 0, 0, w, h);
    return g.getImageData(0, 0, w, h).data;
  };
  let made: readonly [HTMLCanvasElement, HTMLCanvasElement] | null = null;
  try {
    const a = read(img), n = normal && read(normal), own = n ? null : guess(a, w, h);
    const paint = (side: Side) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d')!, d = g.createImageData(w, h);
      for (let i = 0, j = 0; i < a.length; i += 4, j += 2) {
        if (!a[i + 3]) continue;
        const flat = n && !n[i + 3], k = 255 * (own ? taken(own[j], own[j + 1], side) : flat ? taken(0, 1, side) : taken(n![i] / 127.5 - 1, n![i + 2] / 127.5 - 1, side));
        d.data[i] = d.data[i + 1] = d.data[i + 2] = k; d.data[i + 3] = a[i + 3];
      }
      g.putImageData(d, 0, 0);
      return c;
    };
    made = [paint(-1), paint(1)];
  } catch { /* (a picture from elsewhere: lit flat) */ }
  if (kept.size > 500) kept.clear();
  kept.set(key, made);
  return made;
}
