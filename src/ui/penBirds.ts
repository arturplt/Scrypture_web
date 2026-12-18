/** Birds in Bóbr's pen: a bird is painted on its own small canvas, which the pen places on the ground like an oak. It wanders, pecks and now and then flies a short way, inside that canvas. */
import { BIRDS, FRAME, birdUrl, newWanderer, stepWanderer, type BirdSpecies, type Wanderer } from '../domain/birds';

/** a bird's canvas: this many frames wide (the room it wanders in) and a flight arc high */
export const BIRD_ROOM = 5, BIRD_ARC = 30;
export const birdCanvasSize = (b: BirdSpecies): [number, number] => [b.frame * BIRD_ROOM, b.frame + BIRD_ARC];

const images = new Map<string, HTMLImageElement>();
export const birdImage = (b: BirdSpecies) => {
  let i = images.get(b.id);
  if (!i) { i = new Image(); i.src = birdUrl(b); images.set(b.id, i); }
  return i;
};

export interface PenBird {
  canvas: HTMLCanvasElement;
  /** goes up every time the picture changes (0: nothing painted yet) */ version: number;
  /** moves the bird `dt` seconds on and repaints (`still`: reduced motion, it just stands; `away`: it is not there, night or a setting) */
  update(dt: number, still: boolean, away: boolean): void;
  /** where the bird is on its canvas now (the part to tap), in the canvas's pixels; null while it is not there */
  box(): { x: number; y: number; w: number; h: number } | null;
  /** where the middle of the bird's picture is on its canvas (even while it is away, for a flight to or from there), in the canvas's pixels */
  centre(): { x: number; y: number };
  species(): BirdSpecies;
  /** the wanderer's pose now (for the texture-page path, penWildlife.ts); its x and h are in the canvas's pixels */
  state(): { x: number; h: number; dir: 1 | -1; pose: Wanderer['pose']; frame: number };
  /** the closed ecosystem (`?pen=eco`) moves the bird: this pose is shown instead of the wanderer's own, until `drive(null)` */
  drive(s: { x: number; h: number; dir: 1 | -1; pose: Wanderer['pose']; frame: number } | null): void;
  /** another species in its place (it must have the same frame size, so the canvas stays as it is) */
  setSpecies(b: BirdSpecies): void;
}

export function createPenBird(canvas: HTMLCanvasElement, first: BirdSpecies, rnd: () => number): PenBird {
  let b = first, img = birdImage(b), hidden = false, standing = false;
  const g = canvas.getContext('2d');
  let w: Wanderer = newWanderer(canvas.width * (0.3 + rnd() * 0.4), rnd);
  let shown = '';
  let ext: { x: number; h: number; dir: 1 | -1; pose: Wanderer['pose']; frame: number } | null = null;
  const t: PenBird = {
    canvas, version: 0,
    update(dt, still, away) {
      if (!g || !img.complete || !img.naturalWidth) return;
      hidden = away; standing = still;
      if (ext && !away) Object.assign(w, ext);
      else if (!still && !away) stepWanderer(w, dt, canvas.width, rnd);
      const key = away ? 'away' : still ? 'still' : `${Math.round(w.x)} ${Math.round(w.h)} ${w.frame} ${w.dir}`;
      if (key === shown) return;
      shown = key;
      g.clearRect(0, 0, canvas.width, canvas.height);
      if (!away) {
        const f = still ? FRAME.idle : w.frame, x = Math.round(w.x - b.frame / 2), y = Math.round(canvas.height - b.ground - (still ? 0 : w.h));
        g.imageSmoothingEnabled = false;
        g.save();
        if (!still && w.dir < 0) { g.translate(Math.round(w.x) * 2, 0); g.scale(-1, 1); }
        g.drawImage(img, f * b.frame, 0, b.frame, b.frame, x, y, b.frame, b.frame);
        g.restore();
      }
      t.version++;
    },
    box() {
      if (hidden || !img.complete || !img.naturalWidth) return null;
      const m = b.frame * 0.2, y = canvas.height - b.ground - (standing ? 0 : w.h);   // (the frame has empty edges: the box is the bird's middle)
      return { x: w.x - b.frame / 2 + m, y: y + b.frame * 0.25, w: b.frame - 2 * m, h: b.ground - b.frame * 0.25 };
    },
    centre() { return { x: w.x, y: canvas.height - b.ground - (standing ? 0 : w.h) + b.frame / 2 }; },
    drive(s) { ext = s; },
    species: () => b,
    state: () => ({ x: w.x, h: w.h, dir: w.dir, pose: w.pose, frame: w.frame }),
    setSpecies(next) {
      if (next.frame !== b.frame) return;
      b = next; img = birdImage(b); w = newWanderer(canvas.width * (0.3 + rnd() * 0.4), rnd); shown = '';
    },
  };
  return t;
}

/** the birds a pen can show: every species up to 64 px (the swans and herons would dwarf an oak) */
export const PEN_BIRDS: readonly BirdSpecies[] = BIRDS.filter(b => b.frame <= 64);
