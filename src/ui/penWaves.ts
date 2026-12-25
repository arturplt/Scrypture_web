/**
 * The moving water of the open sea, under the pier's pieces of the ground (penSurface.ts). It is made of the water in the region's own road picture:
 * a strip of it, laid row under row from the horizon to the floor line, each row drifting at its own pace, the nearer ones faster, and rocking by a pixel.
 */
import { CHUNK } from '../domain/penWorld';

/** the rows of the sea's road picture that are water from side to side, and how many of them one row of waves shows (the rest is under the next) */
export const SEA_TOP = 9, SEA_ROWS = 23, WAVE_STEP = 12;
/** the pieces of the open sea that touch a shore, and which side of them the land is on */
export const shoreOf = (id: number, first: number, last: number): -1 | 0 | 1 => (id === last ? 1 : id === first ? -1 : 0);

/** How far the row of waves `k` has drifted at `time`, in whole pixels, and its rocking up or down. */
export function drift(k: number, time: number) {
  const speed = (3 + k) * (k % 3 === 1 ? -.7 : 1);
  return { x: Math.round(time * speed) + k * 173, y: Math.round(Math.sin(time * 1.3 + k * 2.1) * .9) };
}

/** Whether a pixel column of a shore piece shows the moving water: all of them at sea, then fewer and fewer towards the land. `at`: 0 at the sea's edge of the piece, 1 at the land's. */
export function moving(at: number, x: number, y: number) {
  if (at < .3) return true;
  const h = Math.imul(Math.imul((x >> 1) + 7, 0x27d4eb2d) ^ Math.imul((y >> 1) + 3, 0x165667b1), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296 > (at - .3) / .7;
}

/** `paint`: draws `w` pixels of the sea's road picture on a canvas; false while it is not in */
export function createWaves(paint: (g: CanvasRenderingContext2D, w: number) => boolean) {
  let sheet: HTMLCanvasElement | null = null;
  const LONG = CHUNK * 2, HIGH = SEA_ROWS - SEA_TOP;
  return {
    /** the picture is in, so the still water can be cut away */
    get ready() {
      if (sheet) return true;
      const c = document.createElement('canvas'); c.width = LONG; c.height = 61;
      if (!paint(c.getContext('2d')!, LONG)) return false;
      sheet = document.createElement('canvas'); sheet.width = LONG; sheet.height = HIGH;
      sheet.getContext('2d')!.drawImage(c, 0, -SEA_TOP);
      return true;
    },
    /** the sea from x0 to x1 and from `top` to `foot` of the picture, whose left edge is the world's pixel `left` */
    draw(g: CanvasRenderingContext2D, x0: number, x1: number, top: number, foot: number, left: number, time: number) {
      if (!sheet || x1 <= x0) return;
      g.save();
      g.beginPath();
      g.rect(x0, top, x1 - x0, foot - top);
      g.clip();
      for (let k = 0; top + k * WAVE_STEP < foot; k++) {
        const d = drift(k, time), from = (((left + x0 - d.x) % LONG) + LONG) % LONG, y = top + k * WAVE_STEP + (k ? d.y : 0);
        for (let x = x0 - from; x < x1; x += LONG) g.drawImage(sheet, x, y);
      }
      g.restore();
    },
  };
}
