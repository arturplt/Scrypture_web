/**
 * Rain and snow as a screen effect, kept apart from the cloud artwork: pixel streaks and flakes seeded per slot and drawn with whole-pixel
 * rectangles on a Canvas2D overlay. How much falls comes from the atmosphere (where a precipitating cloud is), not from this file.
 */
import { hash01 } from './rng';

export interface PrecipFrame { width: number; height: number; /** device px per source px */ px: number; /** 0..1 */ rain: number; snow: boolean; wind: number; t: number; night: number; /** y of the top of the ground band (device px): drops end here */ ground: number }
const MAX = 260;

export class PrecipFx {
  private g: CanvasRenderingContext2D; private lastN = 0;
  constructor(readonly canvas: HTMLCanvasElement) { this.g = canvas.getContext('2d')!; this.g.imageSmoothingEnabled = false; }
  resize(w: number, h: number) { if (this.canvas.width !== w) this.canvas.width = w; if (this.canvas.height !== h) this.canvas.height = h; }
  draw(f: PrecipFrame) {
    const n = Math.round(MAX * Math.min(1, f.rain) * Math.min(1, f.width / 900 + 0.35));
    if (n === 0 && this.lastN === 0) return;
    this.lastN = n; this.g.clearRect(0, 0, f.width, f.height);
    paintPrecip(this.g, f, n);
  }
}

/** Paints one frame of rain or snow into any 2D context (the pen's own canvas, or an overlay). */
export function paintPrecip(g: CanvasRenderingContext2D, f: PrecipFrame, n = Math.round(MAX * Math.min(1, f.rain) * Math.min(1, f.width / 900 + 0.35))) {
  {
    if (n === 0) return;
    const px = Math.max(1, f.px), span = f.ground > 0 ? f.ground : f.height;
    if (f.snow) {
      g.fillStyle = f.night > 0.5 ? 'rgba(200,215,255,0.85)' : 'rgba(255,255,255,0.95)';
      for (let i = 0; i < n; i++) {
        const sp = 0.05 + hash01(i, 1) * 0.06, ph = (f.t * sp + hash01(i, 2)) % 1, sway = Math.sin(f.t * 0.9 + i) * 6 * px;
        const x = Math.floor(((hash01(i, 3) * f.width + sway + f.wind * ph * 40 * px) % f.width + f.width) % f.width / px) * px, y = Math.floor(ph * span / px) * px;
        const s = hash01(i, 4) < 0.25 ? 2 : 1; g.fillRect(x, y, px * s, px * s);
      }
    } else {
      g.fillStyle = f.night > 0.5 ? 'rgba(150,175,230,0.55)' : 'rgba(175,200,235,0.6)';
      for (let i = 0; i < n; i++) {
        const sp = 0.7 + hash01(i, 1) * 0.5, ph = (f.t * sp + hash01(i, 2)) % 1, len = (2 + Math.floor(hash01(i, 5) * 3)) * px;
        const x = Math.floor(((hash01(i, 3) * f.width + f.wind * ph * 60 * px) % f.width + f.width) % f.width / px) * px, y = Math.floor(ph * (span - len) / px) * px;
        g.fillRect(x, y, px, len);
      }
    }
  }
}
