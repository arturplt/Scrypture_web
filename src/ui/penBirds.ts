/** Birds in Bóbr's pen: a bird is painted on its own small canvas, which the pen places on the ground like an oak. It wanders, pecks and now and then flies a short way, inside that canvas. */
import { BIRDS, FRAME, birdUrl, newWanderer, stepWanderer, type BirdSpecies, type Wanderer } from '../domain/birds';

/** a bird's canvas: this many frames wide (the room it wanders in) and a flight arc high */
export const BIRD_ROOM = 5, BIRD_ARC = 30;
export const birdCanvasSize = (b: BirdSpecies): [number, number] => [b.frame * BIRD_ROOM, b.frame + BIRD_ARC];

const images = new Map<string, HTMLImageElement>();
const imageOf = (b: BirdSpecies) => {
  let i = images.get(b.id);
  if (!i) { i = new Image(); i.src = birdUrl(b); images.set(b.id, i); }
  return i;
};

export interface PenBird {
  canvas: HTMLCanvasElement;
  /** goes up every time the picture changes (0: nothing painted yet) */ version: number;
  /** moves the bird `dt` seconds on and repaints (`still`: reduced motion, it just stands; `away`: it is not there, night or a setting) */
  update(dt: number, still: boolean, away: boolean): void;
}

export function createPenBird(canvas: HTMLCanvasElement, b: BirdSpecies, rnd: () => number): PenBird {
  const img = imageOf(b), g = canvas.getContext('2d');
  const w: Wanderer = newWanderer(canvas.width * (0.3 + rnd() * 0.4), rnd);
  let shown = '';
  const t: PenBird = {
    canvas, version: 0,
    update(dt, still, away) {
      if (!g || !img.complete || !img.naturalWidth) return;
      if (!still && !away) stepWanderer(w, dt, canvas.width, rnd);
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
  };
  return t;
}

/** the birds a pen can show: every species up to 64 px (the swans and herons would dwarf an oak) */
export const PEN_BIRDS: readonly BirdSpecies[] = BIRDS.filter(b => b.frame <= 64);
