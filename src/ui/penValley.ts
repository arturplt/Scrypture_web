/**
 * Draws Bóbr's valley (domain/valley.ts) onto canvases: the far ranges and the landscape from each region's pictures, and a row of the
 * valley's things (its wild flora and what has been built) at one depth. The pen (PenScene) keeps a few such canvases as layers, a little
 * wider than the scene, and paints one again only when the scene has slid past its margin; /build draws its view with the same calls.
 *
 * Everything is fetched as it is first needed: the region pictures, the layout, the catalog and its sprite pages. Whatever is not in yet is
 * left out, and `ready` goes up each time something arrives, so a caller knows to paint again.
 */
import { loadCatalog, type Catalog, type CatalogEntry } from '../domain/catalog';
import { valeUrls, VALE_REGION_COUNT, VALE_ROWS } from '../domain/vale';
import { createLighter } from './catalogLight';
import type { PenLight } from './penLight';
import { LAND_TILE, loadValleyLayout, RANGES_TILE, valleyDelta, type Built, type ValleyLayout } from '../domain/valley';

/** how tall a row's canvas is, in its pixels (a sprite's own pixels): the tallest things are about this tall */
export const ROW_H = 200;
/** a thing stands in row `rowOf(depth)`: the valley's depth (0 far .. 1 near) cut in four */
export const ROWS = 4;
export const rowOf = (depth: number) => Math.min(ROWS - 1, Math.max(0, Math.floor(depth * ROWS)));

/** one thing to draw in a row: where along the valley (pen widths), how far forward (0..1), which entry, mirrored */
export interface RowThing { x: number; depth: number; entry: string; flip: boolean; /** something built (the /build view outlines the chosen one) */ id?: string }

export interface ValleyPainter {
  /** goes up each time a picture, the layout or the catalog arrives */
  readonly ready: number;
  catalog: Catalog | null;
  layout: ValleyLayout | null;
  /** the region pictures along the backdrop: `kind` which plane; `s0` the plane's own pixel at the canvas's left edge (the plane is VALE_REGION_COUNT tiles round); `buildings` with the villages or without. Returns whether every picture needed was in. */
  backdrop(g: CanvasRenderingContext2D, kind: 'ranges' | 'land', s0: number, w: number, buildings: boolean): boolean;
  /** the things of one row, around `pos` (pen widths): `ppw` canvas pixels a pen width, `s0` the canvas pixel of the valley's 0 at the left edge (unwrapped, as pos * ppw - …). Returns whether every picture needed was in. */
  row(g: CanvasRenderingContext2D, row: number, pos: number, ppw: number, s0: number, w: number, h: number, built: readonly Built[], opts?: { wild?: boolean; selected?: string | null; /** light the sprites that have normal maps (catalogLight.ts) */ light?: PenLight }): boolean;
  /** an entry's sprite page, when it is in */
  page(e: CatalogEntry): HTMLImageElement | null;
  /** an entry's normal map page, when it has one and it is in */
  normalPage(e: CatalogEntry): HTMLImageElement | null;
  /** the things in a row near `pos`, as drawn (for picking one in /build) */
  things(row: number, pos: number, span: number, built: readonly Built[], wild?: boolean): RowThing[];
  destroy(): void;
}

export function createValleyPainter(onReady: () => void): ValleyPainter {
  let ready = 0, dead = false;
  const lighter = createLighter();
  const bump = () => { if (dead) return; ready++; onReady(); };
  const images = new Map<string, HTMLImageElement>();
  const image = (url: string): HTMLImageElement | null => {
    let img = images.get(url);
    if (!img) {
      img = new Image(); img.decoding = 'async';
      img.onload = bump; img.onerror = () => { /* (it stays out: the rest is drawn) */ };
      img.src = url; images.set(url, img);
    }
    return img.complete && img.naturalWidth ? img : null;
  };
  const p: ValleyPainter = {
    get ready() { return ready; },
    catalog: null, layout: null,
    backdrop(g, kind, s0, w, buildings) {
      const tile = kind === 'land' ? LAND_TILE : RANGES_TILE;
      g.clearRect(0, 0, w, VALE_ROWS);
      let all = true;
      for (let t = Math.floor(s0 / tile); t * tile < s0 + w; t++) {
        const r = ((t % VALE_REGION_COUNT) + VALE_REGION_COUNT) % VALE_REGION_COUNT, u = valeUrls(r, buildings), img = image(kind === 'land' ? u.land : u.ranges);
        if (!img) { all = false; continue; }
        g.drawImage(img, t * tile - s0, 0);
      }
      return all;
    },
    page(e) { const c = p.catalog; return c ? image(c.pages[e.shelf][e.page]) : null; },
    normalPage(e) { const u = p.catalog?.normals[e.shelf][e.page]; return u ? image(u) : null; },
    things(row, pos, span, built, wild = true) {
      const out: RowThing[] = [];
      if (wild && p.layout) for (const f of p.layout.flora) if (rowOf(f[1]) === row && Math.abs(valleyDelta(f[0], pos)) <= span) out.push({ x: pos + valleyDelta(f[0], pos), depth: f[1], entry: f[2], flip: f[3] === 1 });
      for (const b of built) if (rowOf(b.depth) === row && Math.abs(valleyDelta(b.x, pos)) <= span) out.push({ x: pos + valleyDelta(b.x, pos), depth: b.depth, entry: b.entry, flip: !!b.flip, id: b.id });
      return out.sort((a, b) => a.depth - b.depth || a.x - b.x);   // (farther first: nearer things are drawn over them)
    },
    row(g, row, pos, ppw, s0, w, h, built, opts = {}) {
      g.clearRect(0, 0, w, h);
      const c = p.catalog;
      if (!c) return false;
      let all = !!p.layout || opts.wild === false;
      for (const t of p.things(row, pos, (w / ppw) + 1, built, opts.wild ?? true)) {
        const e = c.byId.get(t.entry); if (!e) continue;
        const img = p.page(e); if (!img) { all = false; continue; }
        const [sx, sy, sw, sh] = e.rect, [px, py] = e.pivot;
        const fx = Math.round(t.x * ppw - s0), fy = h - 1 - Math.round((1 - Math.min(1, t.depth * ROWS - row)) * 6);   // (its foot: a little higher the farther back it is in its row)
        const x = t.flip ? fx - (sw - 1 - px) : fx - px, y = fy - py;
        if (x > w || x + sw < 0) continue;
        const nm = opts.light ? p.normalPage(e) : null, lit = nm && opts.light ? lighter.lit(e, img, nm, opts.light, t.flip) : null;
        if (lit) g.drawImage(lit, x, y);
        else if (t.flip) { g.save(); g.translate(x + sw, y); g.scale(-1, 1); g.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh); g.restore(); } else g.drawImage(img, sx, sy, sw, sh, x, y, sw, sh);
        if (opts.selected && t.id === opts.selected) { g.strokeStyle = '#ffe14a'; g.lineWidth = 1; g.strokeRect(x - 0.5, y - 0.5, sw + 1, sh + 1); }
      }
      return all;
    },
    destroy() { dead = true; lighter.clear(); images.forEach(i => { i.onload = i.onerror = null; }); images.clear(); },
  };
  loadCatalog().then(c => { p.catalog = c; bump(); }).catch(() => {});
  loadValleyLayout().then(l => { p.layout = l; bump(); }).catch(() => {});
  return p;
}
