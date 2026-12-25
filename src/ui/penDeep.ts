/**
 * The deep earth in the pen, from the soil's floor (768 pixels down) to the planet's middle. The rock comes in squares that workers paint as the
 * view nears them (penDeepRock.ts), of which only so many are kept; the mantle and the core are drawn here, for the place in view
 * (penDeepCore.ts). Nothing is loaded or made until the view first goes underground.
 */
import { CENTRE, CHUNKS, CURVE, hash, LAYERS, layerAt, LOOP, rockTo, SOIL_END } from '../domain/penDeep';
import { anyCanvas, anyPicture } from './anyCanvas';
import { CORE_TOP, type CoreMap, coreMap, createCore, DISCS, spun } from './penDeepCore';
import { frameAt, FX, HEART, type HeartPage, type Moving, paintRock, type RockSquare, phases, SQUARE, warm } from './penDeepRock';

const URL_ = '/assets/terrain/heart/lod1-';
/** the pack's page, with its relief shaded in as the soil's is (penTerrain.ts) */
let loading: Promise<HeartPage> | undefined;
export function loadHeart(): Promise<HeartPage> {
  return loading ??= Promise.all(['albedo', 'normal', 'height', 'emission'].map(async (channel) => {
    const { picture, w, h } = await anyPicture(URL_ + channel + '.png'), g = anyCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
    g.drawImage(picture, 0, 0);
    return { w, data: g.getImageData(0, 0, w, h).data };
  })).then(([{ w, data: lit }, { data: n }, { data: h }, { data: glow }]) => {
    for (let i = 0; i < lit.length; i += 4) {
      const light = 1 + (n[i + 1] - n[i]) / 950 + (h[i] - 128) / 1280;
      for (let j = 0; j < 3; j++) lit[i + j] *= light;
    }
    return { w, lit, glow };
  }).catch((e) => { loading = undefined; throw e; });
}

/** What the page asks a worker for: a square of rock, or (no `row`) the pack's page and the planet's core. */
export interface DeepJob { key: string; id: number; row?: number; soil?: Uint8ClampedArray }
export interface DeepDone { key: string; square?: RockSquare; core?: { page: HeartPage; map: CoreMap }; failed?: boolean }
export async function deepJob({ key, id, row, soil }: DeepJob): Promise<DeepDone> {
  const page = await loadHeart();
  if (row === undefined) return { key, core: { page, map: coreMap(page) } };
  return { key, square: paintRock(id, SOIL_END + row * SQUARE, page, soil) };
}

/** the rows of squares, down to where the mantle has taken over */
const ROWS = Math.ceil((CURVE - SOIL_END) / SQUARE);
/** what stands in for rock that is still being painted, by layer */
const PLAIN = ['#2a2028', '#2a2028', '#241d2c', '#211c2b', '#2b2a3b', '#25304a', '#17404e', '#38323f', '#33244d', '#2f2a38', '#3a1c1c', '#4b4a27', '#7a2c3c', '#7a2622', '#c26a18', '#d99a3a'];
/** the colours of the depth gauge */
export const HUES = ['#a86a34', '#9c5a38', '#7d543c', '#6d6a78', '#c26a34', '#64789a', '#36a0a4', '#a59cae', '#a45cdc', '#7f7484', '#b4452c', '#93913c', '#bc4048', '#c83a28', '#f08c1c', '#ffd070'];
const CORE = 'core';
interface Kept { cv: HTMLCanvasElement; moving: Moving[]; used: number; /** what glows in it (penDeepRock.ts: `warm`), and the step of the clock it shows */ hot?: { spots: Uint32Array; img: ImageData; px: Uint32Array; still: Uint32Array; phase: Uint8Array; step: number; lake: boolean } }

