/**
 * Draws Bóbr's valley (domain/valley.ts) onto canvases: the far ranges and the landscape from each region's pictures, and a row of the
 * valley's things (its wild flora and what has been built) at one depth. The pen (PenScene) keeps a few such canvases as layers, a little
 * wider than the scene, and paints one again only when the scene has slid past its margin; /build draws its view with the same calls.
 *
 * Everything is fetched as it is first needed: the region pictures, the layout, the catalog and its sprite pages. Whatever is not in yet is
 * left out, and `ready` goes up each time something arrives, so a caller knows to paint again.
 */
import { AtlasManager, type AtlasSprite } from './atlasManager';
import { onFarViews, shownFarView } from '../data/farViews';
import { biomeUrl, floorDetails, loadBiomes, scenery, wrapped, type BiomePage } from '../domain/biomeAtlas';
import { groundAtlas, groundRegions } from '../domain/ground';
import { pondScale, visiblePonds } from '../domain/ponds';
import { loadCatalog, lodUrl, reducedTier, type Catalog, type CatalogEntry } from '../domain/catalog';
import { PATH_ROWS, valeUrls, VALE_REGION_COUNT, VALE_ROWS } from '../domain/vale';
import type { PenPerf } from './penGl';
import { type Cut, reliefOf } from './torchRelief';
import { createLighter } from './catalogLight';
import { ByteLru } from '../domain/byteLru';
import { pondPlants } from '../domain/pondPlants';
import { shoreAnchor, type PondData } from '../domain/pondShore';
import { createPenPlant, type PenPlant } from './penPlants';
import { buildPlacedIndex, buildWildIndex, queryIndex, queryWild, type PlaceIndex, type WildIndex } from '../domain/valleyIndex';
import { penFlag } from './penPerf';
/** the wild flora's spatial index, rebuilt only when the layout changes */
let wildIx: WildIndex | null = null;
/** the valley's picture budget in bytes: 64 MiB, or `?envmb=` (MiB) */
const envBudgetBytes = () => { const v = typeof location === 'undefined' ? NaN : Number(new URLSearchParams(location.search).get('envmb')); return (Number.isFinite(v) && v > 0 ? v : 64) * 1048576; };
let placedIx: PlaceIndex<Built> | null = null;
import type { PenLight } from './penLight';
import { REGION_PW, regionAt, LAND_TILE, VALE_PX_PER_PW, loadValleyLayout, RANGES_TILE, valleyDelta, type Built, type ValleyLayout } from '../domain/valley';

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
  /** A repeating band of ground at one depth, clipped to the region it belongs to. Returns whether its picture was in. */
  ground(g: CanvasRenderingContext2D, s0: number, w: number, ppw: number, y: number, index: number, /** the pen's light (accepted for callers that pass it; the ground tiles are not lit) */ light?: PenLight): boolean;
  /** The region ground-and-path pictures, one per region, 2048 px wide; `scale` canvas pixels a picture pixel. Returns whether every picture needed was in. */
  path(g: CanvasRenderingContext2D, s0: number, w: number, scale?: number): boolean;
  /** whether the last paint of each row drew a sprite with the pen's light (a change of light matters only to such a row) */
  litRows: boolean[];
  /** Draw over existing terrain. The caller clears any dedicated backing canvas. */
  /** `unit`: draw each pond at its own pixels, this many canvas pixels to a picture pixel (the plants on its shore at theirs), instead of filling `ppw` wide and `height` high */
  ponds(g: CanvasRenderingContext2D, s0: number, w: number, ppw: number, top: number, height: number, unit?: number): boolean;
  /** the region pictures along the backdrop: `kind` which plane; `s0` the canvas pixel at its left edge (the plane is VALE_REGION_COUNT tiles round); `buildings` with the villages or without; `scale` canvas pixels a picture pixel (the pen paints at the screen's own pixels, so its scrolling never resamples). Returns whether every picture needed was in. */
  backdrop(g: CanvasRenderingContext2D, kind: 'ranges' | 'land', s0: number, w: number, buildings: boolean, scale?: number): boolean;
  /** the things of one row, around `pos` (pen widths): `ppw` canvas pixels a pen width, `s0` the canvas pixel of the valley's 0 at the left edge (unwrapped, as pos * ppw - …). Returns whether every picture needed was in. */
  row(g: CanvasRenderingContext2D, row: number, pos: number, ppw: number, s0: number, w: number, h: number, built: readonly Built[], opts?: { wild?: boolean; selected?: string | null; /** light the sprites that have normal maps (catalogLight.ts) */ light?: PenLight; /** paint nothing: give each sprite's cut-out, its top left corner and whether it is mirrored (torchRelief.ts); the answer is false if some are still to come */ cuts?: (cut: Cut, x: number, y: number, flip: boolean) => void; /** canvas pixels a sprite pixel (default 1): see `backdrop` */ scale?: number }): boolean;
  /** an entry's sprite page, when it is in */
  page(e: CatalogEntry): HTMLImageElement | null;
  /** an entry's normal map page, when it has one and it is in */
  normalPage(e: CatalogEntry): HTMLImageElement | null;
  /** the things in a row near `pos`, as drawn (for picking one in /build) */
  things(row: number, pos: number, span: number, built: readonly Built[], wild?: boolean): RowThing[];
  destroy(): void;
}

