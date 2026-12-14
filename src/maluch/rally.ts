/** Shared pre-lit sprites, packed surface maps and emission masks. */
import materials from './materials.json';
import atlas from './rally.atlas.json';
import glowRuns from './glowRuns.json';
import { MaterialSheet, type Shade } from './lighting';

export type Frame = readonly [x: number, y: number, w: number, h: number, px: number, py: number, group: string];
const FRAMES = atlas.sprites as unknown as Record<string, Frame>;
export const frameOf = (id: string): Frame | undefined => FRAMES[id];

export class Rally {
  private lit?: HTMLImageElement;
  private near?: MaterialSheet;
  private far?: MaterialSheet;
  private cuts = new Map<string, HTMLCanvasElement | null>();
  private glows = new Map<string, HTMLCanvasElement | null>();
  readonly listeners = new Set<() => void>();
  load(lite: boolean) {
    const load = (name: string) => {
      const img = new Image();
      img.onload = () => this.listeners.forEach(f => f());
      img.src = `${import.meta.env.BASE_URL}assets/maluch/rally/${name}.png`;
      return img;
    };
    this.lit ??= load('atlas_lit');
    this.near ??= new MaterialSheet(load('materials_near'), materials.near);
    if (!lite) this.far ??= new MaterialSheet(load('materials_far'), materials.far);
  }
  get ready() { return !!this.lit?.complete && this.lit.naturalWidth > 0; }
  /** The finished picture of a sprite. */
  cut(id: string): HTMLCanvasElement | null {
    const f = FRAMES[id];
    if (!f || !this.ready) return null;
    let c = this.cuts.get(id);
    if (c === undefined) {
      c = document.createElement('canvas'); c.width = f[2]; c.height = f[3];
      c.getContext('2d')!.drawImage(this.lit!, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
      this.cuts.set(id, c);
    }
    return c;
  }
  /** Phones also use the near materials. The large village, trees and distant
   * scenery remain pre-lit on phones even after a desktop preview. */
  shaded(id: string, s: Shade, lite = false): HTMLCanvasElement | null {
    if (!this.ready) return null;
    const sheet = id in materials.near ? this.near : !lite ? this.far : undefined;
    return sheet?.shaded(id, s, true) ?? null;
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
