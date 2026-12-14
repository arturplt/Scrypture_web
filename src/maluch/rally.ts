/** The Mototeka track pack: one atlas of lit, colour, normal and emission pictures, cut into sprites by name. */
import atlas from './rally.atlas.json';
import glowRuns from './glowRuns.json';
import { buildLitRegion, shade, type LitMap, type Shade } from './lighting';

export type Frame = readonly [x: number, y: number, w: number, h: number, px: number, py: number, group: string];
const FRAMES = atlas.sprites as unknown as Record<string, Frame>;
export const frameOf = (id: string): Frame | undefined => FRAMES[id];

export class Rally {
  private images: Partial<Record<'lit' | 'albedo' | 'normal', HTMLImageElement>> = {};
  private data = new Map<string, ImageData>();
  private cuts = new Map<string, HTMLCanvasElement | null>();
  private maps = new Map<string, LitMap>();
  private glows = new Map<string, HTMLCanvasElement | null>();
  readonly listeners = new Set<() => void>();
  /** The finished pictures come first; the colour and normal pictures, only for lighting, follow unless this is a light drawing. The lights are a small table, not a picture. */
  load(lite: boolean) {
    const load = (n: 'lit' | 'albedo' | 'normal') => { const i = new Image(); i.onload = () => this.listeners.forEach(f => f()); i.src = `${import.meta.env.BASE_URL}assets/maluch/rally/atlas_${n}.png`; return i; };
    this.images.lit ??= load('lit');
    if (!lite) { this.images.albedo ??= load('albedo'); this.images.normal ??= load('normal'); }
  }
  private has(kind: 'lit' | 'albedo' | 'normal') { const i = this.images[kind]; return !!i && i.complete && i.naturalWidth > 0; }
  get ready() { return this.has('lit'); }
  private read(kind: 'albedo' | 'normal'): ImageData {
    let d = this.data.get(kind);
    if (!d) {
      const img = this.images[kind]!, c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
      const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0);
      this.data.set(kind, d = x.getImageData(0, 0, c.width, c.height));
    }
    return d;
  }
  /** The finished picture of a sprite. */
  cut(id: string): HTMLCanvasElement | null {
    const f = FRAMES[id];
    if (!f || !this.ready) return null;
    let c = this.cuts.get(id);
    if (c === undefined) {
      c = document.createElement('canvas'); c.width = f[2]; c.height = f[3];
      c.getContext('2d')!.drawImage(this.images.lit!, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
      this.cuts.set(id, c);
    }
    return c;
  }
  /** The sprite lit from its normal map, or as finished while the maps are not there. */
  shaded(id: string, s: Shade): HTMLCanvasElement | null {
    const f = FRAMES[id];
    if (!f || !this.ready || !this.has('albedo') || !this.has('normal')) return null;
    let m = this.maps.get(id);
    if (m === undefined) this.maps.set(id, m = buildLitRegion(this.read('albedo'), this.read('normal'), f[0], f[1], f[2], f[3]));
    return shade(m, s, true);
  }
  /** Its lights (the emission map: warm windows and lamps, red and green signals) as a picture to add over the night. */
  glow(id: string): HTMLCanvasElement | null {
    const f = FRAMES[id];
    if (!f || !this.ready) return null;
    let g = this.glows.get(id);
    if (g === undefined) {
      const runs = (glowRuns as Record<string, number[]>)[id];
      if (!runs) this.glows.set(id, g = null);
      else {
        const c = document.createElement('canvas'); c.width = f[2]; c.height = f[3];
        const x = c.getContext('2d')!, out = x.createImageData(f[2], f[3]), PALETTE = [[255, 214, 120], [255, 52, 30], [70, 255, 130]];
        for (let i = 0; i < runs.length; i += 4) {
          const [cr, cg, cb] = PALETTE[runs[i + 2]];
          for (let p = runs[i]; p < runs[i] + runs[i + 1]; p++) { const d = p * 4; out.data[d] = cr; out.data[d + 1] = cg; out.data[d + 2] = cb; out.data[d + 3] = runs[i + 3]; }
        }
        x.putImageData(out, 0, 0);
        this.glows.set(id, g = c);
      }
    }
    return g;
  }
}
let shared: Rally | undefined;
/** One atlas for the whole page. */
export function sharedRally(onLoad: (() => void) | null, lite = false): Rally {
  shared ??= new Rally();
  shared.load(lite);
  if (onLoad) shared.listeners.add(onLoad);
  return shared;
}