export function createDeep() {
  const kept = new Map<string, Kept>(), asked = new Set<string>(), ready: DeepDone[] = [];
  let workers: { w: Worker; busy: boolean }[] = [], started = false, gone = false, onPage = false, painting = false, tick = 0;
  let soil: Uint8ClampedArray | undefined;
  let core: ReturnType<typeof createCore> | null = null, art: HTMLCanvasElement | null = null, sheet: HeartPage | null = null, discs: HTMLCanvasElement[] = [];
  let wanted: { key: string; id: number; row?: number }[] = [];
  const quit = () => { for (const { w } of workers) w.terminate(); workers = []; asked.clear(); onPage = true; };
  const start = () => {
    started = true;
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') { onPage = true; return; }
    try {
      for (let i = 0; i < Math.max(1, Math.min(3, (navigator.hardwareConcurrency ?? 2) >> 2)); i++) {
        const slot = { w: new Worker(new URL('./penDeep.worker.ts', import.meta.url), { type: 'module' }), busy: false };
        slot.w.onmessage = (e: MessageEvent<DeepDone>) => { slot.busy = false; if (e.data.failed) quit(); else { ready.push(e.data); pump(); } };
        slot.w.onerror = quit;
        workers.push(slot);
      }
    } catch { quit(); }
  };
  /** the next things wanted go to whoever is free */
  const pump = () => {
    for (const slot of workers) {
      if (slot.busy) continue;
      const next = wanted.find((q) => !asked.has(q.key));
      if (!next) return;
      asked.add(next.key);
      slot.busy = true;
      slot.w.postMessage({ ...next, soil: next.row === 0 ? soil : undefined } satisfies DeepJob);
    }
    if (onPage && !painting && !gone) {   // (no worker: one at a time, here)
      const next = wanted.find((q) => !asked.has(q.key));
      if (!next) return;
      asked.add(next.key);
      painting = true;
      deepJob({ ...next, soil }).then((d) => { ready.push(d); painting = false; }, () => { /* (offline: plain colours, and nothing more is asked for) */ });
    }
  };
  const take = () => {
    for (let n = 0; n < 2; n++) {   // (their pictures go to the graphics card: two a frame)
      const d = ready.shift();
      if (!d) return;
      if (d.core) {
        const { page, map } = d.core, h = page.lit.length / 4 / page.w;
        core = createCore(page, map);
        sheet = page;
        discs = map.discs.map((px, k) => {
          const cv = anyCanvas(DISCS[k] * 2, DISCS[k] * 2);
          cv.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px.buffer as ArrayBuffer), cv.width, cv.width), 0, 0);
          return cv;
        });
        art = anyCanvas(page.w, h);
        art.getContext('2d')!.putImageData(new ImageData(page.lit as Uint8ClampedArray<ArrayBuffer>, page.w, h), 0, 0);
      } else if (d.square) {
        const cv = anyCanvas(SQUARE, SQUARE), img = new ImageData(d.square.data as Uint8ClampedArray<ArrayBuffer>, SQUARE, SQUARE), spots = d.square.hot;
        cv.getContext('2d')!.putImageData(img, 0, 0);
        const px = new Uint32Array(img.data.buffer);
        kept.set(d.key, { cv, moving: d.square.moving, used: tick, hot: spots.length ? { spots, img, px, still: px.slice(), phase: phases(spots, +d.key.split('|')[0] * SQUARE, SOIL_END + +d.key.split('|')[1] * SQUARE), step: 0, lake: spots.some((s) => s >> 16 < 3) } : undefined });
        asked.delete(d.key);
      }
    }
  };
  // The ball as last drawn. While the view only goes up or down, the rows it already has are moved, and only the new ones are worked out.
  // It is kept in tiles: a changed canvas goes to the graphics card whole, and this way only a few of them do in each frame while the melt flows.
  let ball: { tiles: { x0: number; y0: number; w: number; h: number; step: number; cv: HTMLCanvasElement; g: CanvasRenderingContext2D }[]; img: ImageData; px: Uint32Array; /** what flows in it */ cells: Uint32Array; /** which tile flows next */ part: number; W: number; H: number; centre: number; top: number} | null = null, slow = 0, turnedAt = NaN;
  let quick: { cv: HTMLCanvasElement; g: CanvasRenderingContext2D; img: ImageData; px: Uint32Array } | null = null;
  const drawBall = (g: CanvasRenderingContext2D, W: number, H: number, centre: number, top: number, step: number) => {
    if (!core) return;
    if (!ball || ball.W !== W || ball.H !== H) {
      const img = new ImageData(W, H), tiles = Array.from({ length: Math.ceil(W / SQUARE) * Math.ceil(H / SQUARE) }, (_, k) => {
        const across = Math.ceil(W / SQUARE), x0 = k % across * SQUARE, y0 = Math.floor(k / across) * SQUARE, w = Math.min(SQUARE, W - x0), h = Math.min(SQUARE, H - y0), cv = anyCanvas(w, h);
        return { x0, y0, w, h, step: -1, cv, g: cv.getContext('2d')! };
      });
      ball = { tiles, img, px: new Uint32Array(img.data.buffer), cells: new Uint32Array(W * H), part: 0, W, H, centre: NaN, top: NaN };
      slow = 0;
    }
    const b = ball, show = (t: typeof b.tiles[0]) => t.g.putImageData(b.img, -t.x0, -t.y0, t.x0, t.y0, t.w, t.h), by = top - b.top;
    const turned = b.centre !== centre;
    // A move along the valley turns the whole ball. Where that takes long (a big screen at one pixel a pixel) it is coarse until the view rests.
    if (turned && slow > 9 && turnedAt !== centre) {
      turnedAt = centre;
      const one = slow > 60 ? 4 : slow > 30 ? 3 : 2, w = Math.ceil(W / one), h = Math.ceil(H / one);
      if (!quick || quick.cv.width !== w || quick.cv.height !== h) {
        const cv = anyCanvas(w, h), img = new ImageData(w, h);
        quick = { cv, g: cv.getContext('2d')!, img, px: new Uint32Array(img.data.buffer) };
      }
      quick.px.fill(0);
      core.paint(quick.px, W, centre, top, 0, H, step, one);
      quick.g.putImageData(quick.img, 0, 0);
      g.drawImage(quick.cv, 0, 0, w * one, h * one);
      return;
    }
    if (turned || by) {
      const { px, cells } = b;
      if (turned || !(Math.abs(by) < H)) {
        const t = performance.now();
        px.fill(0);
        cells.fill(0);
        core.paint(px, W, centre, top, 0, H, step, 1, cells);
        slow = slow ? Math.min(slow, performance.now() - t) : performance.now() - t;
      }
      else if (by > 0) { px.copyWithin(0, by * W); cells.copyWithin(0, by * W); core.paint(px, W, centre, top, H - by, H, step, 1, cells); }
      else { px.copyWithin(-by * W, 0); cells.copyWithin(-by * W, 0); px.fill(0, 0, -by * W); cells.fill(0, 0, -by * W); core.paint(px, W, centre, top, 0, -by, step, 1, cells); }
      Object.assign(b, { centre, top });
      for (const t of b.tiles) show(t);
    } else if (step) {   // (at rest: what is molten flows on, one tile in each frame; those with nothing molten cost nothing)
      for (let n = 0, sent = false; n < b.tiles.length && !sent; n++) {
        const t = b.tiles[b.part = (b.part + 1) % b.tiles.length];
        if (t.step === step) continue;
        t.step = step;
        let any = false;
        for (let y = t.y0; y < t.y0 + t.h; y++) if (core.flow(b.px, b.cells, step, y * W + t.x0, y * W + t.x0 + t.w)) any = true;
        if (any) { show(t); sent = true; }
      }
    }
    for (const t of b.tiles) if (top + t.y0 + t.h > CORE_TOP) g.drawImage(t.cv, t.x0, t.y0);
  };
  /** the inner core: discs in discs, each faster than the one round it */
  const drawDiscs = (g: CanvasRenderingContext2D, x: number, y: number, centre: number, clock: number, W: number, H: number) => {
    const turn = centre / LOOP * 4 * Math.PI;
    const far = Math.hypot(Math.max(x, W - x), Math.max(y, H - y));
    discs.forEach((cv, k) => {
      const r = DISCS[k];
      if (y - r >= H || y + r <= 0 || far < (DISCS[k + 1] ?? 0) - 3) return;
      g.save();
      g.imageSmoothingEnabled = false;
      g.translate(x, y);
      g.rotate(spun(k, clock) - turn);
      g.drawImage(cv, -r, -r);
      g.restore();
    });
  };
  const sprite = (g: CanvasRenderingContext2D, frame: number, x: number, y: number, h = 32) => { const [u, v] = frameAt(frame); g.drawImage(art!, u, v, 32, h, x, y, 32, h); };
  /** stones and crystals in the mantle: each keeps its place in the ball, and stands upright */
  const stones = (g: CanvasRenderingContext2D, W: number, H: number, centre: number, top: number) => {
    const turn = centre / LOOP * 4 * Math.PI, mid = Math.floor(W / 2);
    for (let k = Math.floor((CENTRE - top - H - 60) / 72); k * 72 < Math.min(2770, CENTRE - top + 260); k++) {
      const r0 = k * 72;
      if (r0 < 1340) continue;
      const n = Math.round(r0 * 2 * Math.PI / 104), reach = Math.asin(Math.min(1, (W / 2 + 40) / r0));
      for (let i = Math.floor((turn - reach) / (2 * Math.PI) * n) - 1; i <= Math.ceil((turn + reach) / (2 * Math.PI) * n); i++) {
        const id = ((i % n) + n) % n, h = (q: number) => hash(id, k, 300 + q);
        if (h(0) > .34) continue;
        const a = (id + .2 + h(1) * .6) / n * 2 * Math.PI - turn, r = r0 + h(2) * 40, x = Math.round(mid + Math.sin(a) * r) - 16, y = Math.round(CENTRE - top - Math.cos(a) * r) - 16;
        if (x < -32 || x > W || y < -32 || y > H || y + top < CORE_TOP + 40) continue;
        const layer = layerAt(CENTRE - r);
        // (none across the line between two layers)
        if (Math.min(Math.abs(CENTRE - r - LAYERS[layer].top), Math.abs(CENTRE - r - LAYERS[layer].bottom)) < 40 || layer > 13) continue;
        const own = layer * 18, find = layer === 11 ? [24, 25, 24][Math.floor(h(4) * 3)] : layer === 12 ? [25, 28, 34][Math.floor(h(4) * 3)] : [33, 21][Math.floor(h(4) * 2)];
        sprite(g, h(3) < .24 ? 288 + find : h(3) < .6 ? own + 5 + Math.floor(h(5) * 4) : h(3) < .8 ? own + 12 + Math.floor(h(5) * 3) : own + 9 + Math.floor(h(5) * 3), x, y);
      }
    }
  };

  return {
    /** the view is under the ground, or on its way there: get what it will need. `bedrock` paints the soil's lowest rock on a 128 by 128 canvas. */
    wake(bedrock?: () => Uint8ClampedArray | undefined) {
      if (started) return;
      soil = bedrock?.();
      start();
    },
    get started() { return started; },
    /**
     * Draws all that is under the soil. `left`: the place along the valley at the picture's left edge; `floor`: where the lip of the soil is in it;
     * `to`: where that is going to be when the view, now on its way, gets there.
     */
    draw(g: CanvasRenderingContext2D, left: number, floor: number, W: number, H: number, clock: number, still: boolean, to = floor) {
      tick++;
      take();
      const first = floor + SOIL_END, top = -floor, centre = left + Math.floor(W / 2);
      const list: { key: string; id: number; row?: number; far: number }[] = [];
      /** the squares in a view with the lip at `at`, and `more` around it */
      const want = (at: number, more: number, add: number) => {
        const r0 = Math.max(0, Math.floor((-at - SOIL_END - more) / SQUARE)), r1 = Math.min(ROWS - 1, Math.floor((H - at - SOIL_END + more) / SQUARE));
        for (let row = r0; row <= r1; row++) for (let c = Math.floor((left - more) / SQUARE); c * SQUARE < left + W + more; c++) {
          const id = ((c % CHUNKS) + CHUNKS) % CHUNKS, key = id + '|' + row;
          if (list.some((q) => q.key === key)) continue;
          const had = kept.get(key);
          if (had) had.used = tick;
          else list.push({ key, id, row, far: add + Math.abs(c * SQUARE + 128 - left - W / 2) + Math.abs(at + SOIL_END + row * SQUARE + 128 - H / 2) });
        }
      };
      if (started) {
        want(to, 0, 0);
        if (to === floor) want(floor, 150, 2000); else want(floor, 0, 1000);
        list.sort((a, b) => a.far - b.far);
        // (the core takes a second to work out: before it can be seen, and once nothing nearer is waiting)
        if (!core) { const item = { key: CORE, id: 0, far: 0 }; if (H - to > CORE_TOP - 300) list.unshift(item); else list.push(item); }
        wanted = list;
        pump();
        // Of the squares out of sight, those seen longest ago go first.
        const most = Math.max(40, (Math.ceil(W / SQUARE) + 2) * (Math.ceil(H / SQUARE) + 2) * 2);
        if (kept.size > most) for (const [key] of [...kept].filter(([, k]) => k.used !== tick).sort((a, b) => a[1].used - b[1].used).slice(0, kept.size - most)) kept.delete(key);
      }
      if (first >= H) return;
      for (let n = 3; n < LAYERS.length; n++) {
        const y0 = Math.max(0, first, floor + LAYERS[n].top), y1 = n === 15 ? H : Math.min(H, floor + LAYERS[n].bottom);
        if (y1 <= y0) continue;
        g.fillStyle = PLAIN[n];
        g.fillRect(0, y0, W, y1 - y0);
      }
      const step = Math.floor(clock * 8), deep = H + top > CORE_TOP;   // (the clock stands still for who wants no motion)
      if (deep) {
        drawBall(g, W, H, centre, top, step);
        if (floor + CENTRE - DISCS[0] < H) drawDiscs(g, Math.floor(W / 2), floor + CENTRE, centre, clock, W, H);
        if (art && core) stones(g, W, H, centre, top);
      }
      let warmed = false;
      const things: [Moving, number, number][] = [], r0 = Math.max(0, Math.floor((-floor - SOIL_END) / SQUARE));
      for (let row = r0; row < ROWS && first + row * SQUARE < H; row++) for (let c = Math.floor((left - 40) / SQUARE); c * SQUARE < left + W + 40; c++) {
        const it = kept.get((((c % CHUNKS) + CHUNKS) % CHUNKS) + '|' + row), x = c * SQUARE - left, y = first + row * SQUARE;
        if (!it) {   // (where the mantle shows beside it already, the rock's edge is kept)
          if (row === ROWS - 1) { g.fillStyle = PLAIN[10]; for (let i = Math.max(0, x); i < Math.min(W, x + SQUARE); i += 4) g.fillRect(i, y, 4, rockTo(left + i) + floor - y); }
          continue;
        }
        const { hot } = it;
        // (one in each picture, those with a lake at every step and the rest at every third: there can be many)
        const late = hot ? Math.abs(step - hot.step) : 0;
        if (hot && sheet && late >= (hot.lake ? 1 : 3) && !warmed) {
          hot.step = step;
          warmed = true;
          warm(hot.px, hot.still, hot.spots, hot.phase, sheet, c * SQUARE, SOIL_END + row * SQUARE, step);
          it.cv.getContext('2d')!.putImageData(hot.img, 0, 0);
        }
        g.drawImage(it.cv, x, y);
        for (const m of it.moving) things.push([m, x + m.x, y + m.y]);
      }
      if (!art) return;
      for (const [m, x, y] of things) {
        if (x > W || x < -32 || y > H || y + m.n * 32 < 0) continue;
        if (still && m.fx !== FX.falls && m.fx !== FX.lavafall) continue;
        const run = 6 + Math.round(m.rest * 8), at = still ? 0 : (step + m.off + (m.rest ? (Math.round(x + left) % 97) : 0)) % run;
        if (at > 5) continue;
        for (let n = 0; n < m.n; n++) sprite(g, m.fx + at, x, y + n * 32, Math.min(32, Math.round((m.n - n) * 32)));
      }
      // The heart of the world, in the very middle.
      const hy = floor + CENTRE;
      if (hy > -40 && hy < H + 40 && core) {
        const mid = Math.floor(W / 2);
        if (!still && step % 16 < 6) sprite(g, FX.pulse + step % 16, mid - 16, hy - 16);
        sprite(g, HEART, mid - 16, hy - 16);
      }
    },
    /** for tests and the perf page */
    stats: () => ({ kept: kept.size, asked: asked.size, core: !!core }),
    stop() { gone = true; for (const { w } of workers) w.terminate(); workers = []; kept.clear(); wanted = []; },
  };
}
