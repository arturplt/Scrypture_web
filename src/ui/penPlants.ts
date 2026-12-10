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

export function createPenPlant(canvas: HTMLCanvasElement, design: PlantDesign): PenPlant {
  const plant = generatePlant(design.species, design.seed, design);
  canvas.width = plant.size[0]; canvas.height = plant.size[1];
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
        if (p.flip) { g.setTransform(-1, 0, 0, 1, p.x + p.w, p.y); g.drawImage(imgs[i], 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); }
        else g.drawImage(imgs[i], p.x, p.y);
      });
      t.version++;
    },
  };
  return t;
}
