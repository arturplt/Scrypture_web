/**
 * The lit cloud sprites on one small sheet, for a scene that draws the sky into a canvas of its own (the native pen). Lighting a cloud needs the
 * WebGL renderer, but taking a whole sky off the graphics card several times a second is very slow (60 ms a time in a browser that draws its
 * canvases without one). A cloud looks the same wherever it is, so each is lit once, copied over once with the others, and then only moved about.
 */
import { InstanceBuffer, STRIDE, type CloudDrawer, type DrawParams } from './instances';

export const SHEET_W = 1024;
const GAP = 1, SOON = 250, LATER = 1500;

/** What a sprite's picture depends on, besides the light of the sky: not where it is. Steps too small to see are left out. */
export function lookOf(d: Float32Array, o: number): string {
  const q = (v: number, n: number) => Math.round(v * n);
  const reveal = d[o + 3] >= .999 ? 16 : Math.max(0, Math.min(15, q(d[o + 3], 16)));
  return [d[o + 4], d[o + 5], d[o + 2] < 0 ? 1 : 0, reveal, reveal < 16 ? d[o + 17] : 0, q(d[o + 10], 20), q(d[o + 12], 24), q(d[o + 13], 24), q(d[o + 14], 24), q(d[o + 16], 20)].join();
}
/** The same for the light every sprite shares. */
export function lightOf(p: DrawParams): string {
  const l = p.light, q = (v: number) => Math.round(v * 16);
  return [...l.sunDir, l.sunK, ...l.moonDir, l.moonK, l.rimK, l.flash, ...p.haze, ...l.sunCol, ...l.moonCol, ...l.rimCol].map(q).concat(l.bands, p.view, +p.normals, +p.height3d).join();
}

interface Slot { x: number; y: number; w: number; h: number }
/** Rows of places for sprites of these sizes, the tallest first: where each goes, and the height of it all. */
export function pack(sizes: readonly { w: number; h: number }[], width = SHEET_W): { slots: Slot[]; height: number } {
  const slots: Slot[] = new Array(sizes.length); let x = 0, y = 0, row = 0;
  for (const i of sizes.map((_, k) => k).sort((a, b) => sizes[b].h - sizes[a].h || a - b)) {
    const { w, h } = sizes[i];
    if (x + w > width) { x = 0; y += row + GAP; row = 0; }
    slots[i] = { x, y, w, h }; x += w + GAP; row = Math.max(row, h);
  }
  return { slots, height: y + row };
}

export class SpriteSheet {
  /** how many times it has been painted (for tests and tools) */ painted = 0;
  private slots = new Map<string, Slot>(); private own = new Map<number, string>(); private light = ''; private at = -Infinity;
  private readonly sheet = document.createElement('canvas'); private readonly sg = this.sheet.getContext('2d')!;
  private placed: { slot: Slot; x: number; y: number }[] = [];
  private readonly buf: InstanceBuffer;
  /** `source`: the canvas `drawer` paints on */
  constructor(private readonly drawer: CloudDrawer, private readonly source: HTMLCanvasElement, capacity = 192) { this.buf = new InstanceBuffer(capacity); }

  /** Takes the sprites of this step. `ids`: which sprite each is, from one step to the next. */
  update(buf: InstanceBuffer, ids: (k: number) => number, p: DrawParams, now: number) {
    const looks: string[] = [], light = lightOf(p);
    let fresh = false, changed = light !== this.light;
    for (let k = 0; k < buf.count; k++) {
      const look = lookOf(buf.data, k * STRIDE); looks.push(look);
      if (this.slots.has(look)) continue;
      changed = true;
      if (!this.slots.has(this.own.get(ids(k)) ?? '')) fresh = true;   // (one not seen before; the others can keep their last picture a moment)
    }
    const since = now - this.at;
    if (changed && (p.light.flash > .02 || since >= LATER || fresh && since >= SOON)) { this.paint(buf, looks, p); this.light = light; this.at = now; }
    const own = new Map<number, string>(); this.placed.length = 0;
    for (let k = 0; k < buf.count; k++) {
      const id = ids(k), look = this.slots.has(looks[k]) ? looks[k] : this.own.get(id), slot = look !== undefined ? this.slots.get(look) : undefined;
      if (!slot) continue;
      const d = buf.data, o = k * STRIDE;
      own.set(id, look!); this.placed.push({ slot, x: d[o] - (d[o + 2] < 0 ? slot.w - d[o + 8] : d[o + 8]), y: d[o + 1] - d[o + 9] });
    }
    this.own = own;
  }

  private paint(buf: InstanceBuffer, looks: readonly string[], p: DrawParams) {
    const first = new Map<string, number>(); looks.forEach((l, k) => { if (!first.has(l)) first.set(l, k); });
    const all = [...first], d = buf.data, { slots, height } = pack(all.map(([, k]) => ({ w: d[k * STRIDE + 6], h: d[k * STRIDE + 7] })));
    this.slots.clear(); this.buf.clear(); this.painted++;
    if (!all.length) return;
    const h = Math.ceil(height / 64) * 64;
    all.forEach(([look, k], i) => {
      const o = k * STRIDE, to = i * STRIDE, s = slots[i], out = this.buf.data;
      this.slots.set(look, s); out.set(d.subarray(o, o + STRIDE), to);
      out[to] = s.x + (d[o + 2] < 0 ? s.w - d[o + 8] : d[o + 8]); out[to + 1] = s.y + d[o + 9]; this.buf.count = i + 1;
    });
    this.drawer.resize(SHEET_W, h); this.drawer.draw(this.buf, { ...p, width: SHEET_W, height: h });
    if (this.sheet.width !== SHEET_W || this.sheet.height !== h) { this.sheet.width = SHEET_W; this.sheet.height = h; } else this.sg.clearRect(0, 0, SHEET_W, h);
    this.sg.drawImage(this.source, 0, 0);
  }

  /** Puts the sprites of the last step into `g`, as far down as `bottom`. */
  draw(g: CanvasRenderingContext2D, bottom: number) {
    for (const { slot: s, x, y } of this.placed) { const h = Math.min(s.h, bottom - y); if (h > 0) g.drawImage(this.sheet, s.x, s.y, s.w, h, x, y, s.w, h); }
  }
}
