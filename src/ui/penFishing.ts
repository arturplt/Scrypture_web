import { arc, SPLASH, FISH, HOOK, PLOP, type Fishing } from '../domain/fishing';
import { fishUrl } from '../domain/fishingBook';

// The line, the float and the fish in Arthur's hands, over the picture of the water. The fish in the water is drawn with the others there (NativePen).
type Brush = CanvasRenderingContext2D;
/** how far below the edge of the water the float lies */
export const FLOAT = 5;
/** his hands, and how high over his feet he holds a catch */
const HANDS = 17;
/** a ring or a splash on the water: where, since when, and which strip of the Bank */
export interface Ring { x: number; at: number; id: 'WFX-02' | 'WFX-03' }
const CELL = 48, FRAMES = 8, FPS = 11, MIDDLE = { 'WFX-02': 23, 'WFX-03': 31 };
const TIP = '#e2513f', BODY = '#f6efe0', SHADE = '#b9a6a0', LINE = ['#e8f1f0', '#ffd98a', '#ff7a55'];
const LEAN = new Map(FISH.map((f) => [f.id, f]));

export interface FishingView {
  /** native pixels: the picture's place of a point along the valley, the edge of the water, where he stands */ X(x: number): number; surface: number; feet: number;
  /** the end of the rod, if he holds it */ tip: { x: number; y: number } | null;
  /** seconds */ clock: number; W: number; /** 0 day, 1 night (only on Arthur's own canvas) */ night?: number; image(url: string): HTMLImageElement | null;
}
let dusk: CanvasRenderingContext2D | null = null;
/** A cell of a strip, as dark as the night round it: Arthur's canvas lies over the Pen's own night. (On a small canvas of its own: Firefox is slow to blend on the big one.) */
function cell(g: Brush, img: HTMLImageElement, sx: number, sy: number, w: number, h: number, x: number, y: number, night = 0) {
  if (night < .04) { g.drawImage(img, sx, sy, w, h, x, y, w, h); return; }
  dusk ??= document.createElement('canvas').getContext('2d')!;
  const c = dusk.canvas;
  if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); }
  dusk.globalCompositeOperation = 'source-over'; dusk.clearRect(0, 0, c.width, c.height);
  dusk.drawImage(img, sx, sy, w, h, 0, 0, w, h);
  dusk.globalCompositeOperation = 'source-atop'; dusk.fillStyle = `rgba(14,20,38,${(.55 * night).toFixed(2)})`; dusk.fillRect(0, 0, w, h);
  g.drawImage(c, 0, 0, w, h, x, y, w, h);
}
/** one frame of a fish, its middle at (x, y) */
export function drawFish(g: Brush, v: Pick<FishingView, 'clock' | 'image' | 'night'>, id: string, x: number, y: number, dir: number, speed = 6) {
  const f = LEAN.get(id), img = f && v.image(fishUrl(id, 1));
  if (!f || !img) return;
  const w = f.cell[1], h = f.h[1];
  g.save();
  g.translate(Math.round(x), Math.round(y));
  g.scale(dir < 0 ? -1 : 1, 1);
  cell(g, img, Math.floor(v.clock * speed) % f.n * w, 0, w, h, -(w >> 1), -(h >> 1), v.night);
  g.restore();
}
/** a line of single pixels that hangs by `sag` in its middle */
function thread(g: Brush, x0: number, y0: number, x1: number, y1: number, sag: number, colour: string) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0) + sag * 2)));
  g.fillStyle = colour;
  for (let i = 0; i <= n; i++) { const k = i / n; g.fillRect(Math.round(x0 + (x1 - x0) * k), Math.round(y0 + (y1 - y0) * k + sag * 4 * k * (1 - k)), 1, 1); }
}
function float(g: Brush, x: number, y: number, under: number) {
  // (what is under the water is not seen: the rows go from the top)
  const rows: [number, number, string][] = [[0, 1, TIP], [0, 1, TIP], [-1, 3, TIP], [-1, 3, TIP], [-2, 5, TIP], [-2, 5, BODY], [-2, 5, BODY], [-1, 3, SHADE]];
  rows.slice(0, Math.max(0, rows.length - under)).forEach(([dx, w, c], i) => { g.fillStyle = c; g.fillRect(x + dx, y - 6 + under + i, w, 1); });
}

