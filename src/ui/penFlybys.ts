/**
 * Birds flying over Bóbr's pen: now and then a bird, or a flock, crosses the sky on a canvas laid over the scene. Each can be tapped (`hit`) and caught.
 * Drawn at a whole number of device pixels per sprite pixel, like the rest of the pen's pixel art. Quiet while the sky is dark, the setting is off, or motion is reduced.
 */
import { BIRDS, FLARE_FRAME, FLIGHT_CYCLE, FRAME, type BirdSpecies } from '../domain/birds';
import { createFlyby } from '../domain/birdFlocks';
import { pickSpecies, type BirdBook } from '../domain/birdCollection';
import { birdImage } from './penBirds';
import { FRAME_H, FRAME_W, frameHole, frameSprite, iconSprite } from './penScopeFrame';

type Flyby = NonNullable<ReturnType<typeof createFlyby>>;
/** the binoculars' view: a viewfinder frame with the picture at twice its size inside and the rest of the pen dimmed, and a label over it; it follows a flyer (`follow`: its place in the flock), or stays where a walker was */
interface Lens { x: number; y: number; follow: number; img: CanvasImageSource; sx: number; sy: number; sw: number; sh: number; label: string; age: number; frame?: boolean }
const LENS_SECS = 3, ZOOM = 2;

/** a bird of the pen's ground that is leaving (flies up and off the screen) or arriving (flies in from off the screen and lands where it stands), drawn on the sky canvas for the length of the flight */
interface Mover { key: string; bird: BirdSpecies; x: number; y: number; /** css pixels per sprite pixel */ s: number; mode: 'leave' | 'arrive' | 'up' | 'sit' | 'down'; dir: number; t: number; dur: number; fromX: number; fromY: number; toX: number; toY: number; onLand?: () => void;
  /** a bird on a branch: where the perch is now (it moves with the tree as the ground slides; null: out of sight), where the ground it came from is, and how long it sits */ perch?: () => { x: number; y: number } | null; ground?: () => { x: number; y: number } | null; sit?: number; /** clinging to a trunk, head up, on this side of it (-1 left, 1 right): drawn turned a quarter, pecking */ stem?: -1 | 1 }
/** the picture a mover shows: wings beating in flight, a flare to land, and on a branch standing, now and then pecking */
const frameOf = (m: Mover) => (m.mode === 'sit' && m.stem ? FRAME.eat : m.mode === 'sit' ? (Math.floor(m.t * 1.5) % 5 === 3 ? FRAME.eat : FRAME.idle) : (m.mode === 'arrive' || m.mode === 'down') && m.t / m.dur > 0.9 ? FLARE_FRAME : FLIGHT_CYCLE[Math.floor(m.t * 12) % 4]);

/** where the sun is, for the one bird of the day: it crosses the pen with the sun, rising on the left and gone as the sun sets, so it never has to vanish when night comes. `x` 0 (left edge of the sky) .. 1, `up` how high (below 0: night), `day` a number for today */
export interface Sun { x: number; up: number; day: number }
/** a small seeded random: the same bird every time on the same day */
const seeded = (seed: number) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export interface PenFlybys {
  /** a ground bird takes off from this point (the middle of its picture, css pixels) and flies off the screen */
  leave(key: string, bird: BirdSpecies, x: number, y: number, s: number): void;
  /** a ground bird flies up to a branch (`perch` says where it is, as the tree slides by), sits there a while and flies back down to `ground`; `onLand` when it is back (or has had to give up) */
  perch(key: string, bird: BirdSpecies, x: number, y: number, s: number, perch: () => { x: number; y: number } | null, ground: () => { x: number; y: number } | null, sit: number, onLand: () => void, stem?: -1 | 1): void;
  /** a bird flies in from off the screen and lands at this point; `onLand` when it has (or when the flight is put away) */
  arrive(key: string, bird: BirdSpecies, x: number, y: number, s: number, onLand: () => void): void;
  /** the canvas's size in css pixels and the device's pixel ratio (call again when either changes) */
  resize(w: number, h: number, dpr: number): void;
  /** `on`: new ones may come and the ones flying go on; off: any in the sky are put away */
  update(dt: number, on: boolean, still: boolean, sun?: Sun): void;
  /** the bird under this point (css pixels from the canvas's top left), if any, and a function that looks at it through the binoculars (a magnified view with a label above; the bird stays and flies on) */
  hit(x: number, y: number): { bird: BirdSpecies; /** not looked at before (so it counts as one more sighting) */ fresh: boolean; /** `quiet`: only count it, with no view of its own (the scope shows it) */ look(label: string, quiet?: boolean): void } | null;
  /** the flyers now in the sky, for the scope: where each is (centre, css pixels from the canvas's top left), how big, and its picture */
  visible(): { key: string; x: number; y: number; size: number; img: CanvasImageSource; sx: number; sw: number; flip: boolean }[];
  /** binoculars on a bird that is not a flyer: a copy of its picture (`sx, sy, sw, sh` of `src`) magnified at this point */
  lens(x: number, y: number, src: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, label: string): void;
}

