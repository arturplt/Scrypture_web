/**
 * The per-sprite record both renderers read. Five vec4s a sprite (20 floats), in one reusable Float32Array: nothing is allocated per frame.
 *   i0  x, y (device pixels, integers: where the sprite's pivot lands), scale (integer, negative = mirrored), reveal 0..1
 *   i1  atlas rectangle x, y, w, h
 *   i2  pivot x, pivot y, opacity, family index
 *   i3  tint r, g, b (the light on this sprite), optical density
 *   i4  haze 0..1 (towards the horizon colour), seed (low bits), lighting strength 0..1, flags
 */
export const STRIDE = 20;
export class InstanceBuffer {
  data: Float32Array; count = 0; readonly cap: number;
  /** which simulation record each instance came from (for the debug views; filled by the scene's builder) */ rec: Int32Array;
  constructor(cap: number) { this.cap = cap; this.data = new Float32Array(cap * STRIDE); this.rec = new Int32Array(cap); }
  clear() { this.count = 0; }
  /** Appends one sprite; returns false when full. */
  push(x: number, y: number, scale: number, reveal: number, rx: number, ry: number, rw: number, rh: number, px: number, py: number, opacity: number, fam: number,
    tr: number, tg: number, tb: number, density: number, haze: number, seed: number, light: number, flags: number): boolean {
    if (this.count >= this.cap) return false;
    const d = this.data, o = this.count++ * STRIDE;
    d[o] = x; d[o + 1] = y; d[o + 2] = scale; d[o + 3] = reveal; d[o + 4] = rx; d[o + 5] = ry; d[o + 6] = rw; d[o + 7] = rh; d[o + 8] = px; d[o + 9] = py; d[o + 10] = opacity; d[o + 11] = fam;
    d[o + 12] = tr; d[o + 13] = tg; d[o + 14] = tb; d[o + 15] = density; d[o + 16] = haze; d[o + 17] = seed; d[o + 18] = light; d[o + 19] = flags;
    return true;
  }
}
export const FLAG_PRECIP = 1;

/** What a renderer needs besides the sprites. */
export interface DrawParams {
  /** canvas size in device pixels */ width: number; height: number;
  /** device pixels per source pixel: a whole number, always */ pxScale: number;
  light: import('./lighting').LightState;
  /** the horizon colour the far clouds fade towards (0..1 rgb) */ haze: readonly [number, number, number];
  normals: boolean; height3d: boolean;
  /** 0 final, 1 colour, 2 normals, 3 height, 4 lighting only, 5 family colours */ view: number;
}
export interface CloudDrawer {
  readonly kind: 'webgl2' | '2d';
  resize(w: number, h: number): void;
  draw(buf: InstanceBuffer, p: DrawParams): void;
  /** counters for the inspector */ readonly stats: { drawCalls: number; textureBytes: number; uploads: number };
  destroy(): void;
}
