/**
 * Birds flying over Bóbr's pen: now and then a bird, or a flock, crosses the sky on a canvas laid over the scene. Each can be tapped (`hit`) and caught.
 * Drawn at a whole number of device pixels per sprite pixel, like the rest of the pen's pixel art. Quiet while the sky is dark, the setting is off, or motion is reduced.
 */
import { BIRDS, type BirdSpecies } from '../domain/birds';
import { createFlyby } from '../domain/birdFlocks';
import { pickSpecies, type BirdBook } from '../domain/birdCollection';
import { birdImage } from './penBirds';

type Flyby = NonNullable<ReturnType<typeof createFlyby>>;
interface Puff { x: number; y: number; age: number }   // (css pixels from the canvas's top left)

export interface PenFlybys {
  /** the canvas's size in css pixels and the device's pixel ratio (call again when either changes) */
  resize(w: number, h: number, dpr: number): void;
  /** `on`: new ones may come and the ones flying go on; off: any in the sky are put away */
  update(dt: number, on: boolean, still: boolean): void;
  /** the bird under this point (css pixels from the canvas's top left), if any, and a function that catches it */
  hit(x: number, y: number): { bird: BirdSpecies; take(): void } | null;
  /** a puff of stars at this point (a bird was caught) */
  puff(x: number, y: number): void;
}

/** seconds between flybys: the first a little sooner, and on the intro screen sooner still */
const FIRST = [14, 28] as const, FIRST_INTRO = [5, 9] as const, GAP = [40, 90] as const, GAP_INTRO = [16, 30] as const;
/** a bird is at least this big to tap, in css pixels */
const MIN_TAP = 44;

export function createPenFlybys(canvas: HTMLCanvasElement, book: () => BirdBook, intro: boolean, rnd: () => number = Math.random): PenFlybys {
  const g = canvas.getContext('2d');
  let cssW = 0, cssH = 0, dpr = 1, k = 1, fly: { f: Flyby; gone: Set<number> } | null = null, wait = 0, started = false, puffs: Puff[] = [], drawn = false;
  const between = (r: readonly [number, number]) => r[0] + rnd() * (r[1] - r[0]);
  /** css pixels in one sprite pixel */
  const scale = () => k / dpr;
  /** the sprite pixels' size: 1x, one css pixel for each sprite pixel (a whole number of device pixels), never larger: the birds are far off, in the sky */
  const sizeIt = () => { k = Math.max(1, Math.round(dpr)); };
  const spots = () => {
    if (!fly) return [];
    const s = scale(), width = cssW / s;
    return fly.f.positions(width).map((p, i) => ({ i, p, x: p.x * s, y: (p.y - 22) * s + cssH * 0.04 }));
  };

  function start() {
    const b = pickSpecies(book(), rnd, [], BIRDS);
    // a bird that has a flock of its own flies in it; the others fly alone, or in a loose party now and then
    const f = createFlyby([b], rnd, true, rnd() < 0.5 ? 1 : undefined);
    if (f) fly = { f, gone: new Set() };
  }

  const t: PenFlybys = {
    resize(w, h, ratio) {
      cssW = w; cssH = h; dpr = ratio; sizeIt();
      canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
      drawn = false;
    },
    update(dt, on, still) {
      if (!g || !(cssW > 0)) return;
      if (!started) { started = true; wait = between(intro ? FIRST_INTRO : FIRST); }
      if (!on) { fly = null; }
      else if (!fly && !still) { wait -= dt; if (wait <= 0) { start(); wait = between(intro ? GAP_INTRO : GAP); } }
      if (fly && !fly.f.step(dt, cssW / scale())) fly = null;
      for (const p of puffs) p.age += dt;
      puffs = puffs.filter(p => p.age < 0.6);
      if (!fly && !puffs.length) { if (drawn) { g.clearRect(0, 0, canvas.width, canvas.height); drawn = false; } return; }
      drawn = true;
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.imageSmoothingEnabled = false;
      if (fly) {
        const b = fly.f.bird, img = birdImage(b), s = scale();
        if (img.complete && img.naturalWidth) for (const { i, p, x, y } of spots()) {
          if (fly.gone.has(i)) continue;
          const dx = Math.round(x * dpr), dy = Math.round(y * dpr), size = b.frame * k;
          if (p.direction < 0) { g.save(); g.translate(dx + size, dy); g.scale(-1, 1); g.drawImage(img, p.frame * b.frame, 0, b.frame, b.frame, 0, 0, size, size); g.restore(); }
          else g.drawImage(img, p.frame * b.frame, 0, b.frame, b.frame, dx, dy, size, size);
        }
        void s;
      }
      for (const p of puffs) {   // (four bright specks flying apart, then gone)
        const a = p.age / 0.6, r = (6 + 22 * a), px = Math.max(2, Math.round(dpr * 2));
        g.fillStyle = `rgba(255, 233, 130, ${1 - a})`;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, -0.7]]) g.fillRect(Math.round((p.x + ox * r) * dpr), Math.round((p.y + oy * r) * dpr), px, px);
      }
    },
    hit(x, y) {
      if (!fly) return null;
      const f = fly, b = f.f.bird, s = scale();
      let best: { i: number; d: number } | null = null;
      for (const { i, x: sx, y: sy } of spots()) {
        if (f.gone.has(i)) continue;
        const w = b.frame * 0.6 * s, h = b.frame * 0.5 * s, cx = sx + b.frame * 0.5 * s, cy = sy + b.frame * 0.5 * s;
        if (Math.abs(x - cx) <= Math.max(w, MIN_TAP) / 2 && Math.abs(y - cy) <= Math.max(h, MIN_TAP) / 2) { const d = Math.hypot(x - cx, y - cy); if (!best || d < best.d) best = { i, d }; }
      }
      if (!best) return null;
      const i = best.i;
      return { bird: b, take() { f.gone.add(i); const sp = spots().find(q => q.i === i); if (sp) t.puff(sp.x + b.frame * 0.5 * s, sp.y + b.frame * 0.5 * s); } };
    },
    puff(x, y) { puffs.push({ x, y, age: 0 }); },
  };
  return t;
}
