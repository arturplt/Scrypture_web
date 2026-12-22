/** A generated tree painted at its own size on a small canvas, which the pen scales up like its other pixel art. It is repainted only when it grows or the wind moves a part by a pixel. */
import { bareFile } from '../domain/trees/bare';
import { FOOT, generateTree } from '../domain/trees/generate';
import type { TreeDesign } from '../domain/trees/design';
import { treeAtAge } from '../domain/trees/life';
import { OAK } from '../domain/trees/oakParts';
import { SPECIES } from '../domain/trees/species';
import { saplings } from '../domain/trees/sapling';
import { MAX_SWAY, treePose } from '../domain/trees/pose';

/** The canvas a pen tree needs: the widest species' own, with room at the sides for the wind (each tree is centred on it). */
export const OAK_W = Math.max(...Object.values(SPECIES).map(sp => sp.canvas[0])) + 2 * MAX_SWAY, OAK_H = OAK.canvas[1];

/** What a tree needs from its surroundings, so it can be painted by the page or by a worker (which has no <img> or <canvas>: pictures come as bitmaps, canvases as OffscreenCanvas). */
export type CanvasLike = HTMLCanvasElement | OffscreenCanvas;
type Ctx2 = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** a picture that is there when `complete` is true; in a worker `bitmap` is what is really drawn */
export interface ImageLike { src: string; complete: boolean; naturalWidth: number; naturalHeight: number; bitmap?: ImageBitmap }
export interface TreeEnv { imageOf(src: string): ImageLike; makeCanvas(w: number, h: number): CanvasLike }
const pageEnv: TreeEnv = {
  imageOf: src => { let i = pageImages.get(src); if (!i) { i = new Image(); i.src = src; pageImages.set(src, i); } return i; },
  makeCanvas: (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; },
};
const pageImages = new Map<string, HTMLImageElement>();
let env: TreeEnv = pageEnv;
export const setTreeEnv = (e: TreeEnv) => { env = e; };
const pic = (i: ImageLike | CanvasLike): CanvasImageSource => ((i as ImageLike).bitmap ?? i) as CanvasImageSource;
const ctx2 = (c: CanvasLike, opts?: CanvasRenderingContext2DSettings): Ctx2 | null => (c as HTMLCanvasElement).getContext('2d', opts) as Ctx2 | null;
/** A leaf clump in shade: the same pixels, darkened and a little cooled; made once for each picture and shade. */
const shaded = [new WeakMap<ImageLike, CanvasLike>(), new WeakMap<ImageLike, CanvasLike>()];
const inShade = (img: ImageLike, shade: number): ImageLike | CanvasLike => {
  const kept = shaded[shade > 1 ? 1 : 0];
  let c = kept.get(img);
  if (!c) {
    c = env.makeCanvas(img.naturalWidth, img.naturalHeight);
    const g = ctx2(c);
    if (!g) return img;
    g.drawImage(pic(img), 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = shade > 1 ? 'rgba(10, 28, 24, 0.46)' : 'rgba(14, 38, 20, 0.24)';
    g.fillRect(0, 0, c.width, c.height);
    kept.set(img, c);
  }
  return c;
};
/** For each row of a picture, where its opaque pixels start and end (null: none); made once for each picture. A narrowing trunk is drawn from these, so a thin row is never a sample of the empty edge. */
const spans = new Map<string, ({ from: number; to: number } | null)[]>();
const spansOf = (img: ImageLike) => {
  let s = spans.get(img.src);
  if (!s) {
    const c = env.makeCanvas(img.naturalWidth, img.naturalHeight);
    const g = ctx2(c, { willReadFrequently: true });
    s = [];
    if (g) {
      g.drawImage(pic(img), 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      for (let y = 0; y < c.height; y++) {
        let from = -1, to = -1;
        for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 40) { if (from < 0) from = x; to = x; }
        s.push(from < 0 ? null : { from, to });
      }
    }
    spans.set(img.src, s);
  }
  return s;
};
const imageOf = (src: string): ImageLike => env.imageOf(src);

export interface PenTree {
  canvas: CanvasLike;
  design: TreeDesign;
  /** goes up every time the picture changes (0: nothing painted yet) */ version: number;
  /** paint the tree at this age in seconds (null: grown, and staying so) as this wind has it; does nothing when that looks the same as before */
  update(age: number | null, push: number, turb: number, wave: number): void;
}

/** The size of the canvas a tree painted at this share of its own size (see penLod.ts) needs. */
export const oakCanvasSize = (scale: number): [number, number] => [Math.ceil(OAK_W * scale), Math.ceil(OAK_H * scale)];

/** `scale`: paint at this share of the tree's own size (1 or 0.5, for far trees); `canvas` must be `oakCanvasSize(scale)`. The parts are drawn through a transform, so what they are placed by (and what `perchPoints` finds) stays in the tree's own pixels. */
export function createPenTree(canvas: CanvasLike, design: TreeDesign, scale = 1): PenTree {
  const sp = SPECIES[design.species] ?? OAK, foot = sp.foot ?? FOOT;
  const tree = generateTree(sp, design.seed, design), pad = Math.floor((OAK_W - sp.canvas[0]) / 2);   // (the tree stands in the middle, so every species has room for the wind)
  const src = (file: string) => `${sp.dir}/${file}`;
  const found = new Map<string, ImageLike>();   // (asked for every part at every step of the wind)
  const pictureOf = (file: string) => {
    let i = found.get(file);
    if (i) return i;
    const plain = plainOf(file), bare = file !== plain ? imageOf(src(file)) : undefined;
    i = bare && bare.complete && bare.naturalWidth > 0 ? bare : imageOf(src(plain));
    if (!bare || bare.complete) found.set(file, i);
    return i;
  };
  const young = saplings(sp, design.seed, design.form);
  const plainOf = (file: string) => { const o = file.replace(/_bare\.png$/, '.png'); return o !== file && bareFile(sp.id, o) === file ? o : file; };   // (only a swapped picture: the poplar's, ash's and beech's boughs are called _bare to begin with)   // (the picture a bare one stands in for)
  const imgs = [tree, ...young].flatMap(t => t.parts.map(p => imageOf(src(plainOf(p.file)))));
  // (the bare pictures are only a swap: they load on the side, and a part whose bare picture is not there (yet, or at all) is drawn as it is, so they never hold the tree back)
  for (const t of [tree, ...young]) for (const p of t.parts) { const b = bareFile(sp.id, plainOf(p.file)); if (b) imageOf(src(b)); }
  const full = env.makeCanvas(canvas.width, canvas.height);   // (the tree at its own size, before it is shrunk to its age)
  const extras = [tree, ...young].flatMap(t => t.parts.map(p => bareFile(sp.id, plainOf(p.file)))).filter((b): b is string => !!b).map(b => imageOf(src(b)));
  let shown = '', asked = '';
  // A grown tree's trunk is drawn a row at a time and its forks a column at a time, but the wind only shifts them whole: each is put together once.
  const whole = new Map<number, { art: CanvasLike; l: number; of: ImageLike }>();
  const t: PenTree = {
    canvas, design, version: 0,
    update(age, push, turb, wave) {
      const ask = `${age},${push},${turb},${wave}`;
      if (ask === asked) return;   // (the same moment again)
      if (!imgs.every(i => i.complete && i.naturalWidth > 0)) return;
      if (extras.every(i => i.complete)) asked = ask;
      const { tree: now, scale: grown } = age === null ? { tree, scale: 1 } : treeAtAge(tree, age, young);
      const pose = treePose(now, push, turb, wave), key = age === null
        ? `${pose.join()}|${found.size}`   // (a grown tree's parts are always the same: only where the wind has them, and pictures still coming in, can differ)
        : `${grown}|` + now.parts.map((p, i) => `${pictureOf(p.file).src.slice(-12)}:${p.x},${p.y},${p.w},${p.h}:${pose[i]}`).join();
      if (key === shown) return;
      const out = ctx2(canvas), g = ctx2(full);
      if (!out || !g) return;
      shown = key;
      g.imageSmoothingEnabled = out.imageSmoothingEnabled = false;
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.clearRect(0, 0, full.width / scale, full.height / scale);
      const part = (g: Ctx2, i: number, x: number) => {
        const p = now.parts[i], plain = pictureOf(p.file), img = pic(p.shade ? inShade(plain, p.shade) : plain);
        if (p.rows) { for (let r = 0; r < p.rows.length; r++) { const o = p.rows[r]; const rowsOf = o.w < plain.naturalWidth ? spansOf(plain) : [], sp2 = rowsOf[o.sy] ?? rowsOf[o.sy - 1] ?? rowsOf[o.sy - 2] ?? rowsOf[o.sy + 1];   // (an empty row of the picture takes the one next to it, so the trunk has no gap)
          if (rowsOf.length) { if (sp2) { const width = sp2.to - sp2.from + 1, dw = Math.max(1, Math.round(width * o.w / plain.naturalWidth)), dx = x + o.x + Math.round((o.w - dw) / 2); g.drawImage(img, sp2.from, o.sy, width, 1, dx, p.y + r, dw, 1); } }
          else g.drawImage(img, 0, o.sy, plain.naturalWidth, 1, x + o.x, p.y + r, o.w, 1); } }   // (a bent or narrowing trunk, a row at a time)
        else if (p.kind === 'fork') for (let c = 0; c < p.w; c++) g.drawImage(img, c, 0, 1, p.h - foot[c % foot.length], x + c, p.y, 1, p.h - foot[c % foot.length]);   // (never mirrored)
        else if (p.flip) { g.setTransform(-scale, 0, 0, scale, scale * (x + p.w), scale * p.y); g.drawImage(img, 0, 0, p.sw ?? p.w, p.sh ?? p.h, 0, 0, p.w, p.h); g.setTransform(scale, 0, 0, scale, 0, 0); }
        else g.drawImage(img, 0, 0, p.sw ?? p.w, p.sh ?? p.h, x, p.y, p.w, p.h);
      };
      for (const i of now.parts.map((_, i) => i).sort((a, b) => now.parts[a].z - now.parts[b].z)) {
        const p = now.parts[i], x = p.x + pad + pose[i];
        if (now !== tree || scale !== 1 || !(p.rows || p.kind === 'fork')) { part(g, i, x); continue; }
        const plain = pictureOf(p.file), had = whole.get(i);
        let c = had && had.of === plain ? had : undefined;
        if (!c) {
          const l = p.rows ? Math.floor(Math.min(...p.rows.map(o => o.x))) - 1 : 0, r = p.rows ? Math.ceil(Math.max(...p.rows.map(o => o.x + o.w))) + 1 : p.w;
          const art = env.makeCanvas(r - l, p.rows?.length ?? p.h), cg = ctx2(art);
          if (!cg) { part(g, i, x); continue; }
          cg.imageSmoothingEnabled = false;
          cg.translate(-(p.x + l), -p.y);
          part(cg, i, p.x);
          whole.set(i, c = { art, l, of: plain });
        }
        g.drawImage(pic(c.art), x + c.l, p.y);
      }
      out.clearRect(0, 0, canvas.width, canvas.height);
      if (grown > 0) {   // shrunk towards where it stands
        const gx = (sp.ground[0] + pad) * scale, gy = sp.ground[1] * scale;
        out.drawImage(pic(full), Math.round(gx * (1 - grown)), Math.round(gy * (1 - grown)), Math.round(full.width * grown), Math.round(full.height * grown));
      }
      t.version++;
    },
  };
  return t;
}

/** each picture's opaque pixels (made once): to tell whether a point is under a leaf */
const alphas = new Map<string, { w: number; a: Uint8Array }>();
const alphaOf = (img: ImageLike) => {
  let r = alphas.get(img.src);
  if (!r) {
    const c = env.makeCanvas(img.naturalWidth, img.naturalHeight), g = ctx2(c, { willReadFrequently: true }), a = new Uint8Array(c.width * c.height);
    if (g) { g.drawImage(pic(img), 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] > 40 ? 1 : 0; }
    r = { w: c.width, a }; alphas.set(img.src, r);
  }
  return r;
};
const perches = new Map<TreeDesign, { x: number; y: number }[]>();
/**
 * Places a bird can sit: flat stretches of a grown tree's top outline (a cluster of leaves, a bough's tip), in the tree canvas's own pixels (null until the pictures have loaded). The wind moves the boughs by a pixel or two and the young tree is smaller; a bird on a branch is not that exact.
 */
export function perchPoints(design: TreeDesign): { x: number; y: number }[] | null {
  const known = perches.get(design);
  if (known) return known;
  const sp = SPECIES[design.species] ?? OAK, tree = generateTree(sp, design.seed, design), pad = Math.floor((OAK_W - sp.canvas[0]) / 2), out: { x: number; y: number }[] = [];
  // the tree's outline: the highest opaque pixel in each column, over every part; flat stretches of it are places to stand too (on a cluster of leaves, a bough's tip). A point on a bough under leaves is not one: the bird would be hidden in the foliage
  const W = OAK_W, top = new Int16Array(W).fill(OAK_H);
  for (const q of tree.parts) {
    const img = imageOf(`${sp.dir}/${q.file}`);
    if (!(img.complete && img.naturalWidth > 0)) return null;
    const px = alphaOf(img);
    for (let lx = 0; lx < q.w && lx < px.w; lx++) {
      const x = q.x + pad + (q.flip ? q.w - 1 - lx : lx);
      if (x < 0 || x >= W) continue;
      for (let ly = 0; ly < q.h; ly++) if (px.a[ly * px.w + lx] === 1) { const y = q.y + ly; if (y >= 0 && y < top[x]) top[x] = y; break; }
    }
  }
  for (let x = 6; x < W - 6; x += 5) {
    const y = top[x];
    if (y >= OAK_H * 0.8 || y < OAK_H * 0.1) continue;
    let flat = true;
    for (let d = -4; d <= 4; d++) if (Math.abs(top[x + d] - y) > 2) { flat = false; break; }
    if (flat) out.push({ x, y });
  }
  perches.set(design, out);
  return out;
}

const stems = new Map<TreeDesign, { x: number; y: number; side: -1 | 1 }[]>();
/**
 * Places a woodpecker can cling: the two edges of the trunk's lower half, in the tree canvas's own pixels (`side`: which edge, -1 left, 1 right; null until the pictures have loaded).
 */
export function stemPoints(design: TreeDesign): { x: number; y: number; side: -1 | 1 }[] | null {
  const known = stems.get(design);
  if (known) return known;
  const sp = SPECIES[design.species] ?? OAK, tree = generateTree(sp, design.seed, design), pad = Math.floor((OAK_W - sp.canvas[0]) / 2), out: { x: number; y: number; side: -1 | 1 }[] = [];
  for (const p of tree.parts) {
    if (p.kind !== 'trunk') continue;
    const img = imageOf(`${sp.dir}/${p.file}`);
    if (!(img.complete && img.naturalWidth > 0)) return null;
    const rows = spansOf(img);
    for (let r = 4; r < p.h - 4; r += 5) {
      const o = rows[r], y = p.y + r;
      if (!o || y < OAK_H * 0.5 || y > sp.ground[1] - 14) continue;   // (the lower half of the trunk, above where it flares into roots)
      const from = p.flip ? p.w - 1 - o.to : o.from, to = p.flip ? p.w - 1 - o.from : o.to;
      if (to - from < 6) continue;
      out.push({ x: p.x + pad + from, y, side: -1 }, { x: p.x + pad + to + 1, y, side: 1 });
    }
  }
  stems.set(design, out);
  return out;
}