/** seconds between flybys: the first a little sooner, and on the intro screen sooner still */
const FIRST = [8, 18] as const, FIRST_INTRO = [5, 9] as const, GAP = [22, 50] as const, GAP_INTRO = [12, 24] as const;
/** a bird is at least this big to tap, in css pixels */
const MIN_TAP = 44;

export function createPenFlybys(canvas: HTMLCanvasElement, book: () => BirdBook, intro: boolean, rnd: () => number = Math.random, front?: HTMLCanvasElement | null): PenFlybys {
  const g = canvas.getContext('2d');
  /** the canvas over the grass, for what is near (a bird flying low, the ground birds taking off, landing and sitting on a branch, the binoculars' view); without one everything is on `canvas` */
  const tc = front ?? canvas, gt = front ? front.getContext('2d') : g;
  const movers: Mover[] = [];
  let cssW = 0, cssH = 0, dpr = 1, k = 1, fly: { f: Flyby; gone: Set<number>; /** a near flyer: twice the size, low, over the grass (the others are far, behind the trees) */ near: boolean } | null = null, wait = 0, started = false, lens: Lens | null = null, drawn = false;
  const between = (r: readonly [number, number]) => r[0] + rnd() * (r[1] - r[0]);
  /** css pixels in one sprite pixel */
  const scale = () => k / dpr;
  /** the same for the flock now flying: a near one is drawn twice as big */
  const mul = () => (fly?.near ? 2 : 1);
  const fs = () => scale() * mul();
  /** the sprite pixels' size: 1x, one css pixel for each sprite pixel (a whole number of device pixels), never larger: the birds are far off, in the sky */
  const sizeIt = () => { k = Math.max(1, Math.round(dpr)); };
  const spots = () => {
    if (!fly) return [];
    const s = fs(), width = cssW / s;
    return fly.f.positions(width).map((p, i) => ({ i, p, x: p.x * s, y: (p.y - 22) * s + cssH * (fly!.near ? 0.22 : 0.04) }));
  };

  /** the day's two set crossings: the first once the sun is a fifth of the way across, going with it (left to right), the second at four fifths, coming back */
  let daily: { key: number; flown: number } | null = null;
  const DAILY_AT = [0.2, 0.8] as const;
  function start(r: () => number = rnd, alone = false, heading?: -1 | 1) {
    const b = pickSpecies(book(), r, [], BIRDS);
    // a bird that has a flock of its own flies in it; the others fly alone, or in a loose party now and then
    const f = createFlyby([b], r, true, alone || r() < 0.5 ? 1 : undefined, heading);
    if (f) fly = { f, gone: new Set(), near: !!front && !alone && r() < 0.4 };
  }

  // the viewfinder: a figure-eight frame (sprite) laid over the pen; everything outside it is dimmed, and the bird inside is drawn twice its size
  let dimCv: HTMLCanvasElement | null = null;

  function drawLens(l: Lens) {
    const g = gt, canvas = tc;
    if (!g) return;
    const hole = frameHole(), frameImg = frameSprite(), iconImg = iconSprite();
    const sc = Math.max(1, Math.round(dpr)), fw = FRAME_W * sc, fh = FRAME_H * sc;   // (the frame at a whole number of device pixels per sprite pixel)
    const a = Math.max(0, Math.min(1, (LENS_SECS - l.age) / 0.4, l.age / 0.12 + 0.2));
    const cx = Math.round(Math.min(Math.max(l.x * dpr, fw / 2), canvas.width - fw / 2)), cy = Math.round(Math.min(Math.max(l.y * dpr, fh / 2), canvas.height - fh / 2)), fx = cx - Math.round(fw / 2), fy = cy - Math.round(fh / 2);
    g.save(); g.globalAlpha = a;
    // everything outside the viewfinder is dimmed
    if (hole && typeof document !== 'undefined') {
      if (!dimCv) dimCv = document.createElement('canvas');
      if (dimCv.width !== canvas.width || dimCv.height !== canvas.height) { dimCv.width = canvas.width; dimCv.height = canvas.height; }
      const dg = dimCv.getContext('2d');
      if (dg) {
        dg.globalCompositeOperation = 'source-over'; dg.clearRect(0, 0, dimCv.width, dimCv.height);
        dg.fillStyle = 'rgba(6, 12, 8, 0.62)'; dg.fillRect(0, 0, dimCv.width, dimCv.height);
        dg.globalCompositeOperation = 'destination-out'; dg.imageSmoothingEnabled = false; dg.drawImage(hole.canvas, fx, fy, fw, fh);
        g.drawImage(dimCv, 0, 0);
      }
    } else { g.fillStyle = 'rgba(6, 12, 8, 0.62)'; g.fillRect(0, 0, canvas.width, canvas.height); }
    // the bird inside, twice its size, kept within the frame's inside
    g.save();
    if (hole) { g.beginPath(); g.rect(fx + hole.box.x * sc, fy + hole.box.y * sc, hole.box.w * sc, hole.box.h * sc); g.clip(); }
    g.imageSmoothingEnabled = false;
    const z = ZOOM * k, w = l.sw * z, h = l.sh * z;
    try { g.drawImage(l.img, l.sx, l.sy, l.sw, l.sh, Math.round(cx - w / 2), Math.round(cy - h / 2), Math.round(w), Math.round(h)); } catch { /* (not drawable yet) */ }
    g.restore();
    g.imageSmoothingEnabled = false;
    if (frameImg) g.drawImage(frameImg, fx, fy, fw, fh);
    // the label over the frame, with the binoculars' icon
    const fs = Math.round(8 * dpr); g.font = `${fs}px "Press Start 2P", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const ic = iconImg ? 32 * sc : 0, tw = g.measureText(l.label).width, gap = 4 * dpr, bh = Math.max(fs + 6 * dpr, ic), bw = tw + (ic ? ic + gap : 0) + 8 * dpr;
    const by = Math.max(0, fy - bh - 4 * dpr), bx = Math.min(Math.max(cx - bw / 2, 0), canvas.width - bw);
    g.fillStyle = 'rgba(20, 38, 24, 0.86)'; g.fillRect(Math.round(bx), Math.round(by), Math.round(bw), Math.round(bh));
    if (ic) g.drawImage(iconImg!, Math.round(bx + 4 * dpr), Math.round(by + (bh - ic) / 2), ic, ic);
    g.fillStyle = '#ffe982'; g.fillText(l.label, Math.round(bx + 4 * dpr + (ic ? ic + gap : 0) + tw / 2), Math.round(by + bh / 2));
    g.restore();
  }

  const t: PenFlybys = {
    resize(w, h, ratio) {
      cssW = w; cssH = h; dpr = ratio; sizeIt();
      canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
      if (front) { front.width = canvas.width; front.height = canvas.height; }
      drawn = false;
    },
    update(dt, on, still, sun) {
      if (!g || !(cssW > 0)) return;
      if (!started) { started = true; wait = between(intro ? FIRST_INTRO : FIRST); }
      if (!on) {
        fly = null;
        for (let i = movers.length - 1; i >= 0; i--) {   // (night comes: those taking off go on; those on a branch fly off the screen too; those coming in give up)
          const m = movers[i];
          if (m.mode === 'leave') continue;
          if (m.mode === 'sit' || m.mode === 'up' || m.mode === 'down') { m.mode = 'leave'; m.dir = m.x < cssW / 2 ? -1 : 1; m.fromX = m.x; m.fromY = m.y; m.t = 0; m.dur = 3; const land = m.onLand; m.onLand = undefined; land?.(); continue; }
          movers.splice(i, 1); m.onLand?.();
        }
      }
      else if (sun) {   // by day: two set crossings (there, and back the other way), and others between at random
        if (!daily || daily.key !== sun.day) { daily = { key: sun.day, flown: 0 }; fly = null; }
        if (!still && !fly && sun.up > 0) {
          if (daily.flown < 2 && sun.x >= DAILY_AT[daily.flown]) { start(seeded(sun.day * 7919 + 13 + daily.flown * 101), true, daily.flown ? -1 : 1); daily.flown++; wait = between(intro ? GAP_INTRO : GAP); }
          else { wait -= dt; if (wait <= 0) { start(); wait = between(intro ? GAP_INTRO : GAP); } }
        }
        if (fly && !fly.f.step(dt, cssW / fs())) fly = null;
        if (sun.up <= 0) fly = null;
      }
      else if (!fly && !still) { wait -= dt; if (wait <= 0) { start(); wait = between(intro ? GAP_INTRO : GAP); } }
      if (!sun && fly && !fly.f.step(dt, cssW / fs())) fly = null;
      for (let i = movers.length - 1; i >= 0; i--) {   // (the birds taking off or coming in)
        const m = movers[i]; m.t += dt;
        const q = Math.min(1, m.t / m.dur);
        if (m.mode === 'leave') {   // climbs, picking up speed, towards the nearest side
          const e = q * q;
          m.x = m.fromX + m.dir * (e * cssW * 0.9 + m.t * 40); m.y = m.fromY - (m.t * 55 + e * cssH * 0.35);
          if (m.x < -m.bird.frame * m.s || m.x > cssW + m.bird.frame * m.s || m.y < -m.bird.frame * m.s || m.t > 8) movers.splice(i, 1);
        } else if (m.mode === 'up' || m.mode === 'down' || m.mode === 'sit') {   // to a branch and back
          const goal = m.mode === 'down' ? m.ground?.() : m.perch?.();
          if (!goal) { movers.splice(i, 1); m.onLand?.(); continue; }   // (the tree has slid out of sight)
          if (m.mode === 'sit') { m.x = goal.x; m.y = goal.y - (m.stem ? 0 : m.bird.frame * m.s * 0.2); if (m.t >= (m.sit ?? 10)) { m.mode = 'down'; m.t = 0; m.fromX = m.x; m.fromY = m.y; const g2 = m.ground?.(); m.dur = Math.max(0.9, Math.hypot((g2?.x ?? m.x) - m.x, (g2?.y ?? m.y) - m.y) / 110); } continue; }
          const e = 1 - (1 - q) * (1 - q), ty = goal.y - (m.mode === 'up' && !m.stem ? m.bird.frame * m.s * 0.2 : 0);
          m.dir = goal.x >= m.fromX ? 1 : -1;
          m.x = m.fromX + (goal.x - m.fromX) * e; m.y = m.fromY + (ty - m.fromY) * e - Math.sin(Math.PI * q) * 12 * m.s;
          if (q >= 1) { if (m.mode === 'down') { movers.splice(i, 1); m.onLand?.(); } else { m.mode = 'sit'; m.t = 0; } }
        } else {   // comes in from the side, sinks to its place, and flares to land
          const e = 1 - (1 - q) * (1 - q);
          m.x = m.fromX + (m.toX - m.fromX) * e; m.y = m.fromY + (m.toY - m.fromY) * e - Math.sin(Math.PI * q) * 14 * m.s;
          if (q >= 1) { movers.splice(i, 1); m.onLand?.(); }
        }
      }
      if (lens) { lens.age += dt; if (lens.age > LENS_SECS || !on) lens = null; }
      if (!fly && !lens && !movers.length) { if (drawn) { g.clearRect(0, 0, canvas.width, canvas.height); gt?.clearRect(0, 0, tc.width, tc.height); drawn = false; } return; }
      drawn = true;
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.imageSmoothingEnabled = false;
      if (gt && gt !== g) { gt.clearRect(0, 0, tc.width, tc.height); gt.imageSmoothingEnabled = false; }
      if (fly) {
        const b = fly.f.bird, img = birdImage(b), s = fs(), g = fly.near && gt ? gt : canvas.getContext('2d')!;
        if (img.complete && img.naturalWidth) for (const { p, x, y } of spots()) {
          const dx = Math.round(x * dpr), dy = Math.round(y * dpr), size = b.frame * k * mul();
          if (p.direction < 0) { g.save(); g.translate(dx + size, dy); g.scale(-1, 1); g.drawImage(img, p.frame * b.frame, 0, b.frame, b.frame, 0, 0, size, size); g.restore(); }
          else g.drawImage(img, p.frame * b.frame, 0, b.frame, b.frame, dx, dy, size, size);
        }
        void s;
      }
      { const g = gt!;
      for (const m of movers) {
        const img = birdImage(m.bird); if (!(img.complete && img.naturalWidth)) continue;
        const fr = frameOf(m);
        const size = m.bird.frame * m.s * dpr, dx = Math.round(m.x * dpr - size / 2), dy = Math.round(m.y * dpr - size / 2);
        if (m.mode === 'sit' && m.stem) {   // clinging to the trunk: turned a quarter, head up, its belly to the wood
          const hammer = m.t % 2.4 < 1.2 && Math.floor((m.t % 2.4) * 9) % 2 ? 3 * m.s * dpr : 0;   // (in bursts it strikes: the whole bird knocks in towards the wood and back)
          g.save(); g.translate(Math.round(m.x * dpr + (m.stem > 0 ? -hammer : hammer)), Math.round(m.y * dpr)); g.rotate(m.stem > 0 ? Math.PI / 2 : -Math.PI / 2); if (m.stem > 0) g.scale(-1, 1);
          g.drawImage(img, fr * m.bird.frame, 0, m.bird.frame, m.bird.frame, -size / 2, -size / 2, size, size); g.restore();
        } else if (m.dir < 0) { g.save(); g.translate(dx + size, dy); g.scale(-1, 1); g.drawImage(img, fr * m.bird.frame, 0, m.bird.frame, m.bird.frame, 0, 0, size, size); g.restore(); }
        else g.drawImage(img, fr * m.bird.frame, 0, m.bird.frame, m.bird.frame, dx, dy, size, size);
      }
      }
      if (lens) {
        if (lens.follow >= 0 && fly) { const sp = spots().find(q => q.i === lens!.follow); if (sp) { const h = fly.f.bird.frame * 0.5 * fs(); lens.x = sp.x + h; lens.y = sp.y + h; } }
        drawLens(lens);
      }
    },
    hit(x, y) {
      if (!fly) return null;
      const f = fly, b = f.f.bird, s = fs();
      let best: { i: number; d: number } | null = null;
      for (const { i, x: sx, y: sy } of spots()) {
        const w = b.frame * 0.6 * s, h = b.frame * 0.5 * s, cx = sx + b.frame * 0.5 * s, cy = sy + b.frame * 0.5 * s;
        if (Math.abs(x - cx) <= Math.max(w, MIN_TAP) / 2 && Math.abs(y - cy) <= Math.max(h, MIN_TAP) / 2) { const d = Math.hypot(x - cx, y - cy); if (!best || d < best.d) best = { i, d }; }
      }
      if (!best) return null;
      const i = best.i;
      const fresh = !f.gone.has(i); f.gone.add(i);
      return { bird: b, fresh, look(label, quiet) {
        const sp = quiet ? undefined : spots().find(q => q.i === i); if (!sp) return;
        lens = { x: sp.x + b.frame * 0.5 * s, y: sp.y + b.frame * 0.5 * s, follow: i, img: birdImage(b), sx: sp.p.frame * b.frame, sy: 0, sw: b.frame, sh: b.frame, label, age: 0, frame: true };
      } };
    },
    leave(key, bird, x, y, s) {
      const dir = x < cssW / 2 ? -1 : 1;
      movers.push({ key, bird, x, y, s, mode: 'leave', dir, t: 0, dur: 3, fromX: x, fromY: y, toX: x, toY: y });
    },
    perch(key, bird, x, y, s, perch, ground, sit, onLand, stem) {
      const to = perch();
      if (!to) { onLand(); return; }
      movers.push({ key, bird, x, y, s, mode: 'up', dir: to.x >= x ? 1 : -1, t: 0, dur: Math.max(0.9, Math.hypot(to.x - x, to.y - y) / 110), fromX: x, fromY: y, toX: to.x, toY: to.y, onLand, perch, ground, sit, stem });
    },
    arrive(key, bird, x, y, s, onLand) {
      const dir = x < cssW / 2 ? 1 : -1, off = bird.frame * s;   // (from the nearer side, flying inwards)
      const fromX = dir > 0 ? -off : cssW + off, fromY = Math.max(off, y - cssH * 0.25);
      movers.push({ key, bird, x: fromX, y: fromY, s, mode: 'arrive', dir, t: 0, dur: Math.max(1.4, Math.hypot(x - fromX, y - fromY) / 150), fromX, fromY, toX: x, toY: y, onLand });
    },
    visible() {
      const out: { key: string; x: number; y: number; size: number; img: CanvasImageSource; sx: number; sw: number; flip: boolean }[] = [];
      for (const m of movers) { const img = birdImage(m.bird); if (img.complete && img.naturalWidth) out.push({ key: m.key, x: m.x, y: m.y, size: m.bird.frame * m.s, img, sx: frameOf(m) * m.bird.frame, sw: m.bird.frame, flip: m.dir < 0 }); }
      if (!fly) return out;
      const b = fly.f.bird, img = birdImage(b), s = fs();
      if (!(img.complete && img.naturalWidth)) return out;
      return out.concat(spots().map(({ i, p, x, y }) => ({ key: `f${i}:${b.id}`, x: x + b.frame * 0.5 * s, y: y + b.frame * 0.5 * s, size: b.frame * s, img, sx: p.frame * b.frame, sw: b.frame, flip: p.direction < 0 })));
    },
    lens(x, y, src, sx, sy, sw, sh, label) { lens = { x, y, follow: -1, img: src, sx, sy, sw, sh, label, age: 0 }; },
  };
  return t;
}
