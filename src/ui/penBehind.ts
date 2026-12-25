import type { Cover } from './penView';

/** what of the scene stands nearer than `foot` and reaches into a box of the picture */
export const nearerThan = (cover: readonly Cover[], foot: number, x0: number, y0: number, x1: number, y1: number) =>
  cover.filter((c) => c.foot > foot && (!c.span || (c.span[1] > x0 && c.span[0] < x1)) && (!c.rise || (c.rise[1] > y0 && c.rise[0] < y1)));

type Draw = (g: CanvasRenderingContext2D) => void;
interface Small { foot: number; x: number; y: number; w: number; h: number; draw: Draw; after?: () => void }

/**
 * Draws small things into a scene that is painted already, each behind whatever stands nearer than its foot: what stands nearer is painted again over it, inside its box, in the order it was painted first.
 * Everything goes straight into the picture. A sheet of their own, where they were cut out before they were copied over, made the graphics card wait: 20 ms a frame on a small Intel one.
 */
export function createBehind() {
  const list: Small[] = [];
  return {
    add(it: Small) { list.push(it); },
    /** farthest first */
    flush(g: CanvasRenderingContext2D, cover: readonly Cover[]) {
      list.sort((a, b) => a.foot - b.foot);
      for (const it of list) {
        it.draw(g);
        const x = Math.floor(it.x), y = Math.floor(it.y), w = Math.ceil(it.x + it.w) - x, h = Math.ceil(it.y + it.h) - y;
        const nearer = nearerThan(cover, it.foot, x, y, x + w, y + h);
        if (nearer.length) {
          g.save();
          g.beginPath();
          g.rect(x, y, w, h);
          g.clip();
          for (const c of nearer) c.draw(g);
          g.restore();
        }
        it.after?.();
      }
      list.length = 0;
    },
  };
}
