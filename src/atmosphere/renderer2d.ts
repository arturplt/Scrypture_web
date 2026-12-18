/**
 * The Canvas2D fallback: the same instance records drawn with drawImage from atlas rectangles. Integer destinations, integer scale, smoothing off.
 * No per-pixel lighting: each sprite is lit as a whole (its tint), and the reveal is a few stepped opacities, not a mask.
 */
import type { CloudAtlas } from './atlas';
import { STRIDE, type CloudDrawer, type DrawParams, type InstanceBuffer } from './instances';

export class Cloud2D implements CloudDrawer {
  readonly kind = '2d' as const;
  readonly stats = { drawCalls: 0, textureBytes: 0, uploads: 0 };
  private g: CanvasRenderingContext2D; private tint: HTMLCanvasElement; private tg: CanvasRenderingContext2D;
  constructor(readonly canvas: HTMLCanvasElement, private atlas: CloudAtlas) {
    this.g = canvas.getContext('2d')!; this.g.imageSmoothingEnabled = false;
    this.tint = document.createElement('canvas'); this.tg = this.tint.getContext('2d')!;
    this.stats.textureBytes = atlas.color.width * atlas.color.height * 4;
  }
  resize(w: number, h: number) { if (this.canvas.width !== w) this.canvas.width = w; if (this.canvas.height !== h) this.canvas.height = h; this.g.imageSmoothingEnabled = false; }

  draw(buf: InstanceBuffer, p: DrawParams) {
    const g = this.g, d = buf.data, img = this.atlas.color; g.clearRect(0, 0, p.width, p.height); this.stats.drawCalls = 0;
    const tg = this.tg;
    for (let i = 0; i < buf.count; i++) {
      const o = i * STRIDE, sc = Math.abs(d[o + 2]) * p.pxScale, flip = d[o + 2] < 0, reveal = d[o + 3];
      const rw = d[o + 6], rh = d[o + 7], w = rw * sc, h = rh * sc;
      const px = flip ? rw - d[o + 8] : d[o + 8], x = Math.round(d[o] - px * sc), y = Math.round(d[o + 1] - d[o + 9] * sc);
      if (x > p.width || y > p.height || x + w < 0 || y + h < 0) continue;
      const a = d[o + 10] * (reveal >= 0.999 ? 1 : Math.ceil(reveal * 4) / 4);   // (stepped opacity while forming and dissolving)
      if (a <= 0) continue;
      // light the sprite as a whole: draw it into a scratch canvas, multiply by its tint, fade towards the haze colour, then place it
      if (this.tint.width < rw || this.tint.height < rh) { this.tint.width = Math.max(this.tint.width, rw); this.tint.height = Math.max(this.tint.height, rh); tg.imageSmoothingEnabled = false; }
      tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, rw, rh); tg.drawImage(img, d[o + 4], d[o + 5], rw, rh, 0, 0, rw, rh);
      tg.globalCompositeOperation = 'multiply'; tg.fillStyle = `rgb(${Math.min(255, d[o + 12] * 255) | 0},${Math.min(255, d[o + 13] * 255) | 0},${Math.min(255, d[o + 14] * 255) | 0})`; tg.fillRect(0, 0, rw, rh);
      tg.globalCompositeOperation = 'destination-in'; tg.drawImage(img, d[o + 4], d[o + 5], rw, rh, 0, 0, rw, rh);   // (the multiply must not fill the transparent pixels)
      const haze = d[o + 16];
      if (haze > 0.01) { tg.globalCompositeOperation = 'source-atop'; tg.globalAlpha = haze * 0.7; tg.fillStyle = `rgb(${p.haze[0] * 255 | 0},${p.haze[1] * 255 | 0},${p.haze[2] * 255 | 0})`; tg.fillRect(0, 0, rw, rh); tg.globalAlpha = 1; }
      g.globalAlpha = a;
      if (flip) { g.save(); g.translate(x + w, y); g.scale(-1, 1); g.drawImage(this.tint, 0, 0, rw, rh, 0, 0, w, h); g.restore(); } else g.drawImage(this.tint, 0, 0, rw, rh, x, y, w, h);
      this.stats.drawCalls++;
    }
    g.globalAlpha = 1;
    // a flash washes the whole sky a little
    if (p.light.flash > 0.02) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(220,235,255,${p.light.flash * 0.45})`; g.fillRect(0, 0, p.width, p.height); g.globalCompositeOperation = 'source-over'; }
  }
  destroy() { /* nothing held */ }
}
