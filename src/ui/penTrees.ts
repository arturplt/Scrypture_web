/** A generated tree painted at its own size on a small canvas, which the pen scales up like its other pixel art. It is repainted only when it grows or the wind moves a part by a pixel. */
import { FOOT, generateTree } from '../domain/trees/generate';
import type { TreeDesign } from '../domain/trees/design';
import { treeAtAge } from '../domain/trees/life';
import { OAK } from '../domain/trees/oakParts';
import { SPECIES } from '../domain/trees/species';
import { saplings } from '../domain/trees/sapling';
import { MAX_SWAY, treePose } from '../domain/trees/pose';

/** The canvas a pen oak needs: the tree's own, with room at the sides for the wind. */
export const OAK_W = OAK.canvas[0] + 2 * MAX_SWAY, OAK_H = OAK.canvas[1];

const images = new Map<string, HTMLImageElement>();
/** A leaf clump in shade: the same pixels, darkened and a little cooled; made once for each picture and shade. */
const shaded = new Map<string, HTMLCanvasElement>();
const inShade = (img: HTMLImageElement, shade: number) => {
  const key = `${shade} ${img.src}`;
  let c = shaded.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d');
    if (!g) return img;
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = shade > 1 ? 'rgba(10, 28, 24, 0.46)' : 'rgba(14, 38, 20, 0.24)';
    g.fillRect(0, 0, c.width, c.height);
    shaded.set(key, c);
  }
  return c;
};
const imageOf = (src: string) => {
  let i = images.get(src);
  if (!i) { i = new Image(); i.src = src; images.set(src, i); }
  return i;
};

export interface PenTree {
  canvas: HTMLCanvasElement;
  design: TreeDesign;
  /** goes up every time the picture changes (0: nothing painted yet) */ version: number;
  /** paint the tree at this age in seconds (null: grown, and staying so) as this wind has it; does nothing when that looks the same as before */
  update(age: number | null, push: number, turb: number, wave: number): void;
}

export function createPenTree(canvas: HTMLCanvasElement, design: TreeDesign): PenTree {
  const sp = SPECIES[design.species] ?? OAK, foot = sp.foot ?? FOOT;
  const tree = generateTree(sp, design.seed, design);
  const src = (file: string) => `${sp.dir}/${file}`;
  const young = saplings(sp, design.seed);
  const imgs = [tree, ...young].flatMap(t => t.parts.map(p => imageOf(src(p.file))));
  const full = document.createElement('canvas');   // (the tree at its own size, before it is shrunk to its age)
  full.width = canvas.width; full.height = canvas.height;
  let shown = '';
  const t: PenTree = {
    canvas, design, version: 0,
    update(age, push, turb, wave) {
      if (!imgs.every(i => i.complete && i.naturalWidth > 0)) return;
      const { tree: now, scale } = age === null ? { tree, scale: 1 } : treeAtAge(tree, age, young);
      const pose = treePose(now, push, turb, wave), key = `${scale}|` + now.parts.map((p, i) => `${p.file}:${p.x},${p.y},${p.w},${p.h}:${pose[i]}`).join();
      if (key === shown) return;
      const out = canvas.getContext('2d'), g = full.getContext('2d');
      if (!out || !g) return;
      shown = key;
      g.imageSmoothingEnabled = out.imageSmoothingEnabled = false;
      g.clearRect(0, 0, full.width, full.height);
      for (const i of now.parts.map((_, i) => i).sort((a, b) => now.parts[a].z - now.parts[b].z)) {
        const p = now.parts[i], x = p.x + MAX_SWAY + pose[i], plain = imageOf(src(p.file)), img = p.shade ? inShade(plain, p.shade) : plain;
        if (p.kind === 'fork') for (let c = 0; c < p.w; c++) g.drawImage(img, c, 0, 1, p.h - foot[c % foot.length], x + c, p.y, 1, p.h - foot[c % foot.length]);   // (never mirrored)
        else if (p.flip) { g.setTransform(-1, 0, 0, 1, x + p.w, p.y); g.drawImage(img, 0, 0, p.sw ?? p.w, p.sh ?? p.h, 0, 0, p.w, p.h); g.setTransform(1, 0, 0, 1, 0, 0); }
        else g.drawImage(img, 0, 0, p.sw ?? p.w, p.sh ?? p.h, x, p.y, p.w, p.h);
      }
      out.clearRect(0, 0, canvas.width, canvas.height);
      if (scale > 0) {   // shrunk towards where it stands
        const gx = sp.ground[0] + MAX_SWAY, gy = sp.ground[1];
        out.drawImage(full, Math.round(gx * (1 - scale)), Math.round(gy * (1 - scale)), Math.round(full.width * scale), Math.round(full.height * scale));
      }
      t.version++;
    },
  };
  return t;
}
