/**
 * Birds flying over Bóbr's pen: now and then a bird, or a flock, crosses the sky on a canvas laid over the scene. Each can be tapped (`hit`) and caught.
 * Drawn at a whole number of device pixels per sprite pixel, like the rest of the pen's pixel art. Quiet while the sky is dark, the setting is off, or motion is reduced.
 */
import { BIRDS, type BirdSpecies } from '../domain/birds';
import { createFlyby } from '../domain/birdFlocks';
import { pickSpecies, type BirdBook } from '../domain/birdCollection';
import { birdImage } from './penBirds';

type Flyby = NonNullable<ReturnType<typeof createFlyby>>;
/** the binoculars' view: a picture magnified in two round lenses, with a label over them; it follows a flyer (`follow`: its place in the flock), or stays where a walker was */
interface Lens { x: number; y: number; follow: number; img: CanvasImageSource; sx: number; sy: number; sw: number; sh: number; label: string; age: number; frame?: boolean }
const LENS_SECS = 3, LENS_R = 22, LENS_GAP = 20, ZOOM = 3;

export interface PenFlybys {
  /** the canvas's size in css pixels and the device's pixel ratio (call again when either changes) */
  resize(w: number, h: number, dpr: number): void;
  /** `on`: new ones may come and the ones flying go on; off: any in the sky are put away */
  update(dt: number, on: boolean, still: boolean): void;
  /** the bird under this point (css pixels from the canvas's top left), if any, and a function that looks at it through the binoculars (a magnified view with a label above; the bird stays and flies on) */
  hit(x: number, y: number): { bird: BirdSpecies; /** not looked at before (so it counts as one more sighting) */ fresh: boolean; look(label: string): void } | null;
  /** binoculars on a bird that is not a flyer: a copy of its picture (`sx, sy, sw, sh` of `src`) magnified at this point */
  lens(x: number, y: number, src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, label: string): void;
}

/** seconds between flybys: the first a little sooner, and on the intro screen sooner still */
const FIRST = [14, 28] as const, FIRST_INTRO = [5, 9] as const, GAP = [40, 90] as const, GAP_INTRO = [16, 30] as const;
/** a bird is at least this big to tap, in css pixels */
const MIN_TAP = 44;

export function createPenFlybys(canvas: HTMLCanvasElement, book: () => BirdBook, intro: boolean, rnd: () => number = Math.random): PenFlybys {
  const g = canvas.getContext('2d');
  let cssW = 0, cssH = 0, dpr = 1, k = 1, fly: { f: Flyby; gone: Set<number> } | null = null, wait = 0, started = false, lens: Lens | null = null, drawn = false;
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

  function drawLens(l: Lens) {
    if (!g) return;
    const r = LENS_R * dpr, gap = LENS_GAP * dpr, cx = l.x * dpr, cy = Math.max(r + 14 * dpr, l.y * dpr - 8 * dpr), a = Math.min(1, (LENS_SECS - l.age) / 0.4, l.age / 0.12 + 0.2);
    g.save(); g.globalAlpha = Math.max(0, a);
    for (const side of [-1, 1]) {   // (two lenses side by side: binoculars; both show the same bird, a little apart)
      const mx = cx + side * gap;
      g.save(); g.beginPath(); g.arc(mx, cy, r, 0, Math.PI * 2); g.clip();
      g.fillStyle = '#2d5a34'; g.fillRect(mx - r, cy - r, r * 2, r * 2);
      g.imageSmoothingEnabled = false;
      const z = ZOOM * k * 1, w = l.sw * z, h = l.sh * z;
      try { g.drawImage(l.img, l.sx, l.sy, l.sw, l.sh, Math.round(mx - w / 2 - side * 2 * dpr), Math.round(cy - h / 2), Math.round(w), Math.round(h)); } catch { /* (not drawable yet) */ }
      g.restore();
      g.lineWidth = Math.max(2, 2 * dpr); g.strokeStyle = '#ffe982'; g.beginPath(); g.arc(mx, cy, r, 0, Math.PI * 2); g.stroke();
    }
    g.fillStyle = '#ffe982'; g.fillRect(Math.round(cx - 4 * dpr), Math.round(cy - 3 * dpr), Math.round(8 * dpr), Math.round(6 * dpr));   // (the bridge between the lenses)
    const fs = Math.round(8 * dpr); g.font = `${fs}px "Press Start 2P", monospace`; g.textAlign = 'center'; g.textBaseline = 'bottom';
    const ty = cy - r - 5 * dpr, tw = g.measureText(l.label).width;
    g.fillStyle = 'rgba(20, 38, 24, 0.86)'; g.fillRect(Math.round(cx - tw / 2 - 4 * dpr), Math.round(ty - fs - 3 * dpr), Math.round(tw + 8 * dpr), Math.round(fs + 6 * dpr));
    g.fillStyle = '#ffe982'; g.fillText(l.label, cx, ty);
    g.restore();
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
      if (lens) { lens.age += dt; if (lens.age > LENS_SECS || !on) lens = null; }
      if (!fly && !lens) { if (drawn) { g.clearRect(0, 0, canvas.width, canvas.height); drawn = false; } return; }
      drawn = true;
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.imageSmoothingEnabled = false;
      if (fly) {
        const b = fly.f.bird, img = birdImage(b), s = scale();
        if (img.complete && img.naturalWidth) for (const { p, x, y } of spots()) {
          const dx = Math.round(x * dpr), dy = Math.round(y * dpr), size = b.frame * k;
          if (p.direction < 0) { g.save(); g.translate(dx + size, dy); g.scale(-1, 1); g.drawImage(img, p.frame * b.frame, 0, b.frame, b.frame, 0, 0, size, size); g.restore(); }
          else g.drawImage(img, p.frame * b.frame, 0, b.frame, b.frame, dx, dy, size, size);
        }
        void s;
      }
      if (lens) {
        if (lens.follow >= 0 && fly) { const sp = spots().find(q => q.i === lens!.follow); if (sp) { const h = fly.f.bird.frame * 0.5 * scale(); lens.x = sp.x + h; lens.y = sp.y + h; } }
        drawLens(lens);
      }
    },
    hit(x, y) {
      if (!fly) return null;
      const f = fly, b = f.f.bird, s = scale();
      let best: { i: number; d: number } | null = null;
      for (const { i, x: sx, y: sy } of spots()) {
        const w = b.frame * 0.6 * s, h = b.frame * 0.5 * s, cx = sx + b.frame * 0.5 * s, cy = sy + b.frame * 0.5 * s;
        if (Math.abs(x - cx) <= Math.max(w, MIN_TAP) / 2 && Math.abs(y - cy) <= Math.max(h, MIN_TAP) / 2) { const d = Math.hypot(x - cx, y - cy); if (!best || d < best.d) best = { i, d }; }
      }
      if (!best) return null;
      const i = best.i;
      const fresh = !f.gone.has(i); f.gone.add(i);
      return { bird: b, fresh, look(label) {
        const sp = spots().find(q => q.i === i); if (!sp) return;
        lens = { x: sp.x + b.frame * 0.5 * s, y: sp.y + b.frame * 0.5 * s, follow: i, img: birdImage(b), sx: sp.p.frame * b.frame, sy: 0, sw: b.frame, sh: b.frame, label, age: 0, frame: true };
      } };
    },
    lens(x, y, src, sx, sy, sw, sh, label) { lens = { x, y, follow: -1, img: src, sx, sy, sw, sh, label, age: 0 }; },
  };
  return t;
}