/** a picture on its way: `art` once it can be drawn, `done` also if it never will be */
interface Picture { art(): HTMLImageElement | null; done(): boolean; drop(): void }
/** `then` gets its size in pixels, or 0 if it failed. (A worker has no `Image`: a bitmap there stands in for one, with its size under the same names.) */
function openPicture(url: string, then: (px: number) => void): Picture {
  if (typeof Image === 'undefined') {
    let art: ImageBitmap | null = null, done = false, dropped = false;
    const end = (b: ImageBitmap | null) => {
      if (dropped) { b?.close(); return; }
      art = b && Object.assign(b, { naturalWidth: b.width, naturalHeight: b.height }); done = true;
      then(b ? b.width * b.height : 0);
    };
    fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.blob(); }).then((b) => createImageBitmap(b)).then(end, () => end(null));
    return { art: () => art as unknown as HTMLImageElement | null, done: () => done, drop() { dropped = true; art?.close(); art = null; } };
  }
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => then(img.naturalWidth * img.naturalHeight); img.onerror = () => then(0);
  img.src = url;
  return { art: () => img.complete && img.naturalWidth ? img : null, done: () => img.complete, drop() { img.onload = img.onerror = null; } };
}

export function createValleyPainter(onReady: () => void): ValleyPainter {
  let ready = 0, dead = false;
  const lighter = createLighter();
  let atlas: AtlasManager | null = null, unavailable = false;
  type Item = AtlasSprite & { entry: CatalogEntry; selected: boolean };
  const queue: Item[] = [];
  const bump = () => { if (dead) return; ready++; onReady(); };
  let biomes: BiomePage[] | undefined;
  loadBiomes().then(pages => { biomes = pages; bump(); }, () => { biomes = []; bump(); });
  const images = new Map<string, Picture>();
  // the pictures kept are bounded: the ones unused for longest are let go when over the budget (the browser's own cache serves them again if they are needed)
  const lru = new ByteLru<string>(envBudgetBytes());
  let evictedAt = 0, evictions = 0;
  const image = (url: string): HTMLImageElement | null => {
    const now = performance.now();
    let img = images.get(url);
    if (!img) images.set(url, img = openPicture(url, (px) => { if (px) lru.size(url, px * 4); bump(); }));
    lru.touch(url, now);
    if (now - evictedAt > 1000 && !penFlag('noenvlru')) {   // (`?pen=noenvlru`: the picture cache is not bounded, as before)
      evictedAt = now;
      for (const u of lru.evict(now)) { const old = images.get(u); if (old) { const art = old.art(); if (art) atlas?.drop(art); old.drop(); images.delete(u); evictions++; } }
      const pf = typeof window === 'undefined' ? undefined : (window as { __penPerf?: PenPerf }).__penPerf;
      if (pf) { const v = pf.valley ??= { queries: 0, candidates: 0, returned: 0, sortMs: 0 }; v.imageBytes = lru.bytes; v.imageEvictions = evictions; }
    }
    return img.art();
  };
  // the pond shore's plants (reedmace, iris, lilies): the water's edges from ponds.json, each plant painted once on its own small canvas
    let pondData: PondData | null = null;
  const shorePlants = new Map<string, PenPlant>();
  let plantRetries = 0;
  const drawPondPlants = (g: CanvasRenderingContext2D, pond: { region: number; x: number; y: number; w: number; h: number }, plantScale: number) => {
    if (!pondData) return;
    const sx = pond.w / pondData.size[0], sy = pond.h / pondData.size[1];
    pondPlants(pond.region).forEach((pl, i) => {
      const a = shoreAnchor(pondData!, pond.region, pl.kind, pl.t); if (!a) return;
      const key = `${pond.region}:${i}`;
      let pp = shorePlants.get(key);
      if (!pp) { pp = createPenPlant(document.createElement('canvas'), { species: pl.species, seed: pl.seed, stage: pl.stage, count: pl.count, variant: 0 }); shorePlants.set(key, pp); }
      pp.update();
      if (!pp.version) { if (plantRetries++ < 40) setTimeout(bump, 250); return; }   // (its pictures are not all in yet: paint again shortly)
      const cv = pp.canvas, dw = Math.max(1, Math.round(cv.width * plantScale)), dh = Math.max(1, Math.round(cv.height * plantScale));
      g.drawImage(cv, Math.round(pond.x + a.x * sx - dw / 2), Math.round(pond.y + a.y * sy - dh), dw, dh);
    });
  };
  const p: ValleyPainter = {
    get ready() { return ready; },
    catalog: null, layout: null, litRows: [],
    ground(g, s0, w, ppw, y, index) {   // (light: not used)
      const img = image(groundAtlas);
      if (!img) return false;
      g.imageSmoothingEnabled = false;
      // Each strip is a repeating tile. A tile is turned round by a hash of its number (the strips tile, so a mirror joins without a seam), and
      // each depth starts far from the others, so the same patch does not show again at a regular spacing.
      const hash = (a: number, b: number) => { let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
      const offset = y * 97 + index * 211;
      const band = 0.4 * ppw;   // where one biome's ground gives way to the next: columns are drawn from either, dithered by a hash, like the sky
      const draw = (region: number, x: number, n: number, rows: [number, number] | null) => {
        const [u, v, tw, th] = groundRegions[region].tiles[index].rect;
        const t = s0 + offset + x, k = Math.floor(t / tw), start = t - k * tw, flip = hash(k, index + region * 31) < 0.5;
        n = Math.min(n, tw - start);
        const [r0, r1] = rows ?? [0, th];
        if (flip) { g.save(); g.translate(x + n, 0); g.scale(-1, 1); g.drawImage(img, u + tw - start - n, v + r0, n, r1 - r0, 0, y - th + r0, n, r1 - r0); g.restore(); }
        else g.drawImage(img, u + start, v + r0, n, r1 - r0, x, y - th + r0, n, r1 - r0);
        return { n, th };
      };
      for (let x = 0; x < w;) {
        const pos = (s0 + x) / ppw, at = regionAt(pos), edge = at.across * REGION_PW * ppw, toEnd = REGION_PW * ppw - edge, d = Math.min(edge, toEnd);
        const next = (at.region + 1) % VALE_REGION_COUNT, prev = (at.region + VALE_REGION_COUNT - 1) % VALE_REGION_COUNT;
        if (d >= band / 2) { x += draw(at.region, x, Math.min(w - x, Math.ceil(toEnd - band / 2)), null).n; continue; }
        // in the band: the nearer biome underneath, the other one dithered over it in 2-pixel cells, thicker toward the boundary
        const other = edge < toEnd ? prev : next, chance = 0.5 - d / band, { n, th } = draw(at.region, x, 2, null);
        const cell = Math.floor((s0 + x) / 2);
        for (let r = 0; r < th; r += 2) if (hash(cell * 31 + r, index + 7) < chance) draw(other, x, n, [r, Math.min(th, r + 2)]);
        x += n;
      }
      return true;
    },
    ponds(g, s0, w, ppw, top, height, unit) {
      g.imageSmoothingEnabled = false;
      let complete = true;
      for (const pond of visiblePonds(s0 - w, w * 3, ppw)) image(pond.url);   // (a screen either side is fetched ahead)
      for (const pond of visiblePonds(s0, w, ppw)) {
        const img = image(pond.url);
        if (img && unit) {   // at its own pixels, centred where its region's middle is, standing on the canvas's bottom
          const sc = pondScale(pond.region), pw = Math.round(img.naturalWidth * unit * sc), ph = Math.round(img.naturalHeight * unit * sc);
          const rect = { x: Math.round(pond.x + pond.width / 2 - pw / 2), y: top + height - ph, w: pw, h: ph, region: pond.region };
          g.drawImage(img, rect.x, rect.y, rect.w, rect.h);
          if (pondData && !penFlag('nopondplants')) drawPondPlants(g, rect, unit);
        }
        else if (img) { g.drawImage(img, pond.x, top, pond.width, height); if (pondData && !penFlag('nopondplants')) drawPondPlants(g, { x: pond.x, y: top, w: pond.width, h: height, region: pond.region }, (pond.width / 320) * 0.3); }
        else complete = false;
      }
      return complete;
    },
    path(g, s0, w, scale = 1) {
      const tile = VALE_PX_PER_PW * REGION_PW * scale, h = Math.round(PATH_ROWS * scale);
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, w, g.canvas.height);
      let all = true;
      for (let t = Math.floor(s0 / tile); t * tile < s0 + w; t++) {
        const r = ((t % VALE_REGION_COUNT) + VALE_REGION_COUNT) % VALE_REGION_COUNT, img = image(valeUrls(r).path);
        image(valeUrls((r + 1) % VALE_REGION_COUNT).path);   // (the next picture is fetched ahead)
        if (!img) { all = false; continue; }
        const x0 = Math.round(t * tile), x1 = Math.round((t + 1) * tile);
        if (scale === 1) g.drawImage(img, x0 - s0, 0); else g.drawImage(img, x0 - s0, 0, x1 - x0, h);
      }
      return all;
    },
    backdrop(g, kind, s0, w, buildings, scale = 1) {
      const tile = (kind === 'land' ? LAND_TILE : RANGES_TILE) * scale, h = Math.round(VALE_ROWS * scale);
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, w, g.canvas.height);
      let all = !!biomes;
      for (let t = Math.floor(s0 / tile); t * tile < s0 + w; t++) {
        const mine = shownFarView(((t % VALE_REGION_COUNT) + VALE_REGION_COUNT) % VALE_REGION_COUNT, kind);
        if (mine) { const x = Math.round(t * tile); g.drawImage(mine, x - s0, 0, Math.round((t + 1) * tile) - x, h); continue; }   // (the player's own: nothing is added to it)
        const r = ((t % VALE_REGION_COUNT) + VALE_REGION_COUNT) % VALE_REGION_COUNT, u = valeUrls(r, buildings), img = image(kind === 'land' ? u.land : u.ranges);
        for (const n of [r + 1, r + VALE_REGION_COUNT - 1]) { const nu = valeUrls(n % VALE_REGION_COUNT, buildings); image(kind === 'land' ? nu.land : nu.ranges); }   // (the neighbours' pictures are fetched ahead, so a region's scenery does not pop in as it is reached)
        if (!img) { all = false; continue; }
        const x0 = Math.round(t * tile), x1 = Math.round((t + 1) * tile);   // (whole pixels from the plane's own 0: a tile lands on the same pixels however the canvas is cut)
        const biome = biomes?.[r];
        const details = (layer: 'distant' | 'far') => {
          if (!biome) return;
          const url = biomeUrl(biome), page = image(url);
          if (!page) { if (!images.get(url)?.done()) all = false; return; }
          g.save();
          g.globalAlpha = layer === 'distant' ? .52 : .68;
          for (const { frame, x, y, flip } of scenery(biome, layer)) {
            const [, , sw, sh] = frame.rect;
            const dx = x0 - s0 + Math.round(x * scale), dy = Math.round(y * scale);
            const dw = Math.max(1, Math.round(sw * scale)), dh = Math.max(1, Math.round(sh * scale));
            if (dx >= w || dx + dw <= 0) continue;
            if (flip) { g.save(); g.translate(dx + dw, dy); g.scale(-1, 1); }
            g.drawImage(page, ...frame.rect, flip ? 0 : dx, flip ? 0 : dy, dw, dh);
            if (flip) g.restore();
          }
          g.restore();
        };
        if (kind === 'ranges') details('distant');
        if (scale === 1) g.drawImage(img, x0 - s0, 0); else g.drawImage(img, x0 - s0, 0, x1 - x0, h);
        if (kind === 'land') details('far');
      }
      return all;
    },
    page(e) { const c = p.catalog; return c ? image(c.pages[e.shelf][e.page]) : null; },
    normalPage(e) { const u = p.catalog?.normals[e.shelf][e.page]; return u ? image(u) : null; },
    things(row, pos, span, built, wild = true) {
      const out: RowThing[] = [];
      let cand = 0;
      if (wild && p.layout) {
        const l = p.layout; if (!wildIx || wildIx.items !== l.flora) wildIx = buildWildIndex(l.flora, rowOf, ROWS);
        const hits = queryWild(wildIx, row, pos, span); cand = hits.length;
        for (const i of hits) { const f = l.flora[i]; out.push({ x: pos + valleyDelta(f[0], pos), depth: f[1], entry: f[2], flip: f[3] === 1 }); }
      }
      if (built.length > 24) {   // (a long list: indexed by its identity, which changes with every edit)
        if (!placedIx || placedIx.items !== built) placedIx = buildPlacedIndex(built, rowOf, ROWS);
        const bh = queryIndex(placedIx, row, pos, span); cand += bh.length - built.length;   // (counted below as a full list)
        for (const i of bh) { const b = built[i]; out.push({ x: pos + valleyDelta(b.x, pos), depth: b.depth, entry: b.entry, flip: !!b.flip, id: b.id }); }
      } else for (const b of built) if (rowOf(b.depth) === row && Math.abs(valleyDelta(b.x, pos)) <= span) out.push({ x: pos + valleyDelta(b.x, pos), depth: b.depth, entry: b.entry, flip: !!b.flip, id: b.id });
      const t0 = performance.now(), sorted = out.sort((a, b) => a.depth - b.depth || a.x - b.x);
      const pf = typeof window === 'undefined' ? undefined : (window as { __penPerf?: PenPerf }).__penPerf;
      if (pf) { const v = pf.valley ??= { queries: 0, candidates: 0, returned: 0, sortMs: 0 }; v.queries++; v.candidates += cand + built.length; v.returned += sorted.length; v.sortMs += performance.now() - t0; }
      return sorted;   // (farther first: nearer things are drawn over them)
    },
    row(g, row, pos, ppw, s0, w, h, built, opts = {}) {
      if (!opts.cuts) { g.imageSmoothingEnabled = false; g.clearRect(0, 0, w, h); }
      const c = p.catalog, sc = opts.scale ?? 1;
      if (!c) return false;
      let all = !!p.layout || opts.wild === false, usedLight = false;
      if (opts.wild !== false && (row === 0 || row === 3)) {
        if (!biomes) all = false;
        for (let n = Math.floor(s0 / ppw); n * ppw < s0 + w; n++) {
          const biome = biomes?.[Math.floor(wrapped(n) / REGION_PW)];
          if (!biome) continue;
          const details = floorDetails(biome, n, row);
          if (!details.length) continue;
          const url = biomeUrl(biome), page = image(url);
          if (!page) { if (!images.get(url)?.done()) all = false; continue; }
          const nmUrl = biomeUrl(biome, true), normal = opts.light || opts.cuts ? image(nmUrl) : null;
          if (!normal && images.get(nmUrl)?.done() === false) all = false;
          for (const { frame, x: left, y: top, flip } of details) {
            const source = c.byId.get(frame.id);
            if (!source) continue;
            const [u,v,sw,sh] = frame.rect;
            const x = Math.round(n * ppw - s0 + left * ppw / VALE_PX_PER_PW), y = h - 1 + Math.round(top * sc);
            const dw = Math.max(1, Math.round(sw * sc)), dh = Math.max(1, Math.round(sh * sc));
            if (x >= w || x + dw <= 0 || y >= h || y + dh <= 0) continue;
            const nm = frame.normal ? normal : null, id = biome.id + '/' + frame.id;
            if (opts.cuts) {
              const cut = reliefOf(id + (nm ? '/n' : ''), page, nm, frame.rect);
              if (cut) opts.cuts(cut, x, y, flip); else all = false;
            } else {
              if (nm && opts.light) usedLight = true;
              const entry = { ...source, id, rect: frame.rect, pivot: frame.pivot };
              queue.push({ page, normal: nm, entry, u, v, sw, sh, x, y, w: dw, h: dh, flip, selected: false });
            }
          }
        }
      }
      const hasGround = queue.length > 0;
      for (const t of p.things(row, pos, (w / ppw) + 1, built, opts.wild ?? true)) {
        const e = c.byId.get(t.entry); if (!e) continue;
        const [sx, sy, sw, sh] = e.rect, [px, py] = e.pivot;
        const fx = Math.round(t.x * ppw - s0), fy = h - 1 - Math.round((1 - Math.min(1, t.depth * ROWS - row)) * 6 * sc);   // (its foot: a little higher the farther back it is in its row)
        const dw = Math.max(1, Math.round(sw * sc)), dh = Math.max(1, Math.round(sh * sc));
        const x = fx - Math.round((t.flip ? sw - 1 - px : px) * sc), y = fy - Math.round(py * sc);
        if (x >= w || x + dw <= 0 || y >= h || y + dh <= 0) continue;
        const tier = reducedTier(e, sc);
        const frame = tier && e[tier];
        const url = frame && p.catalog && tier ? lodUrl(p.catalog, e, tier, frame) : null;
        const small = url ? image(url) : null;
        if (url && !small && !images.get(url)?.done()) { all = false; continue; }
        const img = small ?? p.page(e);
        if (!img) { all = false; continue; }
        const nm = !small && (opts.light || opts.cuts) ? p.normalPage(e) : null;
        if (!nm && !small && (opts.light || opts.cuts) && c.normals[e.shelf]?.[e.page]) all = false;   // (drawn unlit until its normal map is in)
        const [, u, v, rw, rh] = small && frame ? frame : [0, sx, sy, sw, sh];
        if (opts.cuts) {
          const cut = reliefOf(e.id + '|' + (small ? tier : nm ? 'n' : ''), img, nm, [u, v, rw, rh]);
          if (cut) opts.cuts(cut, x, y, !!t.flip); else all = false;
          continue;
        }
        if (nm && opts.light) usedLight = true;
        queue.push({ page: img, normal: nm, entry: e, u, v, sw: rw, sh: rh, x, y, w: dw, h: dh, flip: !!t.flip, selected: !!opts.selected && t.id === opts.selected });
      }
      // A selection stroke sits between sprites in depth order. Keep that row
      // and small rows on Canvas, avoiding a second surface for a few blits.
      let painted = false;
      if (queue.length >= (hasGround ? 12 : 24) && !unavailable && !queue.some(s => s.selected)) {
        try {
          atlas ??= new AtlasManager(Math.min(envBudgetBytes(), 32 * 1048576));
          painted = atlas.paint(g, queue, w, h, opts.light);
        } catch {
          atlas?.destroy();
          atlas = null;
          unavailable = true;
        }
      }
      if (!painted) for (const s of queue) {
        const { entry, page, normal, x, y, w: dw, h: dh, flip } = s;
        const lit = normal && opts.light && lighter.lit(entry, page, normal, opts.light, flip);
        if (lit) g.drawImage(lit, 0, 0, s.sw, s.sh, x, y, dw, dh);
        else {
          if (flip) { g.save(); g.translate(x + dw, y); g.scale(-1, 1); }
          g.drawImage(page, s.u, s.v, s.sw, s.sh, flip ? 0 : x, flip ? 0 : y, dw, dh);
          if (flip) g.restore();
        }
        if (s.selected) { g.strokeStyle = '#ffe14a'; g.lineWidth = 1; g.strokeRect(x - 0.5, y - 0.5, dw + 1, dh + 1); }
      }
      queue.length = 0;
      if (!opts.cuts) p.litRows[row] = usedLight || (!!opts.light && !all);   // (an incomplete paint may still turn out lit)
      return all;
    },
    destroy() { dead = true; noViews(); atlas?.destroy(); shorePlants.clear(); images.forEach((_, u) => lru.delete(u)); lighter.clear(); images.forEach(i => i.drop()); images.clear(); },
  };
  const noViews = onFarViews(bump);
  loadCatalog().then(c => { p.catalog = c; bump(); }).catch(() => {});
  fetch('/assets/ponds/ponds.json').then(r => r.json()).then((d: PondData) => { pondData = d; bump(); }).catch(() => {});
  loadValleyLayout().then(l => { p.layout = l; bump(); }).catch(() => {});
  return p;
}