export function drawRings(g: Brush, v: FishingView, rings: Ring[]) {
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i], n = Math.floor((v.clock - r.at) * FPS);
    if (n >= FRAMES) { rings.splice(i, 1); continue; }
    const img = v.image(fishUrl(r.id, 1));
    if (!img) continue;
    const top = v.surface + FLOAT - MIDDLE[r.id], cut = r.id === 'WFX-02' ? Math.max(0, v.surface - top) : 0;   // (a ring keeps to the water, a splash leaps over its edge)
    cell(g, img, Math.max(0, n) * CELL, cut, CELL, CELL - cut, v.X(r.x) - (CELL >> 1), top + cut, v.night);
  }
}

export function drawFishing(g: Brush, f: Fishing, v: FishingView) {
  const { stage, fish } = f, water = v.surface + FLOAT, spot = v.X(f.spot), { tip } = v;
  if (stage === 'show' || stage === 'back') {
    const x = v.X(f.stand), y = v.feet - HANDS, k = stage === 'back' ? Math.min(1, f.t / f.last) : 0, at = arc(x, y, x + f.side * SPLASH, water + 10, k);
    if (fish) drawFish(g, v, fish.id, at.x, at.y, f.side, stage === 'back' ? 14 : 3);
    return;
  }
  if (stage === 'walk' || !tip) return;
  if (stage === 'cast') {
    // The float flies out from the rod's end and drops on the water.
    if (f.t < PLOP - .4) return;
    const k = Math.min(1, (f.t - PLOP + .4) / .4), at = arc(tip.x, tip.y, spot, water, k);
    thread(g, tip.x, tip.y, Math.round(at.x), Math.round(at.y) - 6, 6 * k, LINE[0]);
    float(g, Math.round(at.x), Math.round(at.y), 0);
    return;
  }
  if ((stage === 'fight' || stage === 'lift') && fish) {
    const lift = stage === 'lift' ? Math.min(1, f.t / f.last) : 0, colour = LINE[f.strain > .72 ? 2 : f.strain > .4 ? 1 : 0];
    if (lift) {
      const at = arc(v.X(fish.x), v.surface + fish.y, v.X(f.stand), v.feet - HANDS, lift);
      thread(g, tip.x, tip.y, Math.round(at.x) + fish.dir * 22, Math.round(at.y), 2, LINE[0]);
      drawFish(g, v, fish.id, at.x, at.y, fish.dir, 14);
      return;
    }
    // Straight from the rod to its mouth, with the float where it goes in; it trembles as it is about to break.
    const mx = v.X(fish.x) + fish.dir * 23, my = v.surface + Math.round(fish.y), k = (water - tip.y) / Math.max(1, my - tip.y), shake = f.strain > .72 ? Math.floor(v.clock * 24) % 2 : 0;
    thread(g, tip.x, tip.y + shake, mx, my, f.running || f.tug > 0 ? 0 : 3, colour);
    float(g, Math.round(tip.x + (mx - tip.x) * k), water, 2 + shake);
    return;
  }
  const since = f.t, dip = stage === 'bite' ? Math.min(9, Math.floor(since * 40)) : stage === 'nibble' && since < .28 && f.nibbled ? 2 : Math.floor(v.clock * 1.3) % 2;
  thread(g, tip.x, tip.y, spot, water - 6 + Math.min(6, dip), stage === 'bite' ? 0 : 7, LINE[0]);
  float(g, spot, water, dip);
  // the hook below, with its bait
  thread(g, spot, water + 3, spot, v.surface + HOOK - 3, 0, 'rgba(232,241,240,.45)');
  g.fillStyle = '#c65a52'; g.fillRect(spot - 1, v.surface + HOOK - 2, 2, 4); g.fillRect(spot + 1, v.surface + HOOK + 1, 2, 2);
}

