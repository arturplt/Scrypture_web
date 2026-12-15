/** A generated plant painted at its own size on a small canvas (see domain/flora). It is still, painted once its pictures are in. */
import { generatePlant, type PlantDesign } from '../domain/flora/generate';

const images = new Map<string, HTMLImageElement>();
const imageOf = (file: string) => {
  const src = `/assets/flora/${file}`;
  let i = images.get(src);
  if (!i) { i = new Image(); i.src = src; images.set(src, i); }
  return i;
};

export interface PenPlant {
  canvas: HTMLCanvasElement;
  design: PlantDesign;
  /** goes up every time the picture changes (0: nothing painted yet) */ version: number;
  /** paints the plant when all its pictures are in; does nothing once painted */
  update(): void;
}

/** `box`: paint on a canvas of this size instead of one the plant's own size, the plant standing on its bottom edge in the middle (the pen's, so one spot can grow any plant) */
export function createPenPlant(canvas: HTMLCanvasElement, design: PlantDesign, box?: readonly [number, number]): PenPlant {
  const plant = generatePlant(design.species, design.seed, design);
  canvas.width = box ? box[0] : plant.size[0]; canvas.height = box ? box[1] : plant.size[1];
  const ox = box ? Math.floor((box[0] - plant.size[0]) / 2) : 0, oy = box ? box[1] - plant.size[1] : 0;
  const imgs = plant.parts.map(p => imageOf(p.file));
  const t: PenPlant = {
    canvas, design, version: 0,
    update() {
      if (t.version || !imgs.every(i => i.complete && i.naturalWidth > 0)) return;
      const g = canvas.getContext('2d');
      if (!g) return;
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, canvas.width, canvas.height);
      plant.parts.forEach((p, i) => {
        if (p.flip) { g.setTransform(-1, 0, 0, 1, ox + p.x + p.w, oy + p.y); g.drawImage(imgs[i], 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); }
        else g.drawImage(imgs[i], ox + p.x, oy + p.y);
      });
      t.version++;
    },
  };
  return t;
}
