/** Paperplane's rain: the catalog's streaks falling from a cloud to the ground under it, splashes where they land, and a curtain that shows a shower from far off. */
import sheet from '../assets/flight-rain.json';
import url from '../assets/flight-rain.png';
import { hash01 } from '../domain/worldgen';
import type { UV, WorldGL } from './worldgl';

export const rainWidth = sheet.width, rainHeight = sheet.height;
type Name = keyof typeof sheet.sprites;
export function rainPage(x: number, y: number, cell: (x: number, y: number, w: number, h: number) => UV) {
  const uv = Object.fromEntries(Object.entries(sheet.sprites).map(([name, [l, t, w, h]]) => [name, cell(x + l, y + t, w, h)])) as Record<Name, UV>;
  return { x, y, uv, url, ready: false, requested: false };
}

export interface Shower {
  /** where it falls (tiles), how wide, and the height of the cloud's base above sea level */ x: number; y: number; r: number; top: number;
  /** how many drops */ drops: number; /** 0..1 */ alpha: number; /** sets it apart from the other showers */ seed: number;
}
/** how far off a shower is still drops; past it, only its curtain */
export const RAIN_NEAR = 90;
/** the catalog's drops are violet: cooled to the grey-blue of rain */
const TINT: [number, number, number] = [0.68, 0.94, 1];

/** `lean`: how far (tiles) a drop is blown downwind on its way down. `dist`: from the plane to the shower's middle. */
export function drawShower(G: WorldGL, uv: Record<Name, UV>, s: Shower, anim: number, leanX: number, leanY: number, dist: number) {
  const ground = (x: number, y: number) => Math.max(0, G.terrainSoft?.(x, y) ?? G.groundH(x, y));
  const sky = G.skyMode;
  G.skyMode = true;   // (heights are above sea level here: the drops fall through the air, not along the ground)
  const far = Math.max(0, Math.min(1, (dist - s.r - RAIN_NEAR * 0.5) / (RAIN_NEAR * 0.5)));
  if (far > 0) {
    // the picture is a few streaks: tiled at its own size, each tile slid down and wrapping, so a tall shower stays made of short falling drops
    const g = ground(s.x, s.y), h = Math.max(4, s.top - g), cols = Math.max(1, Math.min(3, Math.round(s.r * 2 / 9))), rows = Math.max(2, Math.min(7, Math.round(h / 8))), w = s.r * 2 / cols, each = h / rows;
    for (let c = 0; c < cols; c++) for (let j = 0; j < rows; j++) {
      const off = (c + 0.5) * w - s.r, up = (j + 1 - (anim * 0.9 + hash01(s.seed, c, 7)) % 1) * each;
      G.board('blend', s.x + G.R[0] * off, s.y + G.R[1] * off, g + up - each / 2, w, each * 0.9, false, uv.curtain, ...TINT, s.alpha * far * 0.8 * Math.min(1, up / each, (h - up) / each + 0.3));
    }
  }
  if (far < 1) {
    const slant = Math.hypot(leanX, leanY) > 1.5 ? uv.slant : uv.streak, w = slant === uv.slant ? 0.45 : 0.11;
    for (let i = 0; i < s.drops; i++) {
      const a = hash01(s.seed, i, 1) * Math.PI * 2, r = Math.sqrt(hash01(s.seed, i, 2)) * s.r, fall = (anim * 1.1 + hash01(s.seed, i, 3)) % 1;
      const x = s.x + leanX * (fall - 1) + Math.cos(a) * r, y = s.y + leanY * (fall - 1) + Math.sin(a) * r, g = ground(x, y), alpha = s.alpha * (1 - far);
      const h = g + (1 - fall) * Math.max(0, s.top - g), close = Math.max(0, Math.min(1, (Math.hypot(x - G.eye[0], y - G.eye[1], h + G.eye[2]) - 5) / 8));   // (a drop right by the camera would fill the screen)
      if (close > 0) G.board('blend', x, y, h, w, 0.9, true, slant, ...TINT, alpha * close);
      if (i % 4 === 0) {   // a splash where a drop has just landed, at its own spot
        const again = (anim * 2.2 + hash01(s.seed, i, 4)) % 1, turn = Math.floor(anim * 2.2 + hash01(s.seed, i, 4));
        const bx = s.x + (hash01(s.seed + turn, i, 5) - 0.5) * s.r * 1.6, by = s.y + (hash01(s.seed + turn, i, 6) - 0.5) * s.r * 1.6, bg = G.groundH(bx, by), size = 0.35 + again * 0.5;
        G.board('blend', bx, by, Math.max(0, bg), size, size * 0.7, true, bg > 0 ? uv.splash : uv.ripple, ...TINT, alpha * (1 - again));
      }
    }
  }
  G.skyMode = sky;
}