/** A line of words with its middle at `x`, kept inside the picture; `y` is its top. */
export function words(g: Brush, text: string, x: number, y: number, W: number, colour = '#ffe982') {
  g.save();
  g.font = '8px "Press Start 2P", monospace'; g.textAlign = 'left'; g.textBaseline = 'middle';
  const w = Math.round(g.measureText(text).width), left = Math.round(Math.min(Math.max(x - w / 2 - 3, 1), W - w - 7));
  g.fillStyle = 'rgba(20,38,24,.88)'; g.fillRect(left, Math.round(y), w + 6, 12);
  g.fillStyle = colour; g.fillText(text, left + 3, Math.round(y) + 6);
  g.restore();
}
const PLATE = 'rgba(20,38,24,.92)', TROUGH = '#0f1f16', GO = '#8ee06a', HOLD = '#ff7a55', CALM = '#cfe3d6', PANEL = 92;
/** a bar in the panel; `mark`: where it gets dangerous */
function bar(g: Brush, x: number, y: number, w: number, k: number, colour: string, mark?: number) {
  g.fillStyle = TROUGH; g.fillRect(x, y, w, 5);
  if (mark !== undefined) { g.fillStyle = '#5e2a26'; g.fillRect(x + Math.round(w * mark), y, w - Math.round(w * mark), 5); }
  g.fillStyle = colour; g.fillRect(x, y, Math.round(w * Math.min(1, Math.max(0, k))), 5);
}
/**
 * What is going on and what to do, over his head: wait (three dots that count on), strike (a bar of the time left, and a mark over the float),
 * or the fight: green for pulling and red for letting it run, how near the line is to breaking, and how near the fish is to the bank.
 */
export function fishingPanel(g: Brush, f: Fishing, v: FishingView, what: 'fishWait' | 'fishBite' | 'fishRun' | 'fishPull', text: string, x: number, y: number) {
  g.save();
  g.font = '8px "Press Start 2P", monospace'; g.textAlign = 'left'; g.textBaseline = 'middle';
  const calm = what === 'fishWait', fight = f.stage === 'fight', tw = Math.round(g.measureText(text).width), w = Math.max(calm ? 0 : PANEL, tw + (calm ? 28 : 10)), h = fight ? 31 : calm ? 14 : 23;
  const left = Math.round(Math.min(Math.max(x - w / 2, 1), v.W - w - 1)), top = Math.round(Math.max(1, y + 31 - h)), colour = calm ? CALM : what === 'fishRun' ? HOLD : GO;
  g.fillStyle = PLATE; g.fillRect(left, top, w, h);
  g.fillStyle = colour; g.fillRect(left, top, w, 1); g.fillRect(left, top + h - 1, w, 1); g.fillRect(left, top, 1, h); g.fillRect(left + w - 1, top, 1, h);
  g.fillText(text, calm ? left + 5 : left + Math.round((w - tw) / 2), top + 8);
  if (calm) for (let i = 0; i < 3; i++) { g.fillStyle = i <= Math.floor(v.clock * 2) % 3 ? colour : '#4d6455'; g.fillRect(left + w - 18 + i * 5, top + 6, 3, 3); }
  else if (!fight) bar(g, left + 6, top + 14, w - 12, 1 - f.t / f.last, GO);
  else {
    bar(g, left + 6, top + 14, w - 12, f.strain, LINE[f.strain > .72 ? 2 : f.strain > .4 ? 1 : 0], .72);
    // the way to the bank: a small fish that comes along it
    const a = left + 6, len = w - 12, at = a + Math.round((len - 13) * (1 - Math.min(1, Math.max(0, f.out))));
    g.fillStyle = TROUGH; g.fillRect(a, top + 24, len, 1);
    g.fillStyle = GO; g.fillRect(a + len - 2, top + 21, 2, 7);
    g.fillStyle = '#9fd8ee';
    for (const [dx, dy, n, m] of [[0, 0, 1, 5], [1, 1, 1, 3], [2, 2, 1, 1], [3, 1, 6, 3], [4, 0, 4, 5]]) g.fillRect(at + dx, top + 22 + dy, n, m);
  }
  if (what === 'fishBite') {   // (over the float, where he is looking)
    const mx = Math.round(v.X(f.spot)), my = v.surface - 27 - (Math.floor(v.clock * 10) % 2) * 2;
    g.fillStyle = PLATE; g.fillRect(mx - 5, my, 11, 19);
    g.fillStyle = '#ffe982'; g.fillRect(mx - 1, my + 3, 3, 8); g.fillRect(mx - 1, my + 13, 3, 3);
  }
  g.restore();
}
