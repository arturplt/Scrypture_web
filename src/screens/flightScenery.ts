import biomes from '../assets/flight-biomes.json';
import { SHEET, hash01, type Cell } from '../domain/worldgen';
import sheet from '../assets/flight-scenery.json';
import type { UV } from './worldgl';

const firs = ['firCrown-0', 'firOld-0', 'firYoung-0', 'firLean-0'] as const;
const broadleaf = ['oakCrown-0', 'oakYoung-0', 'birchOld-0', 'birchCrown-0', 'oakOld-0'] as const;
export interface SceneryDeco { cell: Cell; x: number; y: number; /** the ground's height under it, when known */ z?: number; tier?: number; /** its picture, once chosen */ id?: string }

export function sceneryId({ cell, x, y }: SceneryDeco) {
  if (cell === SHEET.bush) return 'bramble-0';
  if (cell === SHEET.rock) return 'rock';
  if (cell === SHEET.waterRockBig || cell === SHEET.waterRockSmall) return 'skerry';
  const ids = cell === SHEET.conifer ? firs : broadleaf;
  return ids[Math.floor(hash01(x, y, 713) * ids.length)];
}

// A small dead band at both boundaries prevents switching back and forth during camera bob.
export function sceneryTier(scale: number, previous?: number) {
  if (scale >= (previous === 0 ? 0.60 : 0.70)) return 0;
  if (scale <= (previous === 2 ? 0.38 : 0.32)) return 2;
  return 1;
}

export function sceneryFrames(y0: number, cell: (x: number, y: number, w: number, h: number) => UV) {
  return Object.fromEntries(Object.entries(sheet.sprites).map(([id, { pivot, frames }]) => {
    const [, , w, h] = frames[0];
    // Keep the original tile's visible size and align all tiers to the full-size root.
    const size = id === 'bramble-0' ? 1.12 / w : id === 'rock' ? 0.75 / w : id === 'skerry' ? 1 / w : 1 / h;
    return [id, {
      w: w * size, h: h * size, dx: (w / 2 - pivot[0]) * size, dy: (pivot[1] - h / 2) * size,
      size, frames: frames.map(([x, y, width, height]) => cell(x, y0 + y, width, height)),
    }];
  }));
}


export const coverHeight = biomes.reduce((sum, page) => sum + page.height, 0);
export const coverWidth = biomes[0].width;

/** Reserve UVs once. Only request a page when it has a visible placement. */
export function coverPages(x0: number, y0: number, cell: (x: number, y: number, w: number, h: number) => UV) {
  return biomes.map(({ name, height, sprites }) => {
    const y = y0;
    y0 += height;
    return {
      x: x0, y, ready: false, requested: false,
      url: new URL(`../assets/flight-${name}.png`, import.meta.url).href,
      sprites: sprites.map(({ code, frames }) => {
        const [, , w, h] = frames[0];
        const span = code.startsWith('GEO') ? Math.min(0.95, w / 80) : Math.min(0.65, Math.max(w, h) / 100);
        const size = span / Math.max(w, h);
        return { w: w * size, h: h * size, size,
          frames: frames.map(([left, top, width, height]) => cell(x0 + left, y + top, width, height)),
        };
      }),
    };
  });
}
